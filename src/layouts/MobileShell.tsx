import React from 'react';
import { NavLink } from 'react-router-dom';
import { MessageCircle, CircleDot, Phone, Settings, Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useNovaDb } from '@/src/hooks/useNovaDb';

export function BottomNav() {
  const { t } = useTranslation();
  const db = useNovaDb();
  const unreadTotal = db.conversations
    .filter((c) => !c.archived)
    .reduce((acc, c) => acc + c.unreadCount, 0);
  const unseenStatuses = db.statuses.some((s) => !s.viewedByMe && !s.muted);

  const items = [
    {
      to: '/chats',
      label: t('nav.chats'),
      icon: MessageCircle,
      badge: unreadTotal > 0 ? unreadTotal : undefined,
    },
    {
      to: '/status',
      label: t('nav.status'),
      icon: CircleDot,
      dot: unseenStatuses,
    },
    {
      to: '/calls',
      label: t('nav.calls'),
      icon: Phone,
    },
    {
      to: '/ai',
      label: t('nav.ai'),
      icon: Sparkles,
    },
    {
      to: '/settings',
      label: t('nav.settings'),
      icon: Settings,
    },
  ];

  return (
    <nav
      aria-label="Primary mobile navigation"
      className="fixed bottom-0 inset-x-0 z-40 grid h-16 grid-cols-5 items-center border-t border-[var(--nv-outline-variant)]/50 bg-[var(--nv-surface-lowest)]/95 backdrop-blur-md pb-safe md:hidden"
    >
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              `relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-colors ${
                isActive ? 'text-[var(--nv-primary)]' : 'text-[var(--nv-on-surface-variant)]'
              }`
            }
          >
            <div className="relative">
              <Icon className="h-5 w-5" aria-hidden="true" />
              {item.badge && (
                <span className="absolute -end-2.5 -top-1.5 inline-flex min-w-[16px] items-center justify-center rounded-full bg-[var(--nv-primary-container)] px-1 text-[9px] font-bold text-white tabular-nums">
                  {item.badge}
                </span>
              )}
              {item.dot && (
                <span className="absolute -end-1 -top-0.5 h-2 w-2 rounded-full bg-[var(--nv-accent)]" />
              )}
            </div>
            <span className="truncate">{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
