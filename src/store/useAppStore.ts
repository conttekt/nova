import { create } from 'zustand';
import i18n, { applyDocumentLanguage } from '@/src/i18n';
import { FEATURE_FLAGS } from '@/src/lib/flags';
import type {
  AdminUserRecord,
  CallKind,
  LanguageCode,
  ThemeMode,
} from '@/src/types/nova';

export interface ToastItem {
  id: string;
  message: string;
  tone?: 'info' | 'success' | 'warning' | 'danger';
}

export interface ActiveCallSession {
  id: string;
  conversationId: string;
  peerName: string;
  peerHandle?: string;
  avatarColor: string;
  kind: CallKind;
  isGroup: boolean;
  phase: 'outgoing' | 'incoming' | 'active' | 'reconnecting';
  startedAt: number;
}

interface AppStoreState {
  theme: ThemeMode;
  language: LanguageCode;
  isAuthenticated: boolean;
  hasProfile: boolean;
  newDeviceConfirmed: boolean;
  currentUserId: string;
  pendingPhone: string;
  pendingEmail: string;
  offlineSimulated: boolean;
  permissionDeniedKind: 'contacts' | 'camera' | 'microphone' | 'notifications' | null;
  simulatedErrorMessage: string | null;
  activeCall: ActiveCallSession | null;
  adminUser: AdminUserRecord | null;
  adminMfaVerified: boolean;
  toasts: ToastItem[];
  lastReadConversationId: string | null;
  backendFallbackActive: boolean;
  backendFallbackReason: string | null;

  setTheme: (theme: ThemeMode) => void;
  setLanguage: (lang: LanguageCode) => void;
  setPendingPhone: (phone: string) => void;
  setPendingEmail: (email: string) => void;
  completeAuth: (opts?: { hasProfile?: boolean; newDeviceConfirmed?: boolean; userId?: string }) => void;
  completeProfileSetup: () => void;
  confirmNewDevice: () => void;
  signOut: () => void;
  setOfflineSimulated: (offline: boolean) => void;
  setPermissionDeniedKind: (
    kind: 'contacts' | 'camera' | 'microphone' | 'notifications' | null
  ) => void;
  setSimulatedErrorMessage: (msg: string | null) => void;
  startCallSession: (session: ActiveCallSession) => void;
  updateCallPhase: (phase: ActiveCallSession['phase']) => void;
  endCallSession: () => void;
  setAdminSession: (admin: AdminUserRecord | null, mfaVerified: boolean) => void;
  pushToast: (message: string, tone?: ToastItem['tone']) => void;
  dismissToast: (id: string) => void;
  setLastReadConversationId: (id: string | null) => void;
  setBackendFallback: (active: boolean, reason?: string | null) => void;
}

function readLocal<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeLocal<T>(key: string, val: T): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore storage quota
  }
}

function removeLocal(key: string): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(key);
  } catch {
    // ignore
  }
}

export function applyThemeToDocument(mode: ThemeMode): void {
  if (typeof document === 'undefined') return;
  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  const isDark = mode === 'dark' || (mode === 'system' && prefersDark);
  document.documentElement.classList.toggle('dark', isDark);
}

const initialTheme = readLocal<ThemeMode>('nova_theme', 'light');
const initialLanguage: LanguageCode =
  typeof localStorage !== 'undefined' && localStorage.getItem('nova_lang') === 'ur'
    ? 'ur'
    : 'en';
const initialAuth = readLocal<{
  isAuthenticated: boolean;
  hasProfile: boolean;
  newDeviceConfirmed: boolean;
  currentUserId: string;
}>('nova_auth', {
  isAuthenticated: false,
  hasProfile: false,
  newDeviceConfirmed: false,
  currentUserId: 'usr-me',
});

// Never read admin session from localStorage outside explicit VITE_DEMO_MODE=true
const initialAdmin = FEATURE_FLAGS.DEMO_MODE
  ? readLocal<{
      adminUser: AdminUserRecord | null;
      adminMfaVerified: boolean;
    }>('nova_admin_auth', {
      adminUser: null,
      adminMfaVerified: false,
    })
  : { adminUser: null, adminMfaVerified: false };

if (!FEATURE_FLAGS.DEMO_MODE) {
  removeLocal('nova_admin_auth');
}

applyThemeToDocument(initialTheme);
applyDocumentLanguage(initialLanguage);

export const useAppStore = create<AppStoreState>((set, get) => ({
  theme: initialTheme,
  language: initialLanguage,
  isAuthenticated: initialAuth.isAuthenticated,
  hasProfile: initialAuth.hasProfile,
  newDeviceConfirmed: initialAuth.newDeviceConfirmed,
  currentUserId: initialAuth.currentUserId,
  pendingPhone: FEATURE_FLAGS.SHOW_DEMO_SHORTCUTS ? '+92 300 5550199' : '',
  pendingEmail: FEATURE_FLAGS.SHOW_DEMO_SHORTCUTS ? 'sara.khan@nova-mail.example' : '',
  offlineSimulated: false,
  permissionDeniedKind: null,
  simulatedErrorMessage: null,
  activeCall: null,
  adminUser: initialAdmin.adminUser,
  adminMfaVerified: initialAdmin.adminMfaVerified,
  toasts: [],
  lastReadConversationId: null,
  backendFallbackActive: false,
  backendFallbackReason: null,

  setTheme: (theme) => {
    writeLocal('nova_theme', theme);
    applyThemeToDocument(theme);
    set({ theme });
  },

  setLanguage: (language) => {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('nova_lang', language);
    }
    applyDocumentLanguage(language);
    i18n.changeLanguage(language);
    set({ language });
  },

  setPendingPhone: (pendingPhone) => set({ pendingPhone }),
  setPendingEmail: (pendingEmail) => set({ pendingEmail }),

  completeAuth: (opts) => {
    const next = {
      isAuthenticated: true,
      hasProfile: opts?.hasProfile ?? get().hasProfile,
      newDeviceConfirmed: opts?.newDeviceConfirmed ?? true,
      currentUserId: opts?.userId ?? get().currentUserId ?? 'usr-me',
    };
    writeLocal('nova_auth', next);
    set(next);
  },

  completeProfileSetup: () => {
    const next = {
      isAuthenticated: true,
      hasProfile: true,
      newDeviceConfirmed: true,
      currentUserId: get().currentUserId || 'usr-me',
    };
    writeLocal('nova_auth', next);
    set(next);
  },

  confirmNewDevice: () => {
    const next = {
      isAuthenticated: get().isAuthenticated,
      hasProfile: get().hasProfile,
      newDeviceConfirmed: true,
      currentUserId: get().currentUserId,
    };
    writeLocal('nova_auth', next);
    set({ newDeviceConfirmed: true });
  },

  signOut: () => {
    const next = {
      isAuthenticated: false,
      hasProfile: false,
      newDeviceConfirmed: false,
      currentUserId: 'usr-me',
    };
    writeLocal('nova_auth', next);
    set(next);
  },

  setOfflineSimulated: (offlineSimulated) => set({ offlineSimulated }),
  setPermissionDeniedKind: (permissionDeniedKind) => set({ permissionDeniedKind }),
  setSimulatedErrorMessage: (simulatedErrorMessage) => set({ simulatedErrorMessage }),

  startCallSession: (activeCall) => set({ activeCall }),
  updateCallPhase: (phase) => {
    const current = get().activeCall;
    if (!current) return;
    set({ activeCall: { ...current, phase } });
  },
  endCallSession: () => set({ activeCall: null }),

  setAdminSession: (adminUser, adminMfaVerified) => {
    if (FEATURE_FLAGS.DEMO_MODE) {
      writeLocal('nova_admin_auth', { adminUser, adminMfaVerified });
    } else {
      removeLocal('nova_admin_auth');
    }
    set({ adminUser, adminMfaVerified });
  },

  pushToast: (message, tone = 'info') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts, { id, message, tone }] }));
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        get().dismissToast(id);
      }, 3600);
    }
  },

  dismissToast: (id) =>
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),

  setLastReadConversationId: (lastReadConversationId) => set({ lastReadConversationId }),
  setBackendFallback: (backendFallbackActive, backendFallbackReason = null) =>
    set({ backendFallbackActive, backendFallbackReason }),
}));
