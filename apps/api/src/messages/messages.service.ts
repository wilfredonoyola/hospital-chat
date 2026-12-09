import type { MessagePage, MessageView } from '@hospital-chat/shared';
import { ForbiddenException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { AuthUser } from '../auth/auth-user';
import { Clock } from '../common/clock';
import { Role } from '../users/role';
import { decodeCursor, encodeCursor } from './message-cursor';
import { validateNewMessage } from './message-rules';
import { Message, MessagePriority } from './message.entity';

interface MessageRow {
  id: string;
  department_id: string;
  body: string;
  priority: MessagePriority;
  created_at: Date;
  author_id: string;
  author_name: string;
  author_role: Role;
  /** created_at as Postgres text: keeps the microseconds for the cursor. */
  created_at_exact: string;
}

const SELECT_VIEW = `
  SELECT m.id, m.department_id, m.body, m.priority, m.created_at, m.created_at::text AS created_at_exact,
         u.id AS author_id, u.full_name AS author_name, u.role AS author_role
    FROM messages m
    JOIN users u ON u.id = m.author_id`;

@Injectable()
export class MessagesService {
  constructor(
    @InjectRepository(Message) private readonly messages: Repository<Message>,
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
  ) {}

  /**
   * Returns the same MessageView as the read and the socket event:
   * the client renders a message the same way wherever it comes from.
   */
  async send(
    author: AuthUser,
    departmentId: string,
    input: { body: string; priority?: MessagePriority },
  ): Promise<MessageView> {
    // R1 first: someone outside the department does not even learn whether their message was valid.
    await this.ensureMember(author.id, departmentId);

    const { body, priority } = validateNewMessage({
      body: input.body,
      priority: input.priority ?? MessagePriority.NORMAL,
      authorRole: author.role,
    });

    const saved = await this.messages.save(
      this.messages.create({
        departmentId,
        authorId: author.id, // always from the token, never from the body
        body,
        priority,
        createdAt: this.clock.now(), // R4: the server sets the timestamp
      }),
    );

    const [view] = await this.queryViews(`${SELECT_VIEW} WHERE m.id = $1`, [saved.id]);
    return view;
  }

  /**
   * One channel page, newest to oldest, with the author in the same query
   * (no N+1). Without `before`, the newest page; with `before`, the page
   * before that cursor. Uses the index
   * messages(department_id, created_at DESC, id DESC): it reads only the page
   * rows, no matter how far back it is.
   */
  async page(
    readerId: string,
    departmentId: string,
    limit: number,
    before?: string,
  ): Promise<MessagePage> {
    const cursor = before ? decodeCursor(before) : null;
    await this.ensureMember(readerId, departmentId);

    // Fetch one extra to know whether there is an older page without another query.
    const rows = cursor
      ? await this.dataSource.query<MessageRow[]>(
          `${SELECT_VIEW}
            WHERE m.department_id = $1
              AND (m.created_at, m.id) < ($2::timestamptz, $3::uuid)
            ORDER BY m.created_at DESC, m.id DESC
            LIMIT $4`,
          [departmentId, cursor.createdAt, cursor.id, limit + 1],
        )
      : await this.dataSource.query<MessageRow[]>(
          `${SELECT_VIEW}
            WHERE m.department_id = $1
            ORDER BY m.created_at DESC, m.id DESC
            LIMIT $2`,
          [departmentId, limit + 1],
        );

    const hasMore = rows.length > limit;
    const pageRows = rows.slice(0, limit);
    const last = pageRows.at(-1);
    return {
      items: pageRows.map(toView),
      nextCursor:
        hasMore && last ? encodeCursor({ createdAt: last.created_at_exact, id: last.id }) : null,
    };
  }

  /**
   * R1: only members of an active department can read, write or join its
   * socket room. Same error if the department does not exist, is inactive or
   * belongs to others.
   */
  async ensureMember(userId: string, departmentId: string): Promise<void> {
    const rows = await this.dataSource.query<unknown[]>(
      `SELECT 1
         FROM department_members dm
         JOIN departments d ON d.id = dm.department_id
        WHERE dm.user_id = $1 AND dm.department_id = $2 AND d.is_active`,
      [userId, departmentId],
    );
    if (rows.length === 0) {
      throw new ForbiddenException('You do not have access to this department');
    }
  }

  private async queryViews(sql: string, params: unknown[]): Promise<MessageView[]> {
    const rows = await this.dataSource.query<MessageRow[]>(sql, params);
    return rows.map(toView);
  }
}

function toView(row: MessageRow): MessageView {
  return {
    id: row.id,
    departmentId: row.department_id,
    body: row.body,
    priority: row.priority,
    createdAt: row.created_at.toISOString(),
    author: { id: row.author_id, fullName: row.author_name, role: row.author_role },
  };
}
