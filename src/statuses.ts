import { STATUS_CODES } from 'node:http';

type HttpStatusCode = number;

export const badGatewayStatusCodes = {
    /**
     * Upstream has timed out.
     */
    TIMEOUT: 504,
    /**
     * Upstream responded with non-200 status code.
     */
    NON_200: 590,
    /**
     * Upstream respondend with status code different than 100-999.
     */
    STATUS_CODE_OUT_OF_RANGE: 592,
    /**
     * DNS lookup failed - EAI_NODATA or EAI_NONAME.
     */
    NOT_FOUND: 593,
    /**
     * Upstream refused connection.
     */
    CONNECTION_REFUSED: 594,
    /**
     * Connection reset due to loss of connection or timeout.
     */
    CONNECTION_RESET: 595,
    /**
     * Trying to write on a closed socket.
     */
    BROKEN_PIPE: 596,
    /**
     * Incorrect upstream credentials.
     */
    AUTH_FAILED: 597,
    /**
     * Generic upstream error.
     */
    GENERIC_ERROR: 599,
} as const;

STATUS_CODES['590'] = 'Non Successful';
STATUS_CODES['592'] = 'Status Code Out Of Range';
STATUS_CODES['593'] = 'Not Found';
STATUS_CODES['594'] = 'Connection Refused';
STATUS_CODES['595'] = 'Connection Reset';
STATUS_CODES['596'] = 'Broken Pipe';
STATUS_CODES['597'] = 'Auth Failed';
STATUS_CODES['599'] = 'Upstream Error';

export const createCustomStatusHttpResponse = (statusCode: number, statusMessage: string, message = '') => {
    return [
        `HTTP/1.1 ${statusCode} ${statusMessage || STATUS_CODES[statusCode] || 'Unknown Status Code'}`,
        'Connection: close',
        `Date: ${(new Date()).toUTCString()}`,
        `Content-Length: ${Buffer.byteLength(message)}`,
        ``,
        message,
    ].join('\r\n');
};

// https://nodejs.org/api/errors.html#common-system-errors
export const errorCodeToStatusCode: {[errorCode: string]: HttpStatusCode | undefined} = {
    ENOTFOUND: badGatewayStatusCodes.NOT_FOUND,
    ECONNREFUSED: badGatewayStatusCodes.CONNECTION_REFUSED,
    ECONNRESET: badGatewayStatusCodes.CONNECTION_RESET,
    EPIPE: badGatewayStatusCodes.BROKEN_PIPE,
    ETIMEDOUT: badGatewayStatusCodes.TIMEOUT,
} as const;

/** Translates the status code an upstream proxy has refused a CONNECT request with. */
export const refusedConnectToStatusCode = (upstreamStatusCode?: number): HttpStatusCode => {
    return upstreamStatusCode === 401 || upstreamStatusCode === 407
        ? badGatewayStatusCodes.AUTH_FAILED
        : badGatewayStatusCodes.NON_200;
};

export const socksErrorMessageToStatusCode = (socksErrorMessage: string): typeof badGatewayStatusCodes[keyof typeof badGatewayStatusCodes] => {
    switch (socksErrorMessage) {
        case 'Proxy connection timed out':
            return badGatewayStatusCodes.TIMEOUT;
        case 'Socks5 Authentication failed':
            return badGatewayStatusCodes.AUTH_FAILED;
        default:
            return badGatewayStatusCodes.GENERIC_ERROR;
    }
};
