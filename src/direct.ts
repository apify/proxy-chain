import type { Buffer } from 'node:buffer';
import type dns from 'node:dns';
import type { EventEmitter } from 'node:events';
import net from 'node:net';
import { URL } from 'node:url';

import type { Socket } from './socket.js';
import { badGatewayStatusCodes, createCustomStatusHttpResponse, errorCodeToStatusCode } from './statuses.js';
import { countTargetBytes } from './utils/count_target_bytes.js';
import { linkTunnelSockets } from './utils/link_tunnel_sockets.js';

export interface HandlerOpts {
    localAddress?: string;
    ipFamily?: number;
    dnsLookup?: typeof dns['lookup'];
    halfClosedTunnelTimeoutMillis: number;
}

interface DirectOpts {
    request: { url?: string };
    sourceSocket: Socket;
    head: Buffer;
    server: EventEmitter & { log: (connectionId: unknown, str: string) => void };
    handlerOpts: HandlerOpts;
}

/**
 * Directly connects to the target.
 * Client -> Apify (CONNECT) -> Web
 * Client <- Apify (CONNECT) <- Web
 */
export const direct = (
    {
        request,
        sourceSocket,
        head,
        server,
        handlerOpts,
    }: DirectOpts,
): void => {
    const url = new URL(`connect://${request.url}`);

    if (!url.hostname) {
        throw new Error('Missing CONNECT hostname');
    }

    if (!url.port) {
        throw new Error('Missing CONNECT port');
    }

    if (head.length > 0) {
        // See comment in chain.ts
        sourceSocket.unshift(head);
    }

    const options = {
        port: Number(url.port),
        host: url.hostname,
        localAddress: handlerOpts.localAddress,
        family: handlerOpts.ipFamily,
        lookup: handlerOpts.dnsLookup,
    };

    if (options.host[0] === '[') {
        options.host = options.host.slice(1, -1);
    }

    let isTunnelEstablished = false;

    const targetSocket = net.createConnection(options, () => {
        isTunnelEstablished = true;

        try {
            sourceSocket.write(`HTTP/1.1 200 Connection Established\r\n\r\n`);
        } catch (error) {
            sourceSocket.destroy(error as Error);
        }
    });

    countTargetBytes(sourceSocket, targetSocket);

    linkTunnelSockets(sourceSocket, targetSocket, handlerOpts.halfClosedTunnelTimeoutMillis);

    const { proxyChainId } = sourceSocket;

    targetSocket.on('error', (error: NodeJS.ErrnoException) => {
        server.log(proxyChainId, `Direct Destination Socket Error: ${error.stack}`);

        if (isTunnelEstablished || sourceSocket.readyState !== 'open') {
            sourceSocket.destroy();
            return;
        }

        // The client is still waiting for the CONNECT response, so answer the way forward() does.
        const statusCode = error.code === 'ENOTFOUND'
            ? 404
            : errorCodeToStatusCode[error.code!] ?? badGatewayStatusCodes.GENERIC_ERROR;

        // Ending only sends FIN, see Server.sendSocketResponse().
        sourceSocket.setTimeout(1000, () => {
            sourceSocket.destroy();
        });

        sourceSocket.end(createCustomStatusHttpResponse(statusCode, ''));
    });

    sourceSocket.on('error', (error) => {
        server.log(proxyChainId, `Direct Source Socket Error: ${error.stack}`);

        targetSocket.destroy();
    });
};
