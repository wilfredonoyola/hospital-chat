/**
 * Contract between the API and its clients (web and mobile): the shape of the
 * data as it travels over the network. Dates are ISO strings because JSON has no
 * dates.
 *
 * It is a declaration file (.d.ts): types only, no code to compile or
 * publish. If the API changes a field, the web app stops compiling.
 */

export type Role = 'ADMIN' | 'SUPERVISOR' | 'STAFF';

export type MessagePriority = 'NORMAL' | 'URGENT';

export interface DepartmentSummary {
  id: string;
  name: string;
}

export interface UserProfile {
  id: string;
  fullName: string;
  role: Role;
  staffCode: string | null;
  email: string | null;
  isActive: boolean;
  departments: DepartmentSummary[];
}

export interface LoginResponse {
  accessToken: string;
  tokenType: 'Bearer';
  /** Token lifetime in seconds. */
  expiresIn: number;
  user: { id: string; fullName: string; role: Role };
}

export interface MessageView {
  id: string;
  departmentId: string;
  body: string;
  priority: MessagePriority;
  /** ISO 8601 */
  createdAt: string;
  author: { id: string; fullName: string; role: Role };
}

/** One channel page, newest to oldest. */
export interface MessagePage {
  items: MessageView[];
  /** To request the previous page (`?before=`). null if there are no more. */
  nextCursor: string | null;
}

export interface SendMessageRequest {
  body: string;
  priority?: MessagePriority;
}

export interface ApiError {
  statusCode: number;
  message: string | string[];
}

export type JoinResult = { ok: true } | { ok: false; message: string };

/** Events the server emits to the client. */
export interface ServerToClientEvents {
  'message:new': (message: MessageView) => void;
  'session:invalid': (reason: string) => void;
}

/** Events the client emits to the server (with acknowledgement). */
export interface ClientToServerEvents {
  'department:join': (data: { departmentId: string }, ack: (result: JoinResult) => void) => void;
  'department:leave': (data: { departmentId: string }, ack: (result: JoinResult) => void) => void;
}
