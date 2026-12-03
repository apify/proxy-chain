const DEFAULT_HALF_CLOSED_TUNNEL_TIMEOUT_MILLIS = 60_000;

// The longest delay a timer accepts. Node.js silently turns anything above it, and NaN, into 1 ms.
const MAX_TIMER_DELAY_MILLIS = 2 ** 31 - 1;

// Applies the default to the `halfClosedTunnelTimeoutMillis` option and throws if it is not a delay a timer can honour.
export const resolveHalfClosedTunnelTimeoutMillis = (halfClosedTunnelTimeoutMillis: number | undefined): number => {
    if (halfClosedTunnelTimeoutMillis === undefined || halfClosedTunnelTimeoutMillis === null) {
        return DEFAULT_HALF_CLOSED_TUNNEL_TIMEOUT_MILLIS;
    }

    const isValid = typeof halfClosedTunnelTimeoutMillis === 'number'
        && halfClosedTunnelTimeoutMillis >= 0
        && halfClosedTunnelTimeoutMillis <= MAX_TIMER_DELAY_MILLIS;

    if (!isValid) {
        throw new Error(
            `The "halfClosedTunnelTimeoutMillis" option must be a number between 0 and ${MAX_TIMER_DELAY_MILLIS}`
            + ` (was ${halfClosedTunnelTimeoutMillis})`,
        );
    }

    return halfClosedTunnelTimeoutMillis;
};
