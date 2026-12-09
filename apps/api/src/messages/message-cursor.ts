import { BadRequestException } from '@nestjs/common';
import { isUUID } from 'class-validator';

/**
 * Opaque cursor for paginating backwards: the position of the last message on
 * the page (exact timestamp + id as tie-breaker). The timestamp is Postgres
 * text to keep the microseconds that a JavaScript Date loses.
 *
 * Why a cursor and not OFFSET: with OFFSET the database reads and discards all
 * previous rows (slower the further back you go), and if new messages arrive
 * between pages, messages get repeated or skipped.
 */
export interface MessageCursor {
  createdAt: string;
  id: string;
}

const PG_TIMESTAMP = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(\.\d{1,6})?[+-]\d{2}(:\d{2})?$/;

export function encodeCursor(cursor: MessageCursor): string {
  return Buffer.from(`${cursor.createdAt}|${cursor.id}`).toString('base64url');
}

export function decodeCursor(value: string): MessageCursor {
  const [createdAt, id, ...rest] = Buffer.from(value, 'base64url').toString('utf8').split('|');
  if (rest.length > 0 || !createdAt || !PG_TIMESTAMP.test(createdAt) || !id || !isUUID(id)) {
    throw new BadRequestException('Invalid cursor');
  }
  return { createdAt, id };
}
