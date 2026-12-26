import { Buffer } from 'node:buffer';
import http from 'node:http';
import net from 'node:net';

import { describe, expect, it, vi } from 'vitest';

import { Server } from '../../src/index.js';
import type { Socket } from '../../src/socket.js';

const SOCKET_STATE = {
    DESTROYED: 'destroyed',
    UNREGISTERED: 'unregistered',
} as const;
type SOCKET_STATE = typeof SOCKET_STATE[keyof typeof SOCKET_STATE];

const createSocket = (socketState: SOCKET_STATE): Socket => {
    const socket: Socket = new net.Socket();

    if (socketState === SOCKET_STATE.DESTROYED) {
        socket.proxyChainId = 1;
        socket.destroy();
    }

    return socket;
};

const createRequest = (socket: Socket, method: string, url: string): http.IncomingMessage => {
    const request = new http.IncomingMessage(socket);
    request.method = method;
    request.url = url;

    return request;
};

const createServer = () => {
    const prepareRequestFunction = vi.fn(() => ({}));
    const server = new Server({ port: 0, prepareRequestFunction });

    return { server, prepareRequestFunction };
};

describe('Server.prepareRequestHandling()', () => {
    it.each([true, undefined])('passes on tunnelHttpRequests set to %s', async (tunnelHttpRequests) => {
        const server = new Server({ port: 0, prepareRequestFunction: () => ({ tunnelHttpRequests }) });
        const request = createRequest(new net.Socket(), 'GET', 'http://example.com/');

        const handlerOpts = await server.prepareRequestHandling(request);

        expect(handlerOpts.tunnelHttpRequests).toBe(tunnelHttpRequests);
    });
});

describe.each(Object.values(SOCKET_STATE))('Server with a %s socket', (socketState) => {
    it('onRequest() does not handle the request', async () => {
        const { server, prepareRequestFunction } = createServer();
        const socket = createSocket(socketState);
        const request = createRequest(socket, 'GET', 'http://example.com/');

        await server.onRequest(request, new http.ServerResponse(request));

        expect(prepareRequestFunction).not.toHaveBeenCalled();
        expect(server.stats.httpRequestCount).toBe(0);
        expect(socket.destroyed).toBe(true);
    });

    it('onConnect() does not handle the request', async () => {
        const { server, prepareRequestFunction } = createServer();
        const socket = createSocket(socketState);
        const request = createRequest(socket, 'CONNECT', 'example.com:443');

        await server.onConnect(request, socket, Buffer.alloc(0));

        expect(prepareRequestFunction).not.toHaveBeenCalled();
        expect(server.stats.connectRequestCount).toBe(0);
        expect(socket.destroyed).toBe(true);
    });
});
