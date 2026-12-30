import { EventEmitter } from 'node:events';
import http from 'node:http';
import https from 'node:https';
import { Socket } from 'node:net';

import { describe, expect, it, vi } from 'vitest';

import { chain } from '../../src/chain.js';

describe.each(['http', 'https'])('CONNECT via %s', (protocol) => {
    it.each([false, true])('uses a fresh connection unless a custom agent is supplied (custom: %s)', (custom) => {
        const transport = protocol === 'https' ? https : http;
        const agent = custom ? new transport.Agent() : undefined;
        const stop = new Error('stop before opening a socket');
        const request = vi.spyOn(transport, 'request').mockImplementation(() => {
            throw stop;
        });

        try {
            expect(() => chain({
                request: { url: 'example.com:443' },
                sourceSocket: new Socket(),
                handlerOpts: {
                    upstreamProxyUrlParsed: new URL(`${protocol}://proxy.example`),
                    ignoreUpstreamProxyCertificate: false,
                    halfClosedTunnelTimeoutMillis: 1000,
                    [`${protocol}Agent`]: agent,
                },
                server: Object.assign(new EventEmitter(), { log: vi.fn() }),
                isPlain: false,
            })).toThrow(stop);
            expect(request).toHaveBeenCalledWith(`${protocol}://proxy.example`, expect.objectContaining({
                method: 'CONNECT',
                agent: agent ?? false,
            }));
        } finally {
            request.mockRestore();
            agent?.destroy();
        }
    });
});
