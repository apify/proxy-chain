import http from 'node:http';
import net from 'node:net';

import { describe, expect, it, vi } from 'vitest';

import { customConnect } from '../../src/custom_connect.js';

describe('customConnect', () => {
    it('ends quietly when the client socket is already destroyed', async () => {
        const socket = new net.Socket();
        socket.destroy();
        const server = new http.Server();
        const emit = vi.spyOn(server, 'emit');

        await expect(customConnect(socket, server)).resolves.toBeUndefined();
        expect(emit).not.toHaveBeenCalledWith('connection', socket);
    });

    it('ends quietly when writing the 200 response fails with EPIPE', async () => {
        const socket = new net.Socket();
        vi.spyOn(socket, 'writable', 'get').mockReturnValue(true);
        vi.spyOn(socket, 'write').mockImplementation(((_data: unknown, cb: (err?: Error | null) => void) => {
            cb(Object.assign(new Error('write EPIPE'), { code: 'EPIPE' }));
            return false;
        }) as never);
        const server = new http.Server();
        const emit = vi.spyOn(server, 'emit');

        await expect(customConnect(socket, server)).resolves.toBeUndefined();
        expect(socket.destroyed).toBe(true);
        expect(emit).not.toHaveBeenCalledWith('connection', socket);
    });

    it('rethrows unexpected write errors', async () => {
        const socket = new net.Socket();
        vi.spyOn(socket, 'writable', 'get').mockReturnValue(true);
        vi.spyOn(socket, 'write').mockImplementation(((_data: unknown, cb: (err?: Error | null) => void) => {
            cb(Object.assign(new Error('boom'), { code: 'EOTHER' }));
            return false;
        }) as never);

        await expect(customConnect(socket, new http.Server())).rejects.toThrow('boom');
    });
});
