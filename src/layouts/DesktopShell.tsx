import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  CircleDot,
  MessageCircle,
  Phone,
  Settings,
  Shield,
  Sparkles,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  Avatar,
  BackendFallbackBanner,
  DemoModeBanner,
  LanguageSwitcher,
  Logo,
  ThemeToggle,
} from '@/src/components/common/CoreUI';
import { BottomNav } from './MobileShell';
import { useNovaDb } from '@/src/hooks/useNovaDb';

export function DesktopRail() {
  const { t } = useTranslation();
  const db = useNovaDb();
  const navigate = useNavigate();

  const unreadTotal = db.conversations
    .filter((c) => !c.archived)
    .reduce((acc, c) => acc + c.unreadCount, 0);
  const unseenStatuses = db.statuses.some((s) => !s.viewedByMe && !s.muted);

  const navItems = [
    { to: '/chats', label: t('nav.chats'), icon: MessageCircle, badge: unreadTotal },
    { to: '/status', label: t('nav.status'), icon: CircleDot, dot: unseenStatuses },
    { to: '/calls', label: t('nav.calls'), icon: Phone },
    { to: '/ai', label: t('nav.ai'), icon: Sparkles },
    { to: '/settings/security', label: t('settings.security'), icon: Shield },
    { to: '/settings', label: t('nav.settings'), icon: Settings },
  ];

  return (
    <aside
      aria-label={t('app.desktopRail')}
      className="hidden md:flex fixed inset-y-0 start-0 z-40 w-18 flex-col items-center justify-between border-e border-[var(--nv-outline-variant)]/50 bg-[var(--nv-surface-lowest)] py-4"
    >
      <div className="flex flex-col items-center gap-5">
        <button
          type="button"
          onClick={() => navigate('/chats')}
          aria-label={t('app.homeLabel')}
          className="cursor-pointer"
        >
          <Logo compact />
        </button>

        <nav className="flex flex-col items-center gap-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                title={item.label}
                aria-label={item.label}
                className={({ isActive }) =>
                  `relative flex h-12 w-12 items-center justify-center rounded-xl transition-colors ${
                    isActive
                      ? 'bg-[var(--nv-surface-container)] text-[var(--nv-primary)] shadow-xs'
                      : 'text-[var(--nv-on-surface-variant)] hover:bg-[var(--nv-surface-low)] hover:text-[var(--nv-on-surface)]'
                  }`
                }
              >
                <Icon className="h-5 w-5" aria-hidden="true" />
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="absolute end-1 top-1 inline-flex min-w-[16px] items-center justify-center rounded-full bg-[var(--nv-primary-container)] px-1 text-[9px] font-bold text-white tabular-nums">
                    {item.badge}
                  </span>
                )}
                {item.dot && (
                  <span className="absolute end-2 top-2 h-2 w-2 rounded-full bg-[var(--nv-accent)]" />
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="flex flex-col items-center gap-2">
        <ThemeToggle compact />
        <button
          type="button"
          onClick={() => navigate('/settings/profile')}
          aria-label={t('app.openProfile')}
          className="cursor-pointer rounded-full p-1 hover:ring-2 hover:ring-[var(--nv-primary)]"
        >
          <Avatar name={db.me.displayName} color={db.me.avatarColor} imageUrl={db.me.avatarUrl} online size="sm" />
        </button>
      </div>
    </aside>
  );
}

export function AppShell({
  children,
  hideBottomNav = false,
}: {
  children: React.ReactNode;
  hideBottomNav?: boolean;
}) {
  return (
    <div className="min-h-screen bg-[var(--nv-surface)] text-[var(--nv-on-surface)]">
      <DesktopRail />
      <div className={`md:ps-18 ${hideBottomNav ? '' : 'pb-16 md:pb-0'}`}>
        <DemoModeBanner />
        <BackendFallbackBanner />
        <div className="hidden md:flex items-center justify-end gap-2 border-b border-[var(--nv-outline-variant)]/40 bg-[var(--nv-surface-lowest)]/80 px-4 py-1.5">
          <LanguageSwitcher compact />
        </div>
        {children}
      </div>
      {!hideBottomNav && <BottomNav />}
    </div>
  );
}
