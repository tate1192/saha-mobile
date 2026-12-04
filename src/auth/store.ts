import { create } from 'zustand';
import { api } from '@/src/api/client';
import type { Capability, LoginInput, Session, Tenant, User } from '@/src/api/types';
import { clearOfflineData } from '@/src/offline/cleanup';
import { getOfflineScope, setOfflineScope } from '@/src/offline/scope';
import { clearSession, loadSession, saveSession } from './storage';

interface AuthState {
  token: string | null;
  user: User | null;
  tenant: Tenant | null;
  capabilities: Capability[];
  hydrated: boolean;
  hydrate: () => Promise<void>;
  login: (input: LoginInput) => Promise<void>;
  adopt: (session: Session) => Promise<void>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => {
  /** Persists a session built outside the mock API (real Odoo login). */
  async function adoptSession(session: Session): Promise<void> {
    const nextScope = { tenant: session.tenant.code, user: session.user.id };
    const previousScope = getOfflineScope();

    if (
      previousScope &&
      (previousScope.tenant !== nextScope.tenant ||
        previousScope.user !== nextScope.user)
    ) {
      await clearOfflineData(previousScope);
    }

    setOfflineScope(nextScope);
    await saveSession(JSON.stringify(session));
    set({
      token: session.token,
      user: session.user,
      tenant: session.tenant,
      capabilities: session.capabilities,
      hydrated: true,
    });
  }

  return {
  token: null,
  user: null,
  tenant: null,
  capabilities: [],
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) return;
    try {
      const raw = await loadSession();
      if (raw) {
        const session = JSON.parse(raw) as Session;
        const expired =
          session.expires_at != null &&
          new Date(session.expires_at).getTime() <= Date.now();

        const scope = {
          tenant: session.tenant.code,
          user: session.user.id,
        };

        if (expired) {
          await clearOfflineData(scope);
          await clearSession();
          setOfflineScope(null);
        } else {
          setOfflineScope(scope);
          set({
            token: session.token,
            user: session.user,
            tenant: session.tenant,
            capabilities: session.capabilities ?? [],
          });
        }
      } else {
        setOfflineScope(null);
      }
    } catch {
      // Corrupt session: start clean.
      setOfflineScope(null);
    } finally {
      set({ hydrated: true });
    }
  },

  login: async (input) => {
    await adoptSession(await api.login(input));
  },

  adopt: adoptSession,

  logout: async () => {
    const scope = getOfflineScope();
    try {
      await api.logout();
    } finally {
      try {
        if (scope) await clearOfflineData(scope);
      } finally {
        setOfflineScope(null);
        await clearSession();
        set({
          token: null,
          user: null,
          tenant: null,
          capabilities: [],
          hydrated: true,
        });
      }
    }
  },
  };
});

export function useCapability(capability: Capability): boolean {
  return useAuthStore((state) => state.capabilities.includes(capability));
}
