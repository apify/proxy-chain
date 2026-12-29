import { once } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import path from 'node:path';

import socksv5, { type SocksServer } from 'socksv5';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type ConnectionStats, type PrepareRequestFunctionResult, Server } from '../../src/index.js';
import { httpRequest } from '../utils/http_client.js';
import { closeServer, getServerPort, listenOnPort, wait } from '../utils/test_helpers.js';

const sslKey = fs.readFileSync(path.join(import.meta.dirname, 'ssl.key'));
const sslCrt = fs.readFileSync(path.join(import.meta.dirname, 'ssl.crt'));

type ReceivedRequest = { method?: string; url?: string; headers: http.IncomingHttpHeaders; body: string };

describe('tunnelHttpRequests option', () => {
    let target: http.Server;
    let targetPort: number;
    let targetRequests: ReceivedRequest[];

    let upstream: http.Server | undefined;
    let upstreamRequests: string[];
    let upstreamAuthorizations: (string | undefined)[];
    let upstreamSockets: net.Socket[];

    let socksServer: SocksServer | undefined;
    let proxyServer: Server | undefined;

    beforeEach(async () => {
        targetRequests = [];
        upstreamRequests = [];
        upstreamAuthorizations = [];
        upstreamSockets = [];

        target = http.createServer(async (request, response) => {
            let body = '';
            for await (const chunk of request) body += chunk;

            targetRequests.push({ method: request.method, url: request.url, headers: request.headers, body });
            response.end('Hello from the target!');
        });
        targetPort = await listenOnPort(target);
    });

    afterEach(async () => {
        if (proxyServer) await proxyServer.close(true);
        proxyServer = undefined;

        if (socksServer) socksServer.close();
        socksServer = undefined;

        for (const socket of upstreamSockets) socket.destroy();
        if (upstream) await closeServer(upstream);
        upstream = undefined;

        await closeServer(target);
    });

    // Connects every tunnel to the target, whatever host was asked for.
    const acceptTunnel = (socket: net.Socket): void => {
        const targetSocket = net.connect(targetPort, '127.0.0.1');
        targetSocket.on('error', () => socket.destroy());
        socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
        socket.pipe(targetSocket).pipe(socket);
    };

    const startUpstream = async (onConnect = acceptTunnel, isHttps = false): Promise<string> => {
        const server = isHttps ? https.createServer({ key: sslKey, cert: sslCrt }) : http.createServer();
        server.on(isHttps ? 'secureConnection' : 'connection', (socket: net.Socket) => {
            socket.on('error', () => {});
            upstreamSockets.push(socket);
        });
        server.on('request', (request, response) => {
            upstreamRequests.push(`${request.method} ${request.url}`);
            response.end('Hello from the upstream!');
        });
        server.on('connect', (request, socket) => {
            upstreamRequests.push(`${request.method} ${request.url}`);
            upstreamAuthorizations.push(request.headers['proxy-authorization']);
            // Otherwise the upstream would not notice that the proxy has closed the socket.
            socket.resume();
            onConnect(socket as net.Socket);
        });
        upstream = server;

        return `${isHttps ? 'https' : 'http'}://user:pass@localhost:${await listenOnPort(server)}`;
    };

    const startProxy = async (result: PrepareRequestFunctionResult): Promise<{ server: Server; proxyUrl: string }> => {
        const server = new Server({
            port: 0,
            prepareRequestFunction: () => ({ tunnelHttpRequests: true, ...result }),
        });
        proxyServer = server;
        await server.listen();

        return { server, proxyUrl: `http://localhost:${server.port}` };
    };

    it('sends the request to the target through a CONNECT tunnel', async () => {
        const { server, proxyUrl } = await startProxy({ upstreamProxyUrl: await startUpstream(), customTag: 'my-tag' });
        const onTunnelConnectResponded = vi.fn();
        server.on('tunnelConnectResponded', onTunnelConnectResponded);

        const response = await httpRequest({
            url: `http://localhost:${targetPort}/path?query=1`,
            method: 'POST',
            headers: { 'proxy-authorization': `Basic ${btoa('client:secret')}` },
            body: 'payload',
            proxyUrl,
        });

        expect(response).toMatchObject({ statusCode: 200, body: 'Hello from the target!' });
        expect(upstreamRequests).toStrictEqual([`CONNECT localhost:${targetPort}`]);
        expect(upstreamAuthorizations).toStrictEqual([`Basic ${btoa('user:pass')}`]);

        // The request looks as if there was no proxy, and carries no proxy credentials.
        expect(targetRequests).toMatchObject([{ method: 'POST', url: '/path?query=1', body: 'payload' }]);
        expect(targetRequests[0].headers).toMatchObject({ host: `localhost:${targetPort}`, connection: 'close' });
        expect(targetRequests[0].headers).not.toHaveProperty('proxy-authorization');

        expect(onTunnelConnectResponded).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ customTag: 'my-tag' }));
    });

    it('is off by default', async () => {
        const { proxyUrl } = await startProxy({ upstreamProxyUrl: await startUpstream(), tunnelHttpRequests: undefined });

        const response = await httpRequest({ url: 'http://example.test/path', proxyUrl });

        expect(response.body).toBe('Hello from the upstream!');
        expect(upstreamRequests).toStrictEqual(['GET http://example.test/path']);
    });

    it.each([
        ['http://example.test/', 'example.test:80'],
        ['http://[::1]/', '[::1]:80'],
    ])('connects to the default port for %s', async (url, expectedTarget) => {
        const { proxyUrl } = await startProxy({ upstreamProxyUrl: await startUpstream() });

        expect((await httpRequest({ url, proxyUrl })).statusCode).toBe(200);
        expect(upstreamRequests).toStrictEqual([`CONNECT ${expectedTarget}`]);
    });

    it.each([
        [true, 200],
        [false, 599],
    ])('works with an HTTPS upstream when ignoreUpstreamProxyCertificate is %s', async (ignoreUpstreamProxyCertificate, expectedStatusCode) => {
        const { proxyUrl } = await startProxy({
            upstreamProxyUrl: await startUpstream(acceptTunnel, true),
            ignoreUpstreamProxyCertificate,
        });

        const response = await httpRequest({ url: `http://localhost:${targetPort}/`, proxyUrl });

        expect(response.statusCode).toBe(expectedStatusCode);
        expect(targetRequests).toHaveLength(ignoreUpstreamProxyCertificate ? 1 : 0);
    });

    it('opens a tunnel per request, closes it afterwards and counts all of its bytes', async () => {
        const { server } = await startProxy({ upstreamProxyUrl: await startUpstream() });
        const connectionClosed = once(server, 'connectionClosed') as Promise<[{ stats: ConnectionStats }]>;

        const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });
        for (let i = 0; i < 2; i++) {
            const request = http.get({ agent, port: server.port, path: `http://localhost:${targetPort}/${i}` });
            const [response] = await once(request, 'response') as [http.IncomingMessage];
            response.resume();
            await once(response, 'end');

            expect(response.statusCode).toBe(200);
            // The client stays connected while its tunnel goes away.
            await vi.waitFor(() => expect(upstreamSockets[i].destroyed).toBe(true));
            expect(server.getConnectionIds()).toHaveLength(1);
        }
        agent.destroy();

        expect(targetRequests.map(({ url }) => url)).toStrictEqual(['/0', '/1']);
        expect(upstreamSockets).toHaveLength(2);

        const [{ stats }] = await connectionClosed;
        const sum = (key: 'bytesRead' | 'bytesWritten') => upstreamSockets.reduce((total, socket) => total + socket[key], 0);
        expect(stats.trgTxBytes).toBe(sum('bytesRead'));
        expect(stats.trgRxBytes).toBe(sum('bytesWritten'));
    });

    it.each([
        ['403 Forbidden', 590],
        ['407 Proxy Authentication Required', 597],
    ])('fails when the upstream refuses CONNECT with %s', async (refusal, expectedStatusCode) => {
        // The upstream leaves its socket open, so it is up to the proxy to close it.
        const refuseTunnel = (socket: net.Socket) => socket.write(`HTTP/1.1 ${refusal}\r\ncontent-length: 9\r\n\r\nsensitive`);
        const { server, proxyUrl } = await startProxy({ upstreamProxyUrl: await startUpstream(refuseTunnel) });
        const refusedSockets: net.Socket[] = [];
        server.on('tunnelConnectFailed', ({ socket }: { socket: net.Socket }) => refusedSockets.push(socket));
        const onRequestFailed = vi.fn();
        server.on('requestFailed', onRequestFailed);

        const response = await httpRequest({ url: `http://localhost:${targetPort}/`, proxyUrl });

        expect(response.statusCode).toBe(expectedStatusCode);
        expect(response.body).not.toContain('sensitive');
        expect(refusedSockets.map(({ destroyed }) => destroyed)).toStrictEqual([true]);
        expect(onRequestFailed).not.toHaveBeenCalled();
    });

    it('responds with 594 when the upstream refuses the connection', async () => {
        const upstreamProxyUrl = await startUpstream();
        await closeServer(upstream!);
        const { proxyUrl } = await startProxy({ upstreamProxyUrl });

        expect((await httpRequest({ url: `http://localhost:${targetPort}/`, proxyUrl })).statusCode).toBe(594);
    });

    it('responds with 595 when a tunnelConnectResponded listener destroys the tunnel', async () => {
        const { server, proxyUrl } = await startProxy({ upstreamProxyUrl: await startUpstream() });
        server.on('tunnelConnectResponded', ({ socket }: { socket: net.Socket }) => socket.destroy());

        expect((await httpRequest({ url: `http://localhost:${targetPort}/`, proxyUrl })).statusCode).toBe(595);
        expect(targetRequests).toHaveLength(0);
    });

    it('closes the upstream socket when the client disconnects before CONNECT is answered', async () => {
        const { server } = await startProxy({ upstreamProxyUrl: await startUpstream(() => {}) });

        const request = http.get({ port: server.port, path: `http://localhost:${targetPort}/` });
        request.on('error', () => {});
        await vi.waitFor(() => expect(upstreamRequests).toStrictEqual([`CONNECT localhost:${targetPort}`]));
        request.destroy();

        await vi.waitFor(() => expect(upstreamSockets[0].readableEnded).toBe(true));
        expect(server.getConnectionIds()).toHaveLength(0);
    });

    it('does not contact the upstream when the client disconnects while the request is being prepared', async () => {
        const upstreamProxyUrl = await startUpstream();
        let finishPreparation = () => {};
        const server = new Server({
            port: 0,
            prepareRequestFunction: async () => {
                await new Promise<void>((resolve) => {
                    finishPreparation = resolve;
                });
                return { upstreamProxyUrl, tunnelHttpRequests: true };
            },
        });
        proxyServer = server;
        await server.listen();
        const connectionClosed = once(server, 'connectionClosed');

        const request = http.get({ port: server.port, path: `http://localhost:${targetPort}/` });
        request.on('error', () => {});
        await vi.waitFor(() => expect(server.stats.httpRequestCount).toBe(1));
        request.destroy();
        await connectionClosed;
        finishPreparation();
        await wait(50);

        expect(upstreamSockets).toHaveLength(0);
    });

    it('has no effect without an upstream proxy', async () => {
        const { proxyUrl } = await startProxy({});

        expect((await httpRequest({ url: `http://localhost:${targetPort}/`, proxyUrl })).body).toBe('Hello from the target!');
    });

    it('has no effect with a SOCKS upstream proxy', async () => {
        const server = socksv5.createServer((_info, accept) => {
            accept();
        });
        socksServer = server;
        server.useAuth(socksv5.auth.None());
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
        const { proxyUrl } = await startProxy({ upstreamProxyUrl: `socks5://127.0.0.1:${getServerPort(server)}` });

        expect((await httpRequest({ url: `http://127.0.0.1:${targetPort}/`, proxyUrl })).body).toBe('Hello from the target!');
    });
});
