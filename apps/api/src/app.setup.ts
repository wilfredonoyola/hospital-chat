import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { CorsIoAdapter } from './common/cors-io.adapter';
import { DatabaseExceptionFilter } from './common/database-exception.filter';
import { Env } from './config/env';

/**
 * HTTP configuration of the app. It lives apart from main.ts so the e2e tests
 * boot exactly the same app that runs in production, not a copy that drifts
 * over time.
 */
export function configureApp(app: INestApplication): void {
  const config = app.get(ConfigService<Env, true>);
  // All Nest logs (including startup logs) go out through pino as JSON.
  app.useLogger(app.get(Logger));

  // Behind App Service / Front Door, req.ip must be the client IP
  // (X-Forwarded-For), not the load balancer's: the rate limit and the IP
  // stored in the audit log depend on it.
  const trustProxy = config.get('TRUST_PROXY', { infer: true });
  if (trustProxy > 0) {
    (app as NestExpressApplication).set('trust proxy', trustProxy);
  }

  app.use(helmet());
  const origins = config.get('CORS_ORIGINS', { infer: true });
  app.enableCors({ origin: origins });
  app.useWebSocketAdapter(new CorsIoAdapter(app, origins));
  app.enableShutdownHooks();

  // whitelist + forbidNonWhitelisted: any field not in the DTO is rejected
  // with 400 (prevents mass assignment, e.g. sending "role": "ADMIN").
  app.useGlobalPipes(
    new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
  );
  app.useGlobalFilters(new DatabaseExceptionFilter());
}
