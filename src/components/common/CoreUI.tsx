import React from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  ChevronLeft,
  Globe,
  Lock,
  Moon,
  Search,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { useAppStore } from '@/src/store/useAppStore';
import { FEATURE_FLAGS } from '@/src/lib/flags';
import { useResolvedMediaUrl } from '@/src/hooks/useResolvedMediaUrl';
import { useTranslation } from 'react-i18next';
import type { LanguageCode, ThemeMode } from '@/src/types/nova';

export function Logo({ compact = false, inverse = false }: { compact?: boolean; inverse?: boolean }) {
  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--nv-primary-container)] text-[var(--nv-on-primary-container)] shadow-sm">
        <ShieldCheck className="h-5 w-5" aria-hidden="true" />
        <span
          className="absolute -end-1 -top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[var(--nv-accent)] text-[9px] font-bold text-slate-950"
          aria-hidden="true"
        >
          ✦
        </span>
      </div>
      {!compact && (
        <div className="flex flex-col leading-none">
          <span
            className={`text-base font-extrabold tracking-tight ${
              inverse ? 'text-white' : 'text-[var(--nv-on-surface)]'
            }`}
          >
            NOVA
          </span>
          <span
            className={`text-[10px] font-semibold uppercase tracking-widest ${
              inverse ? 'text-blue-200' : 'text-[var(--nv-on-surface-variant)]'
            }`}
          >
            Chat
          </span>
        </div>
      )}
    </div>
  );
}

export function Avatar({
  name,
  color = '#1E40AF',
  size = 'md',
  online,
  isGroup,
  imageUrl,
}: {
  name: string;
  color?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  online?: boolean;
  isGroup?: boolean;
  imageUrl?: string;
}) {
  const { t } = useTranslation();
  const resolvedImageUrl = useResolvedMediaUrl(undefined, imageUrl);
  const dims = {
    sm: 'h-9 w-9 text-xs',
    md: 'h-11 w-11 text-sm',
    lg: 'h-14 w-14 text-base',
    xl: 'h-20 w-20 text-xl',
  }[size];

  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');

  return (
    <div className={`relative inline-flex shrink-0 items-center justify-center rounded-full font-bold text-white ${dims}`} style={{ backgroundColor: color }}>
      {resolvedImageUrl ? (
        <img src={resolvedImageUrl} alt={name} className="h-full w-full rounded-full object-cover" />
      ) : (
        <span>{isGroup ? `${initials || 'GR'}` : initials || 'N'}</span>
      )}
      {online && (
        <span
          className="absolute bottom-0 end-0 h-3 w-3 rounded-full border-2 border-[var(--nv-surface-lowest)] bg-[var(--nv-success)]"
          aria-label={t('app.online')}
        />
      )}
    </div>
  );
}

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  children,
  type = 'button',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'tertiary' | 'destructive' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
}) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nv-primary)] disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98] cursor-pointer';
  const sizing = {
    sm: 'min-h-[44px] px-3.5 text-xs',
    md: 'min-h-[48px] px-4 text-sm',
    lg: 'min-h-[52px] px-6 text-base',
  }[size];
  const variants = {
    primary:
      'bg-[var(--nv-primary-container)] text-[var(--nv-on-primary-container)] hover:opacity-95 shadow-sm',
    secondary:
      'bg-[var(--nv-surface-container)] text-[var(--nv-on-surface)] border border-[var(--nv-outline-variant)] hover:bg-[var(--nv-surface-high)]',
    tertiary:
      'bg-[var(--nv-tertiary-fixed)] text-[var(--nv-on-tertiary-fixed)] hover:opacity-90',
    destructive:
      'bg-[var(--nv-danger)] text-white hover:bg-red-600 shadow-sm',
    ghost:
      'bg-transparent text-[var(--nv-on-surface-variant)] hover:bg-[var(--nv-surface-container)] hover:text-[var(--nv-on-surface)]',
  }[variant];

  return (
    <button type={type} className={`${base} ${sizing} ${variants} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function IconButton({
  label,
  className = '',
  children,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl text-[var(--nv-on-surface-variant)] hover:bg-[var(--nv-surface-container)] hover:text-[var(--nv-on-surface)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--nv-primary)] cursor-pointer ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function TextField({
  label,
  error,
  hint,
  className = '',
  dir,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label?: string;
  error?: string | null;
  hint?: string;
}) {
  return (
    <label className="block w-full text-start">
      {label && (
        <span className="mb-1.5 block text-xs font-semibold text-[var(--nv-on-surface-variant)]">
          {label}
        </span>
      )}
      <input
        dir={dir}
        className={`w-full min-h-[48px] rounded-xl border bg-[var(--nv-surface-lowest)] px-3.5 text-sm text-[var(--nv-on-surface)] placeholder:text-[var(--nv-outline)] focus:outline-none focus:ring-2 focus:ring-[var(--nv-primary)] ${
          error ? 'border-[var(--nv-danger)]' : 'border-[var(--nv-outline-variant)]'
        } ${className}`}
        {...props}
      />
      {error && <span className="mt-1 block text-xs font-medium text-[var(--nv-danger)]">{error}</span>}
      {!error && hint && <span className="mt-1 block text-xs text-[var(--nv-on-surface-variant)]">{hint}</span>}
    </label>
  );
}

export function PhoneInput({
  countryCode,
  onCountryCodeChange,
  phone,
  onPhoneChange,
  error,
  label,
}: {
  countryCode: string;
  onCountryCodeChange: (code: string) => void;
  phone: string;
  onPhoneChange: (val: string) => void;
  error?: string | null;
  label?: string;
}) {
  const { t } = useTranslation();
  const codes = [
    { code: '+92', label: 'PK +92' },
    { code: '+1', label: 'US +1' },
    { code: '+44', label: 'UK +44' },
    { code: '+971', label: 'UAE +971' },
    { code: '+91', label: 'IN +91' },
  ];
  return (
    <div className="w-full text-start">
      {label && (
        <span className="mb-1.5 block text-xs font-semibold text-[var(--nv-on-surface-variant)]">
          {label}
        </span>
      )}
      <div className="flex gap-2" dir="ltr">
        <select
          aria-label={t('app.countryCode')}
          value={countryCode}
          onChange={(e) => onCountryCodeChange(e.target.value)}
          className="min-h-[48px] rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] px-3 text-sm font-semibold text-[var(--nv-on-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--nv-primary)]"
        >
          {codes.map((c) => (
            <option key={c.code} value={c.code}>
              {c.label}
            </option>
          ))}
        </select>
        <input
          type="tel"
          dir="ltr"
          value={phone}
          onChange={(e) => onPhoneChange(e.target.value)}
          placeholder="300 5550199"
          className={`flex-1 min-h-[48px] rounded-xl border bg-[var(--nv-surface-lowest)] px-3.5 text-sm font-mono-code text-[var(--nv-on-surface)] placeholder:text-[var(--nv-outline)] focus:outline-none focus:ring-2 focus:ring-[var(--nv-primary)] ${
            error ? 'border-[var(--nv-danger)]' : 'border-[var(--nv-outline-variant)]'
          }`}
        />
      </div>
      {error && <span className="mt-1 block text-xs font-medium text-[var(--nv-danger)]">{error}</span>}
    </div>
  );
}

export function OtpInput({
  value,
  onChange,
  length = 6,
  error,
}: {
  value: string;
  onChange: (val: string) => void;
  length?: number;
  error?: string | null;
}) {
  const { t } = useTranslation();
  const digits = Array.from({ length }, (_, idx) => value[idx] ?? '');
  const focusBox = (idx: number) => {
    const el = document.getElementById(`otp-box-${idx}`);
    el?.focus();
  };
  const handleInput = (idx: number, raw: string) => {
    const cleanAll = raw.replace(/\D/g, '');
    if (cleanAll.length > 1) {
      const next = cleanAll.slice(0, length);
      onChange(next);
      focusBox(Math.min(next.length - 1, length - 1));
      return;
    }
    const clean = cleanAll.slice(-1);
    const next = digits.map((d, i) => (i === idx ? clean : d)).join('');
    onChange(next);
    if (clean && idx < length - 1) {
      focusBox(idx + 1);
    }
  };
  const handleKeyDown = (idx: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[idx] && idx > 0) {
      focusBox(idx - 1);
    } else if (e.key === 'ArrowLeft' && idx > 0) {
      e.preventDefault();
      focusBox(idx - 1);
    } else if (e.key === 'ArrowRight' && idx < length - 1) {
      e.preventDefault();
      focusBox(idx + 1);
    }
  };
  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '');
    if (!pasted) return;
    e.preventDefault();
    const next = pasted.slice(0, length);
    onChange(next);
    focusBox(Math.min(Math.max(next.length - 1, 0), length - 1));
  };

  return (
    <div className="w-full">
      <div className="flex justify-center gap-2" dir="ltr">
        {digits.map((digit, idx) => (
          <input
            key={idx}
            id={`otp-box-${idx}`}
            type="text"
            inputMode="numeric"
            autoComplete={idx === 0 ? 'one-time-code' : 'off'}
            maxLength={length}
            aria-label={t('app.verificationDigit', { num: idx + 1 })}
            value={digit}
            onChange={(e) => handleInput(idx, e.target.value)}
            onKeyDown={(e) => handleKeyDown(idx, e)}
            onPaste={handlePaste}
            className={`h-13 w-11 rounded-xl border bg-[var(--nv-surface-lowest)] text-center font-mono-code text-lg font-bold text-[var(--nv-on-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--nv-primary)] ${
              error ? 'border-[var(--nv-danger)]' : 'border-[var(--nv-outline-variant)]'
            }`}
          />
        ))}
      </div>
      {error && (
        <p className="mt-2 text-center text-xs font-semibold text-[var(--nv-danger)]">{error}</p>
      )}
    </div>
  );
}

export function SearchField({
  value,
  onChange,
  placeholder,
  className = '',
}: {
  value: string;
  onChange: (val: string) => void;
  placeholder: string;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <div className={`relative flex items-center ${className}`}>
      <Search className="pointer-events-none absolute start-3.5 h-4 w-4 text-[var(--nv-outline)]" aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="min-h-[48px] w-full rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] ps-10 pe-9 text-sm text-[var(--nv-on-surface)] placeholder:text-[var(--nv-outline)] focus:border-[var(--nv-primary)] focus:outline-none"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange('')}
          aria-label={t('app.clearSearch')}
          className="absolute end-1 inline-flex h-10 w-10 items-center justify-center rounded-lg text-[var(--nv-outline)] hover:text-[var(--nv-on-surface)]"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function Tabs<T extends string>({
  items,
  active,
  onChange,
}: {
  items: Array<{ id: T; label: string; count?: number }>;
  active: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="flex gap-1.5 overflow-x-auto no-scrollbar rounded-xl bg-[var(--nv-surface-low)] p-1">
      {items.map((item) => {
        const isSelected = item.id === active;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onChange(item.id)}
            className={`min-h-[44px] flex-1 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition-colors cursor-pointer ${
              isSelected
                ? 'bg-[var(--nv-surface-lowest)] text-[var(--nv-primary)] shadow-xs'
                : 'text-[var(--nv-on-surface-variant)] hover:text-[var(--nv-on-surface)]'
            }`}
          >
            <span>{item.label}</span>
            {typeof item.count === 'number' && item.count > 0 && (
              <span className="ms-1.5 inline-flex items-center justify-center rounded-full bg-[var(--nv-primary-container)] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                {item.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function DemoModeBanner() {
  const { t } = useTranslation();
  if (FEATURE_FLAGS.ENABLE_REAL_E2EE && !FEATURE_FLAGS.DEMO_MODE) return null;

  return (
    <div
      role="status"
      className="border-b border-amber-500/35 bg-amber-500/12 px-4 py-1.5 text-center text-xs font-semibold text-[var(--nv-on-surface)]"
    >
      {t('app.demoModeBanner')}
    </div>
  );
}

export function BackendFallbackBanner() {
  const { t } = useTranslation();
  const backendFallbackActive = useAppStore((s) => s.backendFallbackActive);
  if (!backendFallbackActive) return null;

  return (
    <div
      role="status"
      className="flex flex-wrap items-center justify-center gap-2 border-b border-amber-500/35 bg-amber-500/15 px-4 py-1.5 text-center text-xs font-semibold text-[var(--nv-on-surface)]"
    >
      <span>{t('settings.backendFallbackBanner')}</span>
      <Link
        to="/settings/system-status"
        className="underline font-bold text-[var(--nv-primary)] hover:opacity-80"
      >
        {t('settings.systemStatusTitle')}
      </Link>
    </div>
  );
}

export function EncryptionBanner({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const isReal = FEATURE_FLAGS.ENABLE_REAL_E2EE;
  return (
    <div
      className={`flex items-center gap-2 rounded-xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-low)] px-3 ${
        compact ? 'py-2 text-xs' : 'py-2.5 text-xs'
      } text-[var(--nv-on-surface-variant)]`}
    >
      <Lock className="h-3.5 w-3.5 shrink-0 text-[var(--nv-primary)]" aria-hidden="true" />
      <span className="leading-snug">
        <strong className="font-semibold text-[var(--nv-on-surface)]">
          {isReal ? t('app.e2eeActive') : t('app.demoEncryptionActive')}
        </strong>
        {!compact && ` — ${isReal ? t('app.e2eeEnabledNote') : t('app.e2eePlaceholderNote')}`}
      </span>
    </div>
  );
}

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const language = useAppStore((s) => s.language);
  const setLanguage = useAppStore((s) => s.setLanguage);

  const toggle = (next: LanguageCode) => {
    setLanguage(next);
  };

  if (compact) {
    return (
      <button
        type="button"
        onClick={() => toggle(language === 'en' ? 'ur' : 'en')}
        aria-label={t('app.switchLanguage')}
        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-low)] px-3 text-xs font-semibold text-[var(--nv-on-surface)] hover:bg-[var(--nv-surface-high)] cursor-pointer"
      >
        <Globe className="h-4 w-4 text-[var(--nv-primary)]" />
        <span>{language === 'en' ? t('settings.urdu') : 'English'}</span>
      </button>
    );
  }

  return (
    <div className="flex gap-2">
      {(['en', 'ur'] as const).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => toggle(code)}
          className={`flex min-h-[48px] flex-1 items-center justify-between rounded-xl border px-3.5 text-sm font-semibold transition-colors cursor-pointer ${
            language === code
              ? 'border-[var(--nv-primary)] bg-[var(--nv-surface-container)] text-[var(--nv-primary)]'
              : 'border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] text-[var(--nv-on-surface)]'
          }`}
        >
          <span>{code === 'en' ? t('settings.english') : t('settings.urdu')}</span>
          {language === code && <Check className="h-4 w-4" />}
        </button>
      ))}
    </div>
  );
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const theme = useAppStore((s) => s.theme);
  const setTheme = useAppStore((s) => s.setTheme);

  if (compact) {
    const isDark = theme === 'dark';
    return (
      <IconButton
        label={isDark ? t('app.switchThemeLight') : t('app.switchThemeDark')}
        onClick={() => setTheme(isDark ? 'light' : 'dark')}
      >
        {isDark ? <Sun className="h-5 w-5 text-[var(--nv-tertiary)]" /> : <Moon className="h-5 w-5" />}
      </IconButton>
    );
  }

  const options: Array<{ id: ThemeMode; label: string }> = [
    { id: 'light', label: t('app.themeLightShort') },
    { id: 'dark', label: t('app.themeDarkShort') },
    { id: 'system', label: t('app.themeSystemShort') },
  ];

  return (
    <div className="grid grid-cols-3 gap-2">
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          onClick={() => setTheme(opt.id)}
          className={`min-h-[48px] rounded-xl border px-3 text-xs font-semibold transition-colors cursor-pointer ${
            theme === opt.id
              ? 'border-[var(--nv-primary)] bg-[var(--nv-surface-container)] text-[var(--nv-primary)]'
              : 'border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] text-[var(--nv-on-surface)]'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function PageTopBar({
  title,
  subtitle,
  onBack,
  rightSlot,
}: {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
}) {
  const { t } = useTranslation();
  return (
    <header className="sticky top-0 z-30 flex min-h-[60px] items-center justify-between gap-2 border-b border-[var(--nv-outline-variant)]/50 bg-[var(--nv-surface-lowest)]/90 px-3 backdrop-blur-md">
      <div className="flex min-w-0 items-center gap-2">
        {onBack && (
          <IconButton label={t('nav.back')} onClick={onBack}>
            <ChevronLeft className="h-5 w-5 rtl:rotate-180" />
          </IconButton>
        )}
        <div className="min-w-0">
          <h1 className="truncate text-base font-bold text-[var(--nv-on-surface)]">{title}</h1>
          {subtitle && (
            <p className="truncate text-xs text-[var(--nv-on-surface-variant)]">{subtitle}</p>
          )}
        </div>
      </div>
      {rightSlot && <div className="flex shrink-0 items-center gap-1">{rightSlot}</div>}
    </header>
  );
}
