import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { Server, type ConnectionStats } from '../../src/server.js';

describe('Server requestFinished event', () => {
    let targetServer: http.Server;
    let targetPort: number;
    let proxyServer: Server;
    let proxyPort: number;

    beforeAll(async () => {
        targetServer = http.createServer((_req, res) => {
            res.writeHead(200, { 'Content-Type': 'text/plain' });
            res.end('hello world');
        });
        await new Promise<void>((resolve) => {
            targetServer.listen(0, '127.0.0.1', () => {
                const addr = targetServer.address();
                if (addr && typeof addr !== 'string') targetPort = addr.port;
                resolve();
            });
        });

        proxyServer = new Server({ port: 0, host: '127.0.0.1' });
        await proxyServer.listen();
        proxyPort = proxyServer.port;
    });

    afterAll(async () => {
        await proxyServer.close(true);
        await new Promise<void>((resolve) => {
            targetServer.close(() => resolve());
        });
    });

    it('emits requestFinished for each HTTP request on a persistent connection', async () => {
        const events: Array<{
            connectionId?: number;
            url?: string;
            statusCode: number;
            stats?: ConnectionStats;
        }> = [];

        proxyServer.on('requestFinished', ({ connectionId, request, response, stats }: {
            connectionId?: number;
            request: http.IncomingMessage;
            response: http.ServerResponse;
            stats?: ConnectionStats;
        }) => {
            events.push({
                connectionId,
                url: request.url,
                statusCode: response.statusCode,
                stats,
            });
        });

        const agent = new http.Agent({ keepAlive: true, maxSockets: 1 });
        const makeRequest = (path: string) => new Promise<string>((resolve, reject) => {
            const req = http.request({
                host: '127.0.0.1',
                port: proxyPort,
                method: 'GET',
                path: `http://127.0.0.1:${targetPort}${path}`,
                agent,
            }, (res) => {
                let body = '';
                res.on('data', (chunk) => { body += chunk; });
                res.on('end', () => resolve(body));
            });
            req.on('error', reject);
            req.end();
        });

        expect(await makeRequest('/one')).toBe('hello world');
        expect(await makeRequest('/two')).toBe('hello world');
        agent.destroy();

        // Allow response finish listeners to flush
        await new Promise((r) => { setTimeout(r, 20); });

        expect(events).toHaveLength(2);
        expect(events[0].connectionId).toBe(events[1].connectionId);
        expect(events[0].statusCode).toBe(200);
        expect(events[1].statusCode).toBe(200);
        expect(events[0].stats).toBeDefined();
        expect(events[0].stats!.srcTxBytes).toBeGreaterThan(0);
        expect(events[1].stats!.srcTxBytes).toBeGreaterThan(0);
    });
});
