import { Writable } from 'node:stream';
import pino from 'pino';
import { buildLoggerParams, REDACTED_PATHS, resolveRequestId } from './logging';

describe('logging', () => {
  describe('resolveRequestId', () => {
    it('keeps the id sent by the proxy if it has a valid shape', () => {
      expect(resolveRequestId('front-door-1234abcd')).toBe('front-door-1234abcd');
    });

    it.each([undefined, '', 'short', 'with spaces and {json}', 'x'.repeat(200), ['a', 'b']])(
      'generates a new one if the incoming one is unusable (%j)',
      (incoming) => {
        expect(resolveRequestId(incoming)).toMatch(/^[0-9a-f-]{36}$/);
      },
    );
  });

  it('never writes PIN, password or token, even if the whole object is logged', () => {
    const lines: string[] = [];
    const sink = new Writable({
      write(chunk: Buffer, _encoding, done) {
        lines.push(chunk.toString());
        done();
      },
    });
    const logger = pino({ redact: { paths: REDACTED_PATHS, censor: '[redacted]' } }, sink);

    logger.info({ body: { staffCode: 'ENF001', pin: '2580' } }, 'login');
    logger.info({ password: 'my-password', accessToken: 'eyJ...' }, 'admin');

    const output = lines.join('');
    expect(output).not.toMatch(/2580|my-password|eyJ/);
    expect(output).toContain('ENF001');
    expect(output).toContain('[redacted]');
  });

  it('picks the level from the request outcome and does not log /health', () => {
    const { pinoHttp } = buildLoggerParams({ LOG_LEVEL: 'info' }) as {
      pinoHttp: {
        customLogLevel: (req: unknown, res: { statusCode: number }, error?: Error) => string;
        autoLogging: { ignore: (req: { url?: string }) => boolean };
      };
    };

    expect(pinoHttp.customLogLevel({}, { statusCode: 200 })).toBe('info');
    expect(pinoHttp.customLogLevel({}, { statusCode: 401 })).toBe('warn');
    expect(pinoHttp.customLogLevel({}, { statusCode: 503 })).toBe('error');
    expect(pinoHttp.autoLogging.ignore({ url: '/health' })).toBe(true);
    expect(pinoHttp.autoLogging.ignore({ url: '/auth/me' })).toBe(false);
  });
});
