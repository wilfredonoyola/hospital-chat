import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Role } from '../users/role';
import { MESSAGE_PRIORITIES, MessagePriority } from './message.entity';

export const MAX_BODY_LENGTH = 2000;

/**
 * Rules for a new message, in a pure function: tested without a database or
 * a running NestJS. It is the only thing extracted from the service; the rest
 * of the module follows the standard NestJS structure (see ADR 0004).
 */
export function validateNewMessage(input: {
  body: string;
  priority: MessagePriority;
  authorRole: Role;
}): { body: string; priority: MessagePriority } {
  const body = input.body.trim();

  if (body.length === 0) {
    throw new BadRequestException('The message cannot be empty');
  }
  if (body.length > MAX_BODY_LENGTH) {
    throw new BadRequestException(
      `The message cannot be longer than ${MAX_BODY_LENGTH} characters`,
    );
  }
  if (!MESSAGE_PRIORITIES.includes(input.priority)) {
    throw new BadRequestException('Invalid priority');
  }
  if (input.priority === MessagePriority.URGENT && input.authorRole !== Role.SUPERVISOR) {
    throw new ForbiddenException('Only a supervisor can send urgent messages');
  }

  return { body, priority: input.priority };
}
