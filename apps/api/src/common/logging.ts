import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Params } from 'nestjs-pino';
import type { Env } from '../config/env';

export const REQUEST_ID_HEADER = 'x-request-id';

/** An id coming from outside is accepted only if it looks reasonable: prevents injecting junk into logs. */
const VALID_REQUEST_ID = /^[\w.-]{8,128}$/;

export function resolveRequestId(incoming: unknown): string {
  return typeof incoming === 'string' && VALID_REQUEST_ID.test(incoming) ? incoming : randomUUID();
}

/** Fields that must never end up in a log, even if someone logs a whole object. */
export const REDACTED_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  'pin',
  'password',
  'accessToken',
  'token',
  '*.pin',
  '*.password',
  '*.accessToken',
  '*.token',
];

/**
 * One-line JSON logs per event, ready to be searched in Application
 * Insights / Log Analytics. Every request carries a correlation id that shows
 * up in all its logs and returns to the client in X-Request-Id: a user reports
 * an error with that id and everything that happened in that request is found.
 */
export function buildLoggerParams(env: Pick<Env, 'LOG_LEVEL'>): Params {
  return {
    pinoHttp: {
      level: env.LOG_LEVEL,
      genReqId: (req: IncomingMessage, res: ServerResponse) => {
        const id = resolveRequestId(req.headers[REQUEST_ID_HEADER]);
        res.setHeader('X-Request-Id', id);
        return id;
      },
      redact: { paths: REDACTED_PATHS, censor: '[redacted]' },
      // The load balancer calls /health every few seconds: it would be pure noise.
      autoLogging: { ignore: (req) => req.url?.startsWith('/health') ?? false },
      customLogLevel: (_req, res, error) => {
        if (error || res.statusCode >= 500) return 'error';
        if (res.statusCode >= 400) return 'warn';
        return 'info';
      },
      // Only what is needed from the request: no headers or bodies.
      serializers: {
        req: (req: { id: string; method: string; url: string }) => ({
          id: req.id,
          method: req.method,
          url: req.url,
        }),
        res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
      },
    },
  };
}
