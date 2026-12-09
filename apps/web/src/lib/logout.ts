import { apiFetch } from './api';
import { useSession } from './session-store';

/**
 * Signs out on the server (revokes all of the person's tokens) and in the
 * browser. The local session is closed even if the API does not respond.
 */
export function logout(): void {
  void apiFetch('/auth/logout', { method: 'POST' }).catch(() => undefined);
  useSession.getState().signOut();
}
