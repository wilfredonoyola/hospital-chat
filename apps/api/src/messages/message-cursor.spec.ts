import { BadRequestException } from '@nestjs/common';
import { decodeCursor, encodeCursor } from './message-cursor';

describe('message cursor', () => {
  const cursor = {
    createdAt: '2026-11-12 18:03:00.123456-06',
    id: '5e2e8b12-2110-4581-8fce-16e85531519b',
  };

  it('round trip keeps the microseconds', () => {
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
  });

  it('is opaque: does not expose the structure in the URL', () => {
    expect(encodeCursor(cursor)).toMatch(/^[\w-]+$/);
  });

  it.each([
    ['garbage', 'not-a-cursor'],
    ['invalid date', Buffer.from(`yesterday|${cursor.id}`).toString('base64url')],
    ['invalid id', Buffer.from(`${cursor.createdAt}|123`).toString('base64url')],
    [
      'injection',
      Buffer.from(`${cursor.createdAt}'; DROP TABLE messages;--|${cursor.id}`).toString(
        'base64url',
      ),
    ],
    ['extra parts', Buffer.from(`${cursor.createdAt}|${cursor.id}|x`).toString('base64url')],
  ])('rejects a cursor with %s', (_case, value) => {
    expect(() => decodeCursor(value)).toThrow(BadRequestException);
  });
});
