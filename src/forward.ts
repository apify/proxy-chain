import type dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { pipeline } from 'node:stream/promises';
import type { URL } from 'node:url';

import { RequestError } from './request_error.js';
import { badGatewayStatusCodes, errorCodeToStatusCode } from './statuses.js';
import type { SocketWithPreviousStats } from './utils/count_target_bytes.js';
import { countTargetBytes } from './utils/count_target_bytes.js';
import { forwardedRequestHeaders } from './utils/forwarded_request_headers.js';
import { forwardedResponseHeaders } from './utils/forwarded_response_headers.js';
import { getBasicAuthorizationHeader } from './utils/get_basic.js';

interface Options {
    method: string;
    headers: string[];
    insecureHTTPParser: boolean;
    path?: string;
    localAddress?: string;
    family?: number;
    lookup?: typeof dns['lookup'];
}

export interface HandlerOpts {
    upstreamProxyUrlParsed: URL;
    ignoreUpstreamProxyCertificate: boolean;
    localAddress?: string;
    ipFamily?: number;
    dnsLookup?: typeof dns['lookup'];
    httpAgent?: http.Agent;
    httpsAgent?: https.Agent;
    /** Set by `forwardTunnel()`. Its connections lead through the upstream proxy to the target. */
    tunnelAgent?: http.Agent;
}

/**
 * The request is read from the client and is resent.
 * This is similar to Direct / Chain, however it uses the CONNECT protocol instead.
 * Forward uses standard HTTP methods.
 *
 * ```
 * Client -> Apify (HTTP) -> Web
 * Client <- Apify (HTTP) <- Web
 * ```
 *
 * or
 *
 * ```
 * Client -> Apify (HTTP) -> Upstream (HTTP) -> Web
 * Client <- Apify (HTTP) <- Upstream (HTTP) <- Web
 * ```
 */
export const forward = async (
    request: http.IncomingMessage,
    response: http.ServerResponse,
    handlerOpts: HandlerOpts,
): Promise<void> => new Promise((resolve, reject) => {
    const { upstreamProxyUrlParsed: proxy, tunnelAgent } = handlerOpts;
    // Inside a tunnel, the request is sent the same way as if there was no proxy.
    const isSentToProxy = proxy && !tunnelAgent;
    const origin = isSentToProxy ? proxy.origin : request.url;

    const options: Options = {
        method: request.method!,
        headers: forwardedRequestHeaders(request),
        insecureHTTPParser: true,
        localAddress: handlerOpts.localAddress,
        family: handlerOpts.ipFamily,
        lookup: handlerOpts.dnsLookup,
    };

    // In case of proxy the path needs to be an absolute URL
    if (isSentToProxy) {
        options.path = request.url;

        try {
            if (proxy.username || proxy.password) {
                options.headers.push('proxy-authorization', getBasicAuthorizationHeader(proxy));
            }
        } catch (error) {
            reject(error);
            return;
        }
    }

    const requestCallback = async (clientResponse: http.IncomingMessage) => {
        try {
            // This is necessary to prevent Node.js throwing an error
            let statusCode = clientResponse.statusCode!;
            if (statusCode < 100 || statusCode > 999) {
                statusCode = badGatewayStatusCodes.STATUS_CODE_OUT_OF_RANGE;
            }

            // 407 is handled separately
            if (clientResponse.statusCode === 407) {
                reject(new Error('407 Proxy Authentication Required'));
                return;
            }

            response.writeHead(
                statusCode,
                clientResponse.statusMessage,
                forwardedResponseHeaders(clientResponse),
            );

            // `pipeline` automatically handles all the events and data
            await pipeline(
                clientResponse,
                response,
            );

            resolve();
        } catch {
            // Client error, pipeline already destroys the streams, ignore.
            resolve();
        }
    };

    // We have to force cast `options` because @types/node doesn't support an array.
    const client = origin!.startsWith('https:')
        ? https.request(origin!, {
            ...options as unknown as https.RequestOptions,
            rejectUnauthorized: handlerOpts.upstreamProxyUrlParsed ? !handlerOpts.ignoreUpstreamProxyCertificate : undefined,
            agent: handlerOpts.httpsAgent,
        }, requestCallback)

        : http.request(origin!, {
            ...options as unknown as http.RequestOptions,
            agent: tunnelAgent ?? handlerOpts.httpAgent,
        }, requestCallback);

    client.once('socket', (socket: SocketWithPreviousStats) => {
        // `forwardTunnel()` counts the whole tunnel, including its CONNECT request.
        if (tunnelAgent) return;

        // Socket can be re-used by multiple requests.
        // That's why we need to track the previous stats.
        socket.previousBytesRead = socket.bytesRead;
        socket.previousBytesWritten = socket.bytesWritten;
        countTargetBytes(request.socket, socket, (handler) => response.once('close', handler));
    });

    // Can't use pipeline here as it automatically destroys the streams
    request.pipe(client);

    // Mirrors chain.ts: if the client-facing side goes away before the
    // upstream request/response completes (e.g. server.close(true) during
    // shutdown, or the client disconnecting early), destroy the outbound
    // request/socket too, so it isn't left dangling indefinitely.
    // This runs before the byte-counting `close` handler registered above
    // (it's added later, asynchronously, once a socket exists) - that's fine,
    // since destroy() doesn't affect the already-recorded bytesRead/bytesWritten.
    response.on('close', () => {
        client.destroy();
    });

    client.on('error', (error: NodeJS.ErrnoException) => {
        if (response.headersSent) {
            resolve();
            return;
        }

        // The upstream proxy has refused the tunnel.
        if (error instanceof RequestError) {
            reject(error);
            return;
        }

        const statusCode = errorCodeToStatusCode[error.code!] ?? badGatewayStatusCodes.GENERIC_ERROR;

        response.statusCode = !proxy && error.code === 'ENOTFOUND' ? 404 : statusCode;
        response.setHeader('content-type', 'text/plain; charset=utf-8');
        response.end(http.STATUS_CODES[response.statusCode]);

        resolve();
    });
});
