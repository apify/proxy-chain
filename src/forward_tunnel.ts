import type { EventEmitter } from 'node:events';
import http from 'node:http';
import { URL } from 'node:url';

import type { HandlerOpts as ChainOpts } from './chain.js';
import { createConnectRequest } from './chain.js';
import { forward } from './forward.js';
import { RequestError } from './request_error.js';
import type { Socket } from './socket.js';
import { refusedConnectToStatusCode } from './statuses.js';
import type { SocketWithPreviousStats } from './utils/count_target_bytes.js';
import { countTargetBytes } from './utils/count_target_bytes.js';
import { normalizeUrlPort } from './utils/normalize_url_port.js';

export interface HandlerOpts extends ChainOpts {
    server: EventEmitter & { log: (connectionId: unknown, str: string) => void };
}

/**
 * Forwards an HTTP request through a CONNECT tunnel, which is opened just for this request.
 *
 * ```
 * Client -> Apify (HTTP) -> Upstream (CONNECT) -> Web
 * Client <- Apify (HTTP) <- Upstream (CONNECT) <- Web
 * ```
 */
export const forwardTunnel = async (
    request: http.IncomingMessage,
    response: http.ServerResponse,
    handlerOpts: HandlerOpts,
): Promise<void> => {
    // The client may have disconnected while `prepareRequestFunction` was running.
    if (response.destroyed) return;

    const { server, customTag } = handlerOpts;
    const { proxyChainId } = request.socket as Socket;

    const target = new URL(request.url!);
    const connectRequest = createConnectRequest(`${target.hostname}:${normalizeUrlPort(target)}`, handlerOpts);

    connectRequest.once('socket', (targetSocket: SocketWithPreviousStats) => {
        // See comment in chain.ts
        targetSocket.previousBytesRead = targetSocket.bytesRead;
        targetSocket.previousBytesWritten = targetSocket.bytesWritten;
        countTargetBytes(request.socket, targetSocket);
    });

    connectRequest.on('error', (error) => {
        server.log(proxyChainId, `Failed to connect to upstream proxy: ${error.stack}`);
    });

    // In case the client disconnects before the tunnel is established.
    response.once('close', () => {
        connectRequest.destroy();
    });

    const tunnelAgent = new http.Agent();

    tunnelAgent.createConnection = (_options, callback) => {
        const onConnection = callback as (error: Error | null, targetSocket?: Socket) => void;

        connectRequest.on('error', onConnection);

        connectRequest.on('connect', (connectResponse, targetSocket, head) => {
            const { statusCode } = connectResponse;
            const eventData = { proxyChainId, response: connectResponse, customTag, socket: targetSocket, head };

            targetSocket.on('error', (error) => {
                server.log(proxyChainId, `Forward Tunnel Destination Socket Error: ${error.stack}`);
            });

            if (statusCode !== 200) {
                onConnection(new RequestError(`Upstream proxy refused the CONNECT request: ${statusCode}`, refusedConnectToStatusCode(statusCode)));
                server.emit('tunnelConnectFailed', eventData);
                // See comment in chain.ts
                targetSocket.destroy();
                return;
            }

            if (head.length > 0) {
                // See comment in chain.ts
                targetSocket.unshift(head);
            }

            // Goes before the event, so that the request also fails when a listener destroys the socket.
            onConnection(null, targetSocket);
            server.emit('tunnelConnectResponded', eventData);
        });

        connectRequest.end();

        return undefined;
    };

    await forward(request, response, { ...handlerOpts, tunnelAgent });
};
