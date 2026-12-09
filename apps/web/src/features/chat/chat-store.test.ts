import { useSession } from '@/lib/session-store';
import { useChatStore } from './chat-store';

describe('chat-store', () => {
  it('on sign-out it clears drafts and the active department (shared PC)', () => {
    useSession.getState().signIn({
      accessToken: 'jwt',
      tokenType: 'Bearer',
      expiresIn: 1800,
      user: { id: 'ana', fullName: 'Ana Martínez', role: 'STAFF' },
    });
    useChatStore.getState().selectDepartment('emergency');
    useChatStore.getState().setDraft('emergency', 'Patient in bed 4 with…');

    useSession.getState().signOut();

    expect(useChatStore.getState()).toMatchObject({ activeDepartmentId: null, drafts: {} });
  });
});
