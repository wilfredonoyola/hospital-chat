import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Role } from '../users/role';
import { MAX_BODY_LENGTH, validateNewMessage } from './message-rules';
import { MessagePriority } from './message.entity';

const valid = {
  body: 'Patient in bed 4 requests pain relief',
  priority: MessagePriority.NORMAL,
  authorRole: Role.STAFF,
};

describe('validateNewMessage', () => {
  it('trims the text and keeps the priority', () => {
    expect(validateNewMessage({ ...valid, body: '  Bed 4 ready  ' })).toEqual({
      body: 'Bed 4 ready',
      priority: 'NORMAL',
    });
  });

  it('R2: a supervisor can send urgent messages', () => {
    const result = validateNewMessage({
      ...valid,
      priority: MessagePriority.URGENT,
      authorRole: Role.SUPERVISOR,
    });

    expect(result.priority).toBe('URGENT');
  });

  it.each([Role.STAFF, Role.ADMIN])('R2: a %s cannot send urgent messages', (authorRole) => {
    expect(() =>
      validateNewMessage({ ...valid, priority: MessagePriority.URGENT, authorRole }),
    ).toThrow(ForbiddenException);
  });

  it.each(['', '   ', '\n\t'])('R3: rejects an empty text (%j)', (body) => {
    expect(() => validateNewMessage({ ...valid, body })).toThrow(BadRequestException);
  });

  it('R3: accepts the maximum and rejects one more character', () => {
    expect(() => validateNewMessage({ ...valid, body: 'a'.repeat(MAX_BODY_LENGTH) })).not.toThrow();
    expect(() => validateNewMessage({ ...valid, body: 'a'.repeat(MAX_BODY_LENGTH + 1) })).toThrow(
      /2000 characters/,
    );
  });

  it('rejects a nonexistent priority even if it bypasses the DTO', () => {
    expect(() => validateNewMessage({ ...valid, priority: 'CRITICAL' as MessagePriority })).toThrow(
      BadRequestException,
    );
  });
});
