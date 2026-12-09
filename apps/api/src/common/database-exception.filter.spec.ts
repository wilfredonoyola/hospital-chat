import { ArgumentsHost, Logger } from '@nestjs/common';
import { QueryFailedError } from 'typeorm';
import { DatabaseExceptionFilter } from './database-exception.filter';

function pgError(driverError: object) {
  return new QueryFailedError('INSERT ...', [], driverError as Error);
}

function run(exception: QueryFailedError) {
  const json = jest.fn();
  const status = jest.fn().mockReturnValue({ json });
  const host = {
    switchToHttp: () => ({ getResponse: () => ({ status }) }),
  } as unknown as ArgumentsHost;

  new DatabaseExceptionFilter().catch(exception, host);

  return { status: status.mock.calls[0][0] as number, body: json.mock.calls[0][0] };
}

describe('DatabaseExceptionFilter', () => {
  it('translates a known UNIQUE into 409 with a clear message', () => {
    const result = run(pgError({ code: '23505', constraint: 'users_staff_code_unique' }));

    expect(result.status).toBe(409);
    expect(result.body.message).toBe('A person with that code already exists');
  });

  it('translates a foreign key into 400', () => {
    const result = run(pgError({ code: '23503', constraint: 'department_members_department_fk' }));

    expect(result.status).toBe(400);
    expect(result.body.message).toBe('One of the given departments does not exist');
  });

  it('uses a generic message for untranslated constraints', () => {
    const result = run(pgError({ code: '23514', constraint: 'users_credentials_match_role' }));

    expect(result.status).toBe(400);
    expect(result.body.message).toBe('The data does not meet the rules');
  });

  it('does not expose the database error when it is not a constraint, but logs it', () => {
    const logError = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const exception = pgError({ code: 'XX000' });
    exception.message = 'canceling statement due to timeout';

    const result = run(exception);

    expect(result.status).toBe(500);
    expect(JSON.stringify(result.body)).not.toMatch(/statement/);
    expect(logError).toHaveBeenCalledWith('canceling statement due to timeout', exception.stack);
    logError.mockRestore();
  });

  it('a query cancelled by statement_timeout responds 503 (retryable)', () => {
    const result = run(pgError({ code: '57014' }));

    expect(result.status).toBe(503);
    expect(result.body.message).toMatch(/Try again/);
  });
});
