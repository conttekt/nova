import React, { useEffect } from 'react';
import {
  BrowserRouter,
  Link,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
} from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ErrorBoundary } from '@/src/components/common/ErrorBoundary';
import { ToastViewport } from '@/src/components/common/StatesAndModals';
import { FEATURE_FLAGS } from '@/src/lib/flags';
import { novaService } from '@/src/lib/services';
import { isSupabaseConfigured, supabase } from '@/src/lib/supabase';
import { useAppStore } from '@/src/store/useAppStore';
import {
  EmailEntryPage,
  EmailMagicLinkVerifyPage,
  NewDeviceConfirmationPage,
  OtpVerificationPage,
  PermissionsOnboardingPage,
  PhoneRegistrationPage,
  ProfileSetupPage,
  WelcomePage,
} from '@/src/pages/auth/AuthPages';
import { ChatsInboxPage } from '@/src/pages/chats/ChatsInboxPage';
import { ConversationPage } from '@/src/pages/chats/ConversationPage';
import {
  ContactSyncPage,
  GroupInfoPage,
  GroupInvitePage,
  MediaLinksDocsPage,
  MessageSearchPage,
  NewChatDiscoverPage,
  NewGroupPage,
} from '@/src/pages/chats/ChatExtrasPages';
import {
  CreateStatusPage,
  MutedStatusesPage,
  StatusPrivacyPage,
  StatusStoryViewerPage,
  StatusUpdatesPage,
  StatusViewersPage,
} from '@/src/pages/status/StatusPages';
import {
  CallDetailsPage,
  CallRoomPage,
  CallsHistoryPage,
  GroupCallRoomPage,
} from '@/src/pages/calls/CallsPages';
import {
  AiSettingsPage,
  AiStatesPage,
  NovaAiAssistantPage,
} from '@/src/pages/ai/AiPages';
import {
  DeleteAccountPage,
  GlobalStatePage,
  HelpSupportPage,
  NotificationsAppearancePage,
  PrivacySettingsPage,
  ProfileAccountSettingsPage,
  SettingsHomePage,
} from '@/src/pages/settings/SettingsPages';
import { SystemStatusPage } from '@/src/pages/settings/SystemStatusPage';
import {
  LinkedDevicesPage,
  SecurityCenterPage,
  TwoStepVerificationPage,
} from '@/src/pages/settings/SecuritySettingsPages';
import {
  AdminOverviewPage,
  AdminSignInPage,
  AdminUserDetailPage,
  AdminUsersPage,
} from '@/src/pages/admin/AdminAuthAndOverview';
import {
  AdminAiPage,
  AdminAnalyticsPage,
  AdminAuditPage,
  AdminFakeAccountsPage,
  AdminGroupsPage,
  AdminReportDetailPage,
  AdminReportsPage,
  AdminRolesAndSettingsPage,
} from '@/src/pages/admin/AdminModerationAndConfig';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

function RequireUserAuth() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const hasProfile = useAppStore((s) => s.hasProfile);
  const newDeviceConfirmed = useAppStore((s) => s.newDeviceConfirmed);
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/welcome" state={{ from: location }} replace />;
  }
  if (!hasProfile) {
    return <Navigate to="/onboarding/profile" replace />;
  }
  if (!newDeviceConfirmed) {
    return <Navigate to="/auth/new-device" replace />;
  }
  return <Outlet />;
}

function RequireProfileStage() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  if (!isAuthenticated) {
    return <Navigate to="/welcome" replace />;
  }
  return <Outlet />;
}

function RedirectIfAuthenticated() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const hasProfile = useAppStore((s) => s.hasProfile);
  const newDeviceConfirmed = useAppStore((s) => s.newDeviceConfirmed);

  if (isAuthenticated && hasProfile && newDeviceConfirmed) {
    return <Navigate to="/chats" replace />;
  }
  return <Outlet />;
}

function RequireAdminAuth() {
  const adminUser = useAppStore((s) => s.adminUser);
  const adminMfaVerified = useAppStore((s) => s.adminMfaVerified);

  if (!adminUser || !adminMfaVerified) {
    return <Navigate to="/admin/sign-in" replace />;
  }
  return <Outlet />;
}

function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[var(--nv-surface)] p-6 text-center text-[var(--nv-on-surface)]">
      <h1 className="text-3xl font-extrabold">{t('states.notFoundTitle')}</h1>
      <p className="mt-2 text-sm text-[var(--nv-on-surface-variant)]">
        {t('states.notFoundDesc')}
      </p>
      <Link
        to="/chats"
        className="mt-5 inline-flex min-h-[48px] items-center rounded-xl bg-[var(--nv-primary-container)] px-5 text-sm font-semibold text-white"
      >
        {t('states.returnToChats')}
      </Link>
    </div>
  );
}

export default function App() {
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);

  useEffect(() => {
    document.title = FEATURE_FLAGS.ENABLE_REAL_E2EE
      ? 'NOVA Chat — End-to-End Encrypted Messaging'
      : 'NOVA Chat — Private Messaging Preview';
  }, []);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const probe = await novaService.probeBackendReadiness();
      if (!cancelled && probe.ready && isAuthenticated && isSupabaseConfigured) {
        await novaService.hydrateFromSupabase();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_IN' && session?.user) {
        const state = useAppStore.getState();
        if (!state.isAuthenticated) {
          state.completeAuth({
            userId: session.user.id,
            hasProfile: state.hasProfile,
            newDeviceConfirmed: true,
          });
        }
        void novaService.hydrateFromSupabase(true);
      } else if (event === 'SIGNED_OUT') {
        const state = useAppStore.getState();
        if (state.isAuthenticated && !state.backendFallbackActive) {
          state.signOut();
        }
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ErrorBoundary>
          <Routes>
          {/* Public Auth & Onboarding Routes */}
          <Route element={<RedirectIfAuthenticated />}>
            <Route path="/welcome" element={<WelcomePage />} />
            <Route path="/auth/phone" element={<PhoneRegistrationPage />} />
            <Route path="/auth/otp" element={<OtpVerificationPage />} />
            <Route path="/auth/email" element={<EmailEntryPage />} />
            <Route path="/auth/email/verify" element={<EmailMagicLinkVerifyPage />} />
          </Route>
          <Route path="/system-status" element={<SystemStatusPage />} />
          <Route path="/settings/system-status" element={<SystemStatusPage />} />

          <Route element={<RequireProfileStage />}>
            <Route path="/onboarding/profile" element={<ProfileSetupPage />} />
            <Route path="/onboarding/permissions" element={<PermissionsOnboardingPage />} />
            <Route path="/auth/new-device" element={<NewDeviceConfirmationPage />} />
          </Route>

          {/* Authenticated User App Routes */}
          <Route element={<RequireUserAuth />}>
            <Route path="/" element={<ChatsInboxPage />} />
            <Route path="/chats" element={<ChatsInboxPage />} />
            <Route path="/chats/new" element={<NewChatDiscoverPage />} />
            <Route path="/chats/new/contacts" element={<ContactSyncPage />} />
            <Route path="/chats/:id" element={<ConversationPage />} />
            <Route path="/chats/:id/search" element={<MessageSearchPage />} />
            <Route path="/chats/:id/media" element={<MediaLinksDocsPage />} />

            <Route path="/groups/new" element={<NewGroupPage />} />
            <Route path="/groups/:id" element={<ConversationPage />} />
            <Route path="/groups/:id/info" element={<GroupInfoPage />} />
            <Route path="/groups/:id/invite" element={<GroupInvitePage />} />

            <Route path="/status" element={<StatusUpdatesPage />} />
            <Route path="/status/create" element={<CreateStatusPage />} />
            <Route path="/status/view/:userId" element={<StatusStoryViewerPage />} />
            <Route path="/status/privacy" element={<StatusPrivacyPage />} />
            <Route path="/status/muted" element={<MutedStatusesPage />} />
            <Route path="/status/viewers/:id" element={<StatusViewersPage />} />

            <Route path="/calls" element={<CallsHistoryPage />} />
            <Route path="/calls/:id" element={<CallDetailsPage />} />
            <Route path="/call/out/voice" element={<CallRoomPage mode="out" kind="voice" />} />
            <Route path="/call/in/voice" element={<CallRoomPage mode="in" kind="voice" />} />
            <Route path="/call/active/voice" element={<CallRoomPage mode="active" kind="voice" />} />
            <Route path="/call/out/video" element={<CallRoomPage mode="out" kind="video" />} />
            <Route path="/call/in/video" element={<CallRoomPage mode="in" kind="video" />} />
            <Route path="/call/active/video" element={<CallRoomPage mode="active" kind="video" />} />
            <Route path="/call/group/voice/:id" element={<GroupCallRoomPage kind="voice" />} />
            <Route path="/call/group/video/:id" element={<GroupCallRoomPage kind="video" />} />

            <Route path="/ai" element={<NovaAiAssistantPage />} />
            <Route path="/ai/states" element={<AiStatesPage />} />
            <Route path="/settings/ai" element={<AiSettingsPage />} />

            <Route path="/settings" element={<SettingsHomePage />} />
            <Route path="/settings/profile" element={<ProfileAccountSettingsPage />} />
            <Route path="/settings/privacy" element={<PrivacySettingsPage />} />
            <Route path="/settings/security" element={<SecurityCenterPage />} />
            <Route path="/settings/devices" element={<LinkedDevicesPage />} />
            <Route path="/settings/two-step" element={<TwoStepVerificationPage />} />
            <Route path="/settings/notifications" element={<NotificationsAppearancePage />} />
            <Route path="/settings/help" element={<HelpSupportPage />} />
            <Route path="/settings/delete-account" element={<DeleteAccountPage />} />

            <Route path="/states/offline" element={<GlobalStatePage kind="offline" />} />
            <Route path="/states/permission-denied" element={<GlobalStatePage kind="permission-denied" />} />
            <Route path="/states/error" element={<GlobalStatePage kind="error" />} />
          </Route>

          {/* Separate Admin Console (/admin/*) */}
          <Route path="/admin/sign-in" element={<AdminSignInPage />} />
          <Route element={<RequireAdminAuth />}>
            <Route path="/admin" element={<AdminOverviewPage />} />
            <Route path="/admin/users" element={<AdminUsersPage />} />
            <Route path="/admin/users/:id" element={<AdminUserDetailPage />} />
            <Route path="/admin/reports" element={<AdminReportsPage />} />
            <Route path="/admin/reports/:id" element={<AdminReportDetailPage />} />
            <Route path="/admin/groups" element={<AdminGroupsPage />} />
            <Route path="/admin/fake-accounts" element={<AdminFakeAccountsPage />} />
            <Route path="/admin/ai" element={<AdminAiPage />} />
            <Route path="/admin/analytics" element={<AdminAnalyticsPage />} />
            <Route path="/admin/audit" element={<AdminAuditPage />} />
            <Route path="/admin/settings" element={<AdminRolesAndSettingsPage />} />
          </Route>

          <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </ErrorBoundary>
        <ToastViewport />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
