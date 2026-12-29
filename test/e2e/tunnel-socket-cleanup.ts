import type { Buffer } from 'node:buffer';
import type dns from 'node:dns';
import { once } from 'node:events';
import net from 'node:net';

import socksv5, { type SocksServer } from 'socksv5';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { closeTunnel, createTunnel, Server } from '../../src/index.js';
import { closeServer, getServerPort, listenOnPort, wait } from '../utils/test_helpers.js';

const HALF_CLOSED_TUNNEL_TIMEOUT_MILLIS = 100;
const CONNECTION_ESTABLISHED = 'HTTP/1.1 200 Connection established\r\n\r\n';

describe('CONNECT tunnel socket cleanup', () => {
    const peerServers: net.Server[] = [];
    const peerSockets: net.Socket[] = [];
    const clientSockets: net.Socket[] = [];
    let proxyServer: Server | undefined;
    let socksServer: SocksServer | undefined;
    let tunnel: string | undefined;

    afterEach(async () => {
        for (const socket of [...clientSockets, ...peerSockets]) socket.destroy();
        clientSockets.length = 0;
        peerSockets.length = 0;

        if (proxyServer) await proxyServer.close(true);
        proxyServer = undefined;

        if (tunnel) await closeTunnel(tunnel, true);
        tunnel = undefined;

        if (socksServer) socksServer.close();
        socksServer = undefined;

        await Promise.all(peerServers.map(closeServer));
        peerServers.length = 0;
    });

    // Calls `onHead` once the socket has received a whole HTTP message head.
    const onceHead = (socket: net.Socket, onHead: (head: string) => void): void => {
        let head = '';

        const onData = (chunk: Buffer) => {
            head += chunk.toString('latin1');
            if (!head.includes('\r\n\r\n')) return;

            socket.off('data', onData);
            onHead(head);
        };

        socket.on('data', onData);
    };

    // Raw TCP stand-in for an upstream proxy or a target. It allows half-open connections,
    // so it closes its side only when the test tells it to.
    const startPeer = async (onConnection: (socket: net.Socket) => void): Promise<number> => {
        const server = net.createServer({ allowHalfOpen: true }, (socket) => {
            peerSockets.push(socket);
            socket.on('error', () => {});
            onConnection(socket);
        });
        peerServers.push(server);

        return await listenOnPort(server);
    };

    // Starts a peer acting as an upstream HTTP proxy and resolves to its URL.
    // `onRequest` runs once the peer has received the whole CONNECT request.
    const startUpstream = async (onRequest: (socket: net.Socket) => void): Promise<string> => {
        const port = await startPeer((socket) => onceHead(socket, () => onRequest(socket)));

        return `http://127.0.0.1:${port}`;
    };

    const startProxy = async (upstreamProxyUrl?: string, halfClosedTunnelTimeoutMillis = HALF_CLOSED_TUNNEL_TIMEOUT_MILLIS): Promise<Server> => {
        const server = new Server({
            port: 0,
            halfClosedTunnelTimeoutMillis,
            prepareRequestFunction: () => ({ upstreamProxyUrl }),
        });
        proxyServer = server;
        await server.listen();

        return server;
    };

    // Opens a CONNECT tunnel through the proxy and resolves once the proxy has answered.
    const openTunnel = async (server: Server, target = 'example.com:443'): Promise<{ socket: net.Socket; statusLine: string }> => {
        const socket = net.connect({ host: '127.0.0.1', port: getServerPort(server.server), allowHalfOpen: true });
        clientSockets.push(socket);
        socket.on('error', () => {});
        socket.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n\r\n`);

        return await new Promise((resolve, reject) => {
            onceHead(socket, (head) => resolve({ socket, statusLine: head.split('\r\n')[0] }));
            socket.once('close', () => reject(new Error('The proxy closed the connection before answering CONNECT.')));
        });
    };

    // The peer cannot see that the other end of its socket was destroyed until it writes to it:
    // the first write is answered with a reset, which destroys the peer socket too.
    const waitUntilPeerIsReset = async (peerSocket: net.Socket): Promise<void> => {
        await vi.waitUntil(() => {
            if (!peerSocket.destroyed) peerSocket.write('x');
            return peerSocket.destroyed;
        });
    };

    // The client finishes sending and the far side never closes: both sockets of the tunnel have to go.
    const expectTunnelDestroyedAfterClientEnds = async (server: Server, target?: string): Promise<void> => {
        const { socket } = await openTunnel(server, target);
        socket.end();

        await vi.waitFor(() => expect(server.getConnectionIds()).toHaveLength(0));
        await waitUntilPeerIsReset(peerSockets[0]);
    };

    describe('refused CONNECT', () => {
        it('destroys the upstream socket when the refusal body arrives after its headers', async () => {
            const upstreamUrl = await startUpstream((socket) => {
                socket.write('HTTP/1.1 403 Forbidden\r\nContent-Length: 9\r\n\r\n');
                setTimeout(() => socket.end('forbidden'), 30);
            });
            const server = await startProxy(upstreamUrl);

            let upstreamSocket: net.Socket | undefined;
            let upstreamAddress: string | undefined;
            server.on('tunnelConnectFailed', ({ socket }: { socket: net.Socket }) => {
                upstreamSocket = socket;
                upstreamAddress = socket.remoteAddress;
            });

            const { statusLine } = await openTunnel(server);

            expect(statusLine).toBe('HTTP/1.1 590 UPSTREAM403');
            await vi.waitFor(() => expect(upstreamSocket?.destroyed).toBe(true));
            // The socket is destroyed only after the listeners have run, so they can still inspect it.
            expect(upstreamAddress).toBe('127.0.0.1');
        });

        it('is answered with 594 when a directly connected target refuses the connection', async () => {
            // Take a free port and release it, so that nothing listens on it.
            const targetPort = await startPeer(() => {});
            await closeServer(peerServers.pop()!);
            const server = await startProxy();

            const { socket, statusLine } = await openTunnel(server, `127.0.0.1:${targetPort}`);

            expect(statusLine).toBe('HTTP/1.1 594 Connection Refused');
            await once(socket, 'end');
            socket.end();
            await vi.waitFor(() => expect(server.getConnectionIds()).toHaveLength(0));
        });

        it('is answered with 404 when the hostname of a directly connected target does not resolve', async () => {
            const dnsLookup = ((hostname: string, _options: unknown, callback: (error: NodeJS.ErrnoException) => void) => {
                callback(Object.assign(new Error(`getaddrinfo ENOTFOUND ${hostname}`), { code: 'ENOTFOUND' }));
            }) as unknown as typeof dns.lookup;
            const server = new Server({
                port: 0,
                prepareRequestFunction: () => ({ dnsLookup }),
            });
            proxyServer = server;
            await server.listen();

            const { socket, statusLine } = await openTunnel(server, 'unknown-host.test:443');

            expect(statusLine).toBe('HTTP/1.1 404 Not Found');
            await once(socket, 'end');
            socket.end();
            await vi.waitFor(() => expect(server.getConnectionIds()).toHaveLength(0));
        });
    });

    describe('half-closed tunnel', () => {
        it('is destroyed when an upstream HTTP proxy never closes its side', async () => {
            const upstreamUrl = await startUpstream((socket) => socket.write(CONNECTION_ESTABLISHED));

            await expectTunnelDestroyedAfterClientEnds(await startProxy(upstreamUrl));
        });

        it('is destroyed when a directly connected target never closes its side', async () => {
            const targetPort = await startPeer(() => {});

            await expectTunnelDestroyedAfterClientEnds(await startProxy(), `127.0.0.1:${targetPort}`);
        });

        it('is destroyed when an upstream SOCKS proxy never closes its side', async () => {
            socksServer = socksv5.createServer((_info, accept) => {
                const socket = accept(true);
                if (!socket) return;

                // socksv5 creates its sockets without half-open support, which would answer the FIN right away.
                socket.allowHalfOpen = true;
                socket.on('error', () => {});
                peerSockets.push(socket);
            });
            socksServer.useAuth(socksv5.auth.None());
            await new Promise<void>((resolve) => {
                socksServer?.listen(0, '127.0.0.1', resolve);
            });

            await expectTunnelDestroyedAfterClientEnds(await startProxy(`socks5://127.0.0.1:${getServerPort(socksServer)}`));
        });

        it('is destroyed when the upstream closes and the client never does', async () => {
            const upstreamUrl = await startUpstream((socket) => socket.end(CONNECTION_ESTABLISHED));
            const server = await startProxy(upstreamUrl);

            await openTunnel(server);

            await vi.waitFor(() => expect(server.getConnectionIds()).toHaveLength(0));
        });

        it('is kept open while data still flows through it', async () => {
            const CHUNK_COUNT = 10;
            const upstreamUrl = await startUpstream((socket) => {
                socket.write(CONNECTION_ESTABLISHED);

                // Once the client is done sending, keep answering for longer than two timeouts.
                socket.once('end', async () => {
                    for (let sentChunkCount = 0; sentChunkCount < CHUNK_COUNT; sentChunkCount++) {
                        await wait(HALF_CLOSED_TUNNEL_TIMEOUT_MILLIS / 2);
                        socket.write('chunk');
                    }

                    socket.end();
                });
            });
            const server = await startProxy(upstreamUrl);

            const { socket } = await openTunnel(server);
            let received = '';
            socket.on('data', (chunk: Buffer) => {
                received += chunk.toString();
            });
            socket.end();
            await once(socket, 'end');

            expect(received).toBe('chunk'.repeat(CHUNK_COUNT));
        });

        it('is never timed out when halfClosedTunnelTimeoutMillis is 0', async () => {
            const upstreamUrl = await startUpstream((socket) => socket.write(CONNECTION_ESTABLISHED));
            const server = await startProxy(upstreamUrl, 0);

            const { socket } = await openTunnel(server);
            socket.end();
            await wait(HALF_CLOSED_TUNNEL_TIMEOUT_MILLIS * 4);

            expect(server.getConnectionIds()).toHaveLength(1);
        });

        it('is destroyed for createTunnel() when the upstream proxy never closes its side', async () => {
            let isTunnelEstablished = false;
            const upstreamUrl = await startUpstream((socket) => {
                socket.write(CONNECTION_ESTABLISHED);
                isTunnelEstablished = true;
            });
            tunnel = await createTunnel(upstreamUrl, 'example.com:443', {
                halfClosedTunnelTimeoutMillis: HALF_CLOSED_TUNNEL_TIMEOUT_MILLIS,
            });
            const { hostname, port } = new URL(`tcp://${tunnel}`);

            const client = net.connect({ host: hostname, port: Number(port) });
            clientSockets.push(client);
            client.on('error', () => {});
            await vi.waitUntil(() => isTunnelEstablished);
            client.end();

            await waitUntilPeerIsReset(peerSockets[0]);
        });
    });

    describe('fully open tunnel', () => {
        it('is left alone however long it stays idle', async () => {
            let receivedByUpstream = '';
            const upstreamUrl = await startUpstream((socket) => {
                socket.write(CONNECTION_ESTABLISHED);
                socket.on('data', (chunk: Buffer) => {
                    receivedByUpstream += chunk.toString();
                });
            });
            const server = await startProxy(upstreamUrl);

            const { socket } = await openTunnel(server);
            await wait(HALF_CLOSED_TUNNEL_TIMEOUT_MILLIS * 4);

            expect(server.getConnectionIds()).toHaveLength(1);

            socket.write('ping');
            await vi.waitFor(() => expect(receivedByUpstream).toBe('ping'));
        });
    });

    describe('halfClosedTunnelTimeoutMillis option', () => {
        // Node.js turns each of these into a 1 ms timer, which would tear half-closed tunnels down at once.
        const UNUSABLE_TIMEOUTS = [-1, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 31];

        it('is rejected by the Server when a timer cannot honour it', () => {
            for (const halfClosedTunnelTimeoutMillis of UNUSABLE_TIMEOUTS) {
                expect(() => new Server({ halfClosedTunnelTimeoutMillis }))
                    .toThrow('The "halfClosedTunnelTimeoutMillis" option must be a number between 0 and 2147483647');
            }
        });

        it('is rejected by createTunnel() when a timer cannot honour it', async () => {
            for (const halfClosedTunnelTimeoutMillis of UNUSABLE_TIMEOUTS) {
                await expect(createTunnel('http://127.0.0.1:1', '127.0.0.1:1', { halfClosedTunnelTimeoutMillis }))
                    .rejects.toThrow('The "halfClosedTunnelTimeoutMillis" option must be a number between 0 and 2147483647');
            }
        });
    });
});
