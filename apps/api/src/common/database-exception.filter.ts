import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus, Logger } from '@nestjs/common';
import type { Response } from 'express';
import { QueryFailedError } from 'typeorm';

interface PgError {
  code?: string;
  constraint?: string;
}

/** Messages for constraints a user can violate with normal data. */
const CONSTRAINT_MESSAGES: Record<string, string> = {
  users_staff_code_unique: 'A person with that code already exists',
  users_email_unique: 'A user with that email already exists',
  departments_name_unique: 'A department with that name already exists',
  department_members_department_fk: 'One of the given departments does not exist',
};

// Postgres error codes: https://www.postgresql.org/docs/current/errcodes-appendix.html
const PG_STATUS: Record<string, { status: HttpStatus; fallback: string }> = {
  '23505': { status: HttpStatus.CONFLICT, fallback: 'The record already exists' },
  '23503': { status: HttpStatus.BAD_REQUEST, fallback: 'Reference to a nonexistent record' },
  '23514': { status: HttpStatus.BAD_REQUEST, fallback: 'The data does not meet the rules' },
  '22P02': { status: HttpStatus.BAD_REQUEST, fallback: 'Invalid data format' },
  // statement_timeout: the query was cancelled. 503 so the client knows it can retry.
  '57014': {
    status: HttpStatus.SERVICE_UNAVAILABLE,
    fallback: 'The service is taking longer than usual. Try again.',
  },
};

/**
 * Translates database constraint violations into 409/400 instead of 500.
 * The database is the last line of defense: if two requests create the same
 * code at once, prior validation is not enough and the UNIQUE decides.
 * Any other database error is still a 500 and gets logged.
 */
@Catch(QueryFailedError)
export class DatabaseExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(DatabaseExceptionFilter.name);

  catch(exception: QueryFailedError, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const { code, constraint } = exception.driverError as PgError;
    const mapped = code ? PG_STATUS[code] : undefined;

    if (!mapped) {
      this.logger.error(exception.message, exception.stack);
      response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        message: 'Internal error',
      });
      return;
    }

    response.status(mapped.status).json({
      statusCode: mapped.status,
      message: (constraint && CONSTRAINT_MESSAGES[constraint]) ?? mapped.fallback,
    });
  }
}
