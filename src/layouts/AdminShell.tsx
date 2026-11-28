import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bot,
  FileCheck2,
  Flag,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '@/src/store/useAppStore';
import { RoleBadge } from '@/src/components/admin/AdminComponents';
import { DemoModeBanner, LanguageSwitcher, ThemeToggle } from '@/src/components/common/CoreUI';

export function AdminShell({
  title,
  breadcrumb,
  children,
}: {
  title: string;
  breadcrumb?: string;
  children: React.ReactNode;
}) {
  const { t } = useTranslation();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const adminUser = useAppStore((s) => s.adminUser);
  const setAdminSession = useAppStore((s) => s.setAdminSession);
  const navigate = useNavigate();

  const links = [
    { to: '/admin', label: t('admin.overview'), icon: LayoutDashboard, end: true },
    { to: '/admin/users', label: t('admin.users'), icon: Users },
    { to: '/admin/reports', label: t('admin.reports'), icon: Flag },
    { to: '/admin/groups', label: t('admin.groups'), icon: UsersRound },
    { to: '/admin/fake-accounts', label: t('admin.fakeAccounts'), icon: ShieldAlert },
    { to: '/admin/ai', label: t('admin.aiUsage'), icon: Bot },
    { to: '/admin/analytics', label: t('admin.analytics'), icon: Activity },
    { to: '/admin/audit', label: t('admin.auditLog'), icon: FileCheck2 },
    { to: '/admin/settings', label: t('admin.settings'), icon: Settings },
  ];

  const handleSignOut = () => {
    setAdminSession(null, false);
    navigate('/admin/sign-in');
  };

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between bg-[#060E20] text-slate-100 p-4">
      <div>
        <div className="mb-6 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-white">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <p className="text-sm font-extrabold tracking-wide text-white uppercase">
                {t('admin.wordmark')}
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-widest text-blue-300">
                {t('admin.secopsSubtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label={t('admin.closeMenu')}
            onClick={() => setDrawerOpen(false)}
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl text-slate-400 hover:bg-white/10 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1" aria-label={t('admin.sidebarAria')}>
          {links.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setDrawerOpen(false)}
                className={({ isActive }) =>
                  `flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-xs font-semibold transition-colors ${
                    isActive
                      ? 'bg-blue-600/25 text-blue-200 ring-1 ring-blue-400/30'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-white/10 pt-4">
        {adminUser && (
          <div className="rounded-xl bg-white/5 p-3">
            <p className="truncate text-xs font-bold text-white">{adminUser.name}</p>
            <p className="truncate text-[11px] text-slate-400">
              <bdi dir="ltr">{adminUser.email}</bdi>
            </p>
            <div className="mt-2">
              <RoleBadge role={adminUser.role} />
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={handleSignOut}
          className="flex min-h-[44px] w-full items-center gap-2 rounded-xl bg-red-500/15 px-3 text-xs font-semibold text-red-200 hover:bg-red-500/25 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          <span>{t('admin.signOut')}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--nv-surface)] text-[var(--nv-on-surface)] lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:block border-e border-slate-800">
        <div className="sticky top-0 h-screen">{SidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-72 max-w-[85vw] h-full shadow-2xl">{SidebarContent}</div>
          <div
            className="flex-1 bg-black/60"
            onClick={() => setDrawerOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <DemoModeBanner />
        <header className="sticky top-0 z-30 flex min-h-[64px] items-center justify-between gap-3 border-b border-[var(--nv-outline-variant)]/50 bg-[var(--nv-surface-lowest)]/95 px-4 backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              aria-label={t('admin.openMenu')}
              onClick={() => setDrawerOpen(true)}
              className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border border-[var(--nv-outline-variant)] lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              {breadcrumb && (
                <p className="truncate text-[11px] font-semibold uppercase tracking-wider text-[var(--nv-on-surface-variant)]">
                  {breadcrumb}
                </p>
              )}
              <h1 className="truncate text-lg font-bold text-[var(--nv-on-surface)]">{title}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <LanguageSwitcher compact />
            <ThemeToggle compact />
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
