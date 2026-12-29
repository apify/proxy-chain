import http from 'node:http';
import { PassThrough, Readable } from 'node:stream';

import { describe, expect, it } from 'vitest';

import { handleCustomResponse } from '../../src/custom_response.js';

// A bare ServerResponse never consumes what is written to it, so a piped body
// would stall. Assigning a socket makes it write there, like a real connection.
const captureResponse = (request: http.IncomingMessage): { response: http.ServerResponse, written: () => string } => {
    const socket = new PassThrough();
    const chunks: Buffer[] = [];
    socket.on('data', (chunk: Buffer) => chunks.push(chunk));
    const response = new http.ServerResponse(request);
    response.assignSocket(socket as unknown as http.IncomingMessage['socket']);
    return { response, written: () => Buffer.concat(chunks).toString('utf8') };
};

describe('handleCustomResponse()', () => {
    it('pipes a readable body to the response', async () => {
        const request = new http.IncomingMessage(null as never);
        const { response, written } = captureResponse(request);

        await handleCustomResponse(request, response, {
            customResponseFunction: () => ({
                statusCode: 201,
                headers: { 'X-Body': 'stream' },
                body: Readable.from(['Hello, ', 'stream']),
            }),
        });

        expect(response.statusCode).toBe(201);
        expect(response.getHeader('X-Body')).toBe('stream');
        expect(written()).toContain('Hello, stream');
        expect(response.writableEnded).toBe(true);
    });

    it('rejects when the readable body fails', async () => {
        const request = new http.IncomingMessage(null as never);
        const response = new http.ServerResponse(request);
        const body = new Readable({ read() {} });
        body.destroy(new Error('stream broke'));

        await expect(handleCustomResponse(request, response, {
            customResponseFunction: () => ({ body }),
        })).rejects.toThrow('stream broke');
    });

    it('still writes a string body', async () => {
        const request = new http.IncomingMessage(null as never);
        const { response, written } = captureResponse(request);

        await handleCustomResponse(request, response, {
            customResponseFunction: () => ({ body: 'plain text' }),
        });

        expect(written()).toContain('plain text');
        expect(response.writableEnded).toBe(true);
    });
});
