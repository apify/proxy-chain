import type http from 'node:http';
import type net from 'node:net';
import { promisify } from 'node:util';

export const customConnect = async (socket: net.Socket, server: http.Server): Promise<void> => {
    // `countTargetBytes(socket, socket)` is incorrect here since `socket` is not a target.
    // We would have to create a new stream and pipe traffic through that,
    // however this would also increase CPU usage.
    // Also, counting bytes here is not correct since we don't know how the response is generated
    // (whether any additional sockets are used).

    const asyncWrite = promisify(socket.write).bind(socket);

    // The client may have disconnected while `prepareRequestFunction` was running.
    // That is a normal event, not a proxy error, so end the request quietly.
    if (socket.destroyed || !socket.writable) {
        socket.destroy();
        return;
    }

    try {
        await asyncWrite('HTTP/1.1 200 Connection Established\r\n\r\n');
    } catch (error) {
        const { code } = error as NodeJS.ErrnoException;
        if (code === 'EPIPE' || code === 'ECONNRESET' || code === 'ERR_STREAM_DESTROYED') {
            socket.destroy();
            return;
        }
        throw error;
    }
    server.emit('connection', socket);

    return new Promise((resolve) => {
        if (socket.destroyed) {
            resolve();
            return;
        }

        socket.once('close', () => {
            resolve();
        });
    });
};
