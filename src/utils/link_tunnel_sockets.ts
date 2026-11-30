import type net from 'node:net';

// Pipes a CONNECT tunnel in both directions and makes sure neither socket outlives it.
//
// A tunnel whose one side has finished sending, or has closed, looks the same as one whose other side
// will never answer. From that point on it is destroyed once it has moved no data for
// `halfClosedTunnelTimeoutMillis`, unless that is 0. A tunnel with both sides open is never touched.
export const linkTunnelSockets = (sourceSocket: net.Socket, targetSocket: net.Socket, halfClosedTunnelTimeoutMillis: number): void => {
    let idleCheckInterval: NodeJS.Timeout | undefined;
    let lastProgress = '';

    // Received bytes count only while the other socket can still take them.
    // Queued bytes shrink whenever a write completes, so a slow reader is not idle
    // as long as it accepts at least one chunk per period.
    const getProgress = (): string => [
        targetSocket.destroyed ? 0 : sourceSocket.bytesRead,
        sourceSocket.destroyed ? 0 : targetSocket.bytesRead,
        sourceSocket.writableLength,
        targetSocket.writableLength,
    ].join(':');

    const destroyIfIdle = (): void => {
        const progress = getProgress();

        if (progress !== lastProgress) {
            lastProgress = progress;
            return;
        }

        sourceSocket.destroy();
        targetSocket.destroy();
    };

    const watchForIdleness = (): void => {
        if (idleCheckInterval || halfClosedTunnelTimeoutMillis === 0) return;

        lastProgress = getProgress();
        idleCheckInterval = setInterval(destroyIfIdle, halfClosedTunnelTimeoutMillis);
        idleCheckInterval.unref();
    };

    // Once one socket closes, the other one gets paused.
    // It has to keep flowing and be ended, otherwise it would remain open indefinitely.
    const closeOther = (otherSocket: net.Socket): void => {
        if (otherSocket.destroyed) {
            clearInterval(idleCheckInterval);
            return;
        }

        otherSocket.resume();

        if (otherSocket.writable) {
            otherSocket.end();
        }

        // Ending only sends FIN, the socket stays open until its peer answers.
        watchForIdleness();
    };

    sourceSocket.pipe(targetSocket);
    targetSocket.pipe(sourceSocket);

    sourceSocket.on('end', watchForIdleness);
    targetSocket.on('end', watchForIdleness);

    targetSocket.on('close', () => closeOther(sourceSocket));
    sourceSocket.on('close', () => closeOther(targetSocket));

    if (sourceSocket.readableEnded || targetSocket.readableEnded) {
        watchForIdleness();
    }
};
