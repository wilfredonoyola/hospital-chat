import { create } from 'zustand';
import { useSession } from '@/lib/session-store';

interface ChatState {
  activeDepartmentId: string | null;
  /** Draft per department: switching departments does not lose what was being typed. */
  drafts: Record<string, string>;
  selectDepartment: (departmentId: string) => void;
  setDraft: (departmentId: string, text: string) => void;
  reset: () => void;
}

/**
 * UI state that does not come from the server. Messages and the profile
 * live in TanStack Query; here is only what the user is doing.
 */
export const useChatStore = create<ChatState>()((set) => ({
  activeDepartmentId: null,
  drafts: {},
  selectDepartment: (departmentId) => set({ activeDepartmentId: departmentId }),
  setDraft: (departmentId, text) =>
    set((state) => ({ drafts: { ...state.drafts, [departmentId]: text } })),
  reset: () => set({ activeDepartmentId: null, drafts: {} }),
}));

// Drafts are cleared on sign-out: on a shared PC, whoever signs in next in
// the same tab must not see what the previous person was typing.
useSession.subscribe((state, previous) => {
  if (previous.token && !state.token) {
    useChatStore.getState().reset();
  }
});
