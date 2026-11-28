import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  CloudDownload,
  Copy,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Video,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  Avatar,
  BackendFallbackBanner,
  Button,
  DemoModeBanner,
  LanguageSwitcher,
  Logo,
  OtpInput,
  PhoneInput,
  TextField,
  ThemeToggle,
} from '@/src/components/common/CoreUI';
import { AvatarCropModal } from '@/src/components/chat/MediaAndVoiceModals';
import { welcomeHeroImg } from '@/src/assets/images';
import { FEATURE_FLAGS } from '@/src/lib/flags';
import { useAppStore } from '@/src/store/useAppStore';
import { novaService } from '@/src/lib/services';
import { useNovaDb } from '@/src/hooks/useNovaDb';

function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[var(--nv-surface)] text-[var(--nv-on-surface)] flex flex-col">
      <DemoModeBanner />
      <BackendFallbackBanner />
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-3">
        <Logo />
        <div className="flex items-center gap-2">
          <LanguageSwitcher compact />
          <ThemeToggle compact />
        </div>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 items-center justify-center px-4 py-6">
        {children}
      </main>
    </div>
  );
}

export function WelcomePage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const completeProfileSetup = useAppStore((s) => s.completeProfileSetup);
  const pushToast = useAppStore((s) => s.pushToast);
  const isE2ee = FEATURE_FLAGS.ENABLE_REAL_E2EE;

  const skipToDemo = () => {
    completeProfileSetup();
    pushToast(t('welcome.enteredDemoToast'), 'success');
    navigate('/chats');
  };

  return (
    <AuthShell>
      <div className="grid w-full items-center gap-8 lg:grid-cols-12">
        {/* Left / Visual Vault Hero */}
        <div className="lg:col-span-6 space-y-5">
          <div className="inline-flex items-center gap-2 rounded-xl bg-[var(--nv-surface-container)] px-3 py-1.5 text-xs font-bold text-[var(--nv-primary)]">
            <span className="h-2 w-2 rounded-full bg-[var(--nv-success)]" />
            <bdi dir="ltr">{isE2ee ? t('welcome.badge') : t('welcome.demoBadge')}</bdi>
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight text-[var(--nv-on-surface)] sm:text-4xl">
            {t('welcome.title')}
          </h1>
          <p className="text-base text-[var(--nv-on-surface-variant)] leading-relaxed">
            {isE2ee ? t('welcome.subtitle') : t('welcome.demoSubtitle')}
          </p>

          {/* Hero photo card matching welcome_to_nova */}
          <div className="relative overflow-hidden rounded-3xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-lowest)] shadow-md">
            <img
              src={welcomeHeroImg}
              alt={t('welcome.heroAlt')}
              className="h-56 w-full object-cover sm:h-64"
            />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent p-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--nv-success)]" />
                <span>{isE2ee ? t('welcome.heroCaption') : t('welcome.demoHeroCaption')}</span>
              </div>
            </div>
          </div>

          <p className="flex items-center gap-2 text-xs font-medium text-[var(--nv-on-surface-variant)]">
            <ShieldCheck className="h-4 w-4 text-[var(--nv-success)] shrink-0" />
            <span>{isE2ee ? t('welcome.auditLine') : t('welcome.demoAuditLine')}</span>
          </p>
        </div>

        {/* Right / Feature cards & CTAs */}
        <div className="lg:col-span-6 rounded-3xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-6 shadow-lg space-y-4">
          <div className="space-y-3">
            <div className="flex items-start gap-3.5 rounded-2xl bg-[var(--nv-surface-low)] p-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--nv-surface-container)] text-[var(--nv-primary)]">
                <Lock className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[var(--nv-on-surface)]">
                    {isE2ee ? t('welcome.f1Title') : t('welcome.demoF1Title')}
                  </h2>
                  <span className="rounded-md bg-[var(--nv-tertiary-fixed)] px-2 py-0.5 text-[10px] font-bold text-[var(--nv-on-tertiary-fixed)]">
                    {isE2ee ? t('welcome.f1Badge') : t('welcome.demoF1Badge')}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--nv-on-surface-variant)]">
                  {isE2ee ? t('welcome.f1Desc') : t('welcome.demoF1Desc')}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 rounded-2xl bg-[var(--nv-surface-low)] p-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--nv-surface-container)] text-[var(--nv-primary)]">
                <Video className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[var(--nv-on-surface)]">{t('welcome.f2Title')}</h2>
                  <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                    {t('welcome.f2Badge')}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--nv-on-surface-variant)]">{t('welcome.f2Desc')}</p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 rounded-2xl bg-[var(--nv-surface-low)] p-3.5">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--nv-surface-container)] text-[var(--nv-tertiary)]">
                <Sparkles className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[var(--nv-on-surface)]">{t('welcome.f3Title')}</h2>
                  <span className="rounded-md bg-[var(--nv-surface-container)] px-2 py-0.5 text-[10px] font-bold text-[var(--nv-primary)]">
                    {t('welcome.f3Badge')}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-[var(--nv-on-surface-variant)]">{t('welcome.f3Desc')}</p>
              </div>
            </div>
          </div>

          <div className="pt-2 space-y-2.5">
            <Button
              size="lg"
              className="w-full"
              onClick={() => navigate('/auth/phone')}
            >
              <span>{t('welcome.continuePhone')}</span>
              <ArrowRight className="h-5 w-5 rtl:rotate-180" />
            </Button>

            <Button
              size="md"
              variant="secondary"
              className="w-full"
              onClick={() => navigate('/auth/email')}
            >
              <Mail className="h-4 w-4" />
              <span>{t('welcome.continueEmail')}</span>
            </Button>

            <div className={`grid grid-cols-1 gap-2 ${FEATURE_FLAGS.SHOW_DEMO_SHORTCUTS ? 'sm:grid-cols-2' : ''}`}>
              {FEATURE_FLAGS.SHOW_DEMO_SHORTCUTS && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="w-full border border-[var(--nv-outline-variant)]/60"
                  onClick={skipToDemo}
                >
                  <Sparkles className="h-4 w-4 text-[var(--nv-tertiary)]" />
                  <span>{t('app.skipToDemo')}</span>
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                className="w-full border border-[var(--nv-outline-variant)]/60"
                onClick={() => navigate('/settings/two-step')}
              >
                <CloudDownload className="h-4 w-4" />
                <span>{t('welcome.restoreBackup')}</span>
              </Button>
            </div>
          </div>

          <p className="text-center text-[11px] text-[var(--nv-on-surface-variant)]">
            {t('welcome.termsNotice')}
          </p>
        </div>
      </div>
    </AuthShell>
  );
}

export function PhoneRegistrationPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setPendingPhone = useAppStore((s) => s.setPendingPhone);
  const backendFallbackActive = useAppStore((s) => s.backendFallbackActive);
  const setBackendFallback = useAppStore((s) => s.setBackendFallback);
  const pushToast = useAppStore((s) => s.pushToast);
  const [countryCode, setCountryCode] = useState('+92');
  const [phone, setPhone] = useState(FEATURE_FLAGS.SHOW_DEMO_SHORTCUTS ? '300 5550199' : '');
  const [error, setError] = useState<string | null>(null);
  const [providerNotConfigured, setProviderNotConfigured] = useState(false);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 7) {
      setError(t('auth.phoneInvalid'));
      setProviderNotConfigured(false);
      return;
    }
    setError(null);
    setProviderNotConfigured(false);
    setLoading(true);
    const full = `${countryCode} ${phone.trim()}`;
    const res = await novaService.sendPhoneOtp(full);
    setLoading(false);
    if (!res.ok) {
      setError(res.error || t('auth.phoneSendError'));
      setProviderNotConfigured(Boolean(res.providerUnconfigured) || !backendFallbackActive);
      return;
    }
    setPendingPhone(full);
    navigate('/auth/otp');
  };

  const handleContinueDemoMode = async () => {
    const digits = phone.replace(/\D/g, '');
    const full = `${countryCode} ${(digits.length >= 7 ? phone.trim() : '300 5550199')}`;
    setBackendFallback(true, error || 'Phone SMS provider not configured on server');
    await novaService.sendPhoneOtp(full);
    setPendingPhone(full);
    pushToast(t('welcome.enteredDemoToast'), 'info');
    navigate('/auth/otp');
  };

  return (
    <AuthShell>
      <div className="w-full max-w-md rounded-3xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-6 shadow-lg">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--nv-surface-container)] text-[var(--nv-primary)]">
          <Phone className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-bold text-[var(--nv-on-surface)]">{t('auth.phoneTitle')}</h1>
        <p className="mt-1.5 text-sm text-[var(--nv-on-surface-variant)]">{t('auth.phoneSubtitle')}</p>

        {providerNotConfigured && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-amber-500/40 bg-amber-500/12 p-3.5 text-xs space-y-2.5"
          >
            <p className="font-bold text-[var(--nv-on-surface)]">
              {t('auth.phoneNotConfiguredBanner')}
            </p>
            {error && (
              <p className="font-mono-code text-[11px] text-[var(--nv-danger)] break-words">
                {error}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" onClick={() => navigate('/auth/email')}>
                {t('auth.useEmailInstead')}
              </Button>
              <Button size="sm" onClick={handleContinueDemoMode}>
                {t('auth.continueDemoMode')}
              </Button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <PhoneInput
            label={t('auth.phoneLabel')}
            countryCode={countryCode}
            onCountryCodeChange={setCountryCode}
            phone={phone}
            onPhoneChange={setPhone}
            error={providerNotConfigured ? null : error}
          />
          <Button type="submit" disabled={loading} className="w-full">
            <span>{loading ? t('auth.sending') : t('auth.sendOtp')}</span>
            <ArrowRight className="h-4 w-4 rtl:rotate-180" />
          </Button>
          <Button
            variant="ghost"
            className="w-full"
            onClick={() => navigate('/auth/email')}
          >
            {t('auth.useEmailInstead')}
          </Button>
        </form>
      </div>
    </AuthShell>
  );
}

export function OtpVerificationPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const pendingPhone = useAppStore((s) => s.pendingPhone);
  const backendFallbackActive = useAppStore((s) => s.backendFallbackActive);
  const completeAuth = useAppStore((s) => s.completeAuth);
  const pushToast = useAppStore((s) => s.pushToast);
  const [code, setCode] = useState('');
  const [timer, setTimer] = useState(30);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const showDemoCodeHint =
    FEATURE_FLAGS.FORCE_LOCAL_DEMO_BACKEND ||
    backendFallbackActive ||
    FEATURE_FLAGS.SHOW_DEMO_SHORTCUTS;

  useEffect(() => {
    if (timer <= 0) return;
    const id = window.setInterval(() => setTimer((v) => v - 1), 1000);
    return () => window.clearInterval(id);
  }, [timer]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const res = await novaService.verifyPhoneOtp(pendingPhone, code);
    setLoading(false);
    if (!res.ok) {
      setError(res.error || t('auth.otpFailed'));
      return;
    }
    setError(null);
    completeAuth({ hasProfile: false, newDeviceConfirmed: true });
    navigate('/onboarding/profile');
  };

  return (
    <AuthShell>
      <div className="w-full max-w-md rounded-3xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-6 shadow-lg">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--nv-surface-container)] text-[var(--nv-primary)]">
          <KeyRound className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-bold text-[var(--nv-on-surface)]">{t('auth.otpTitle')}</h1>
        <p className="mt-1.5 text-sm text-[var(--nv-on-surface-variant)]">
          {t('auth.otpSubtitle')} <bdi dir="ltr" className="font-mono-code font-bold">{pendingPhone || '+92 300 5550199'}</bdi>
        </p>
        {showDemoCodeHint && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/12 px-3 py-2 text-xs font-semibold text-[var(--nv-on-surface)]">
            <span>{t('auth.demoUseCodeHint')}</span>
            <button
              type="button"
              onClick={() => {
                setCode('123456');
                setError(null);
              }}
              className="font-mono-code font-bold text-[var(--nv-primary)] hover:underline cursor-pointer"
            >
              123456
            </button>
          </div>
        )}

        <form onSubmit={handleVerify} className="mt-6 space-y-5">
          <OtpInput
            value={code}
            onChange={(val) => {
              setCode(val);
              if (error) setError(null);
            }}
            error={error}
          />
          <Button type="submit" disabled={loading || code.length < 6} className="w-full">
            <span>{loading ? t('auth.verifying') : t('auth.verify')}</span>
          </Button>
          <div className="flex flex-col items-center gap-2 text-center text-xs text-[var(--nv-on-surface-variant)]">
            {timer > 0 ? (
              <span>
                {t('auth.resendIn')} <bdi dir="ltr" className="font-mono-code font-bold">{timer}s</bdi>
              </span>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  setTimer(30);
                  const res = await novaService.sendPhoneOtp(pendingPhone);
                  if (res.ok) pushToast(t('auth.otpResentToast'), 'info');
                  else setError(res.error || t('auth.phoneSendError'));
                }}
                className="font-bold text-[var(--nv-primary)] hover:underline cursor-pointer"
              >
                {t('auth.resendNow')}
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/auth/email')}
              className="font-semibold text-[var(--nv-on-surface-variant)] hover:text-[var(--nv-primary)] hover:underline cursor-pointer"
            >
              {t('auth.useEmailInstead')}
            </button>
          </div>
        </form>
      </div>
    </AuthShell>
  );
}

export function EmailEntryPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const setPendingEmail = useAppStore((s) => s.setPendingEmail);
  const [email, setEmail] = useState(
    FEATURE_FLAGS.SHOW_DEMO_SHORTCUTS ? 'sara.khan@nova-mail.example' : ''
  );
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError(t('auth.emailInvalid'));
      return;
    }
    setError(null);
    setLoading(true);
    const res = await novaService.sendEmailMagicLink(email.trim());
    setLoading(false);
    if (!res.ok) {
      setError(res.error || t('auth.emailInvalid'));
      return;
    }
    setPendingEmail(email.trim());
    navigate('/auth/email/verify');
  };

  return (
    <AuthShell>
      <div className="w-full max-w-md rounded-3xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-6 shadow-lg">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--nv-surface-container)] text-[var(--nv-primary)]">
          <Mail className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-bold text-[var(--nv-on-surface)]">{t('auth.emailTitle')}</h1>
        <p className="mt-1.5 text-sm text-[var(--nv-on-surface-variant)]">{t('auth.emailSubtitle')}</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <TextField
            label={t('auth.emailLabel')}
            type="email"
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={error}
          />
          <Button type="submit" disabled={loading} className="w-full">
            <span>{loading ? t('auth.sending') : t('auth.sendMagicLink')}</span>
            <ArrowRight className="h-4 w-4 rtl:rotate-180" />
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => navigate('/auth/phone')}>
            {t('auth.usePhoneInstead')}
          </Button>
        </form>
      </div>
    </AuthShell>
  );
}

export function EmailMagicLinkVerifyPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const pendingEmail = useAppStore((s) => s.pendingEmail);
  const backendFallbackActive = useAppStore((s) => s.backendFallbackActive);
  const completeAuth = useAppStore((s) => s.completeAuth);
  const pushToast = useAppStore((s) => s.pushToast);

  const [code, setCode] = useState('');
  const [timer, setTimer] = useState(30);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const showDemoCodeHint =
    FEATURE_FLAGS.FORCE_LOCAL_DEMO_BACKEND ||
    backendFallbackActive ||
    FEATURE_FLAGS.SHOW_DEMO_SHORTCUTS;

  useEffect(() => {
    if (timer <= 0) return;
    const id = window.setInterval(() => setTimer((v) => v - 1), 1000);
    return () => window.clearInterval(id);
  }, [timer]);

  const handleVerifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const res = await novaService.verifyEmailOtp(pendingEmail, code);
    setLoading(false);
    if (!res.ok) {
      setError(res.error || t('auth.otpFailed'));
      return;
    }
    setError(null);
    completeAuth({ hasProfile: false, newDeviceConfirmed: true });
    navigate('/onboarding/profile');
  };

  const handleConfirmLink = async () => {
    setLoading(true);
    const res = await novaService.verifyEmailMagicLink(pendingEmail);
    setLoading(false);
    if (!res.ok) {
      setError(res.error || t('auth.otpFailed'));
      pushToast(res.error || t('auth.otpFailed'), 'danger');
      return;
    }
    completeAuth({ hasProfile: false, newDeviceConfirmed: true });
    navigate('/onboarding/profile');
  };

  return (
    <AuthShell>
      <div className="w-full max-w-md rounded-3xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-6 text-center shadow-lg">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-500/15 text-[var(--nv-success)]">
          <CheckCircle2 className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-bold text-[var(--nv-on-surface)]">{t('auth.emailVerifyTitle')}</h1>
        <p className="mt-2 text-sm text-[var(--nv-on-surface-variant)]">
          {t('auth.emailVerifySubtitle')}{' '}
          <bdi dir="ltr" className="font-mono-code font-bold text-[var(--nv-on-surface)]">
            {pendingEmail || 'sara.khan@nova-mail.example'}
          </bdi>
        </p>

        {showDemoCodeHint && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/12 px-3 py-2 text-xs font-semibold text-[var(--nv-on-surface)]">
            <span>{t('auth.demoUseCodeHint')}</span>
            <button
              type="button"
              onClick={() => {
                setCode('123456');
                setError(null);
              }}
              className="font-mono-code font-bold text-[var(--nv-primary)] hover:underline cursor-pointer"
            >
              123456
            </button>
          </div>
        )}

        <form onSubmit={handleVerifyCode} className="mt-5 space-y-4">
          <OtpInput
            value={code}
            onChange={(val) => {
              setCode(val);
              if (error) setError(null);
            }}
            error={error}
          />
          <Button type="submit" disabled={loading || code.length < 6} className="w-full">
            <span>{loading ? t('auth.verifying') : t('auth.verify')}</span>
          </Button>
        </form>

        <div className="mt-4 space-y-2">
          <Button variant="secondary" className="w-full" disabled={loading} onClick={handleConfirmLink}>
            {showDemoCodeHint ? t('auth.confirmMagicLinkDemo') : t('auth.confirmMagicLink')}
          </Button>

          <div className="flex items-center justify-between pt-1 text-xs text-[var(--nv-on-surface-variant)]">
            {timer > 0 ? (
              <span>
                {t('auth.resendIn')} <bdi dir="ltr" className="font-mono-code font-bold">{timer}s</bdi>
              </span>
            ) : (
              <button
                type="button"
                onClick={async () => {
                  setTimer(30);
                  const res = await novaService.sendEmailMagicLink(pendingEmail);
                  if (res.ok) pushToast(t('auth.otpResentToast'), 'info');
                  else setError(res.error || t('auth.emailInvalid'));
                }}
                className="font-bold text-[var(--nv-primary)] hover:underline cursor-pointer"
              >
                {t('auth.resendNow')}
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('/auth/phone')}
              className="font-semibold text-[var(--nv-primary)] hover:underline cursor-pointer"
            >
              {t('auth.usePhoneInstead')}
            </button>
          </div>

          <Button variant="ghost" className="w-full" onClick={() => navigate('/auth/email')}>
            {t('auth.changeEmail')}
          </Button>
        </div>
      </div>
    </AuthShell>
  );
}

function buildFallbackUsername(displayName: string): string {
  const slug = displayName
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 22);
  const base = slug.length >= 3 ? slug : 'nova_user';
  return `${base}_${Math.floor(100 + Math.random() * 899)}`;
}

export function ProfileSetupPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const db = useNovaDb();
  const completeProfileSetup = useAppStore((s) => s.completeProfileSetup);
  const pushToast = useAppStore((s) => s.pushToast);

  const [displayName, setDisplayName] = useState(
    db.me.displayName || (FEATURE_FLAGS.SHOW_DEMO_SHORTCUTS ? 'Sara Khan' : '')
  );
  const [username, setUsername] = useState(
    db.me.username || (FEATURE_FLAGS.SHOW_DEMO_SHORTCUTS ? 'sara_khan' : '')
  );
  const [about, setAbout] = useState(db.me.about || '');
  const [avatarColor, setAvatarColor] = useState(db.me.avatarColor || '#128C7E');
  const [cropFile, setCropFile] = useState<File | null>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const effectiveUsername =
    username.trim() || (displayName.trim() ? buildFallbackUsername(displayName.trim()) : '');
  const check = novaService.checkUsernameAvailability(effectiveUsername);
  const colors = ['#128C7E', '#1E40AF', '#0F766E', '#4338CA', '#B45309'];

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    let finalUsername = effectiveUsername.toLowerCase();
    if (!check.valid || !check.available) {
      finalUsername = buildFallbackUsername(displayName.trim());
    }
    novaService.updateMyProfile({
      displayName: displayName.trim(),
      username: finalUsername,
      about: about.trim() || 'Hey there! I am using NOVA Chat.',
      avatarColor,
    });
    completeProfileSetup();
    navigate('/chats');
  };

  return (
    <AuthShell>
      <div className="grid w-full max-w-4xl gap-6 rounded-3xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-6 shadow-lg md:grid-cols-12">
        {/* Left: Visual Fingerprint & Avatar Presets (matches Stitch profile_setup) */}
        <div className="md:col-span-5 flex flex-col items-center justify-between rounded-2xl bg-[var(--nv-surface-low)] p-5 text-center">
          <div>
            <span className="inline-block rounded-md bg-[var(--nv-surface-container)] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[var(--nv-primary)]">
              {FEATURE_FLAGS.ENABLE_REAL_E2EE ? t('auth.stepCryptoLabel') : t('auth.stepLabel')}
            </span>
            <div className="mt-5 flex justify-center">
              <Avatar name={displayName || 'N'} color={avatarColor} imageUrl={db.me.avatarUrl} size="xl" />
            </div>
            <p className="mt-3 text-sm font-bold text-[var(--nv-on-surface)]">{displayName || 'NOVA User'}</p>
            <bdi dir="ltr" className="text-xs font-mono-code text-[var(--nv-on-surface-variant)]">
              @{effectiveUsername || 'nova_user'}
            </bdi>

            <input
              ref={photoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (file) setCropFile(file);
              }}
            />
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              <Button size="sm" variant="secondary" onClick={() => photoInputRef.current?.click()}>
                <Camera className="h-4 w-4" />
                <span>{t('settings.changePhoto')}</span>
              </Button>
              {db.me.avatarUrl && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    novaService.removeMyAvatar();
                    pushToast(t('chats.photoRemovedToast'), 'info');
                  }}
                >
                  {t('chats.removePhoto')}
                </Button>
              )}
            </div>

            <div className="mt-4 flex justify-center gap-2">
              {colors.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-label={c}
                  onClick={() => setAvatarColor(c)}
                  className={`h-8 w-8 rounded-full border-2 cursor-pointer ${
                    avatarColor === c ? 'border-[var(--nv-on-surface)] scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>

          <div className="mt-6 w-full rounded-xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-lowest)] p-3 text-start">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--nv-on-surface-variant)]">
                {t('auth.publicFingerprint')}
              </span>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(db.me.publicKeyFingerprint);
                  pushToast(t('auth.fingerprintCopied'), 'success');
                }}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--nv-primary)] cursor-pointer"
              >
                <Copy className="h-3 w-3" /> {t('app.copy')}
              </button>
            </div>
            <bdi dir="ltr" className="mt-1 block font-mono-code text-xs font-semibold text-[var(--nv-on-surface)]">
              {db.me.publicKeyFingerprint}
            </bdi>
          </div>
        </div>

        {/* Right: Identity Form */}
        <form onSubmit={handleSave} className="md:col-span-7 space-y-4">
          <h1 className="text-2xl font-bold text-[var(--nv-on-surface)]">{t('auth.profileTitle')}</h1>
          <p className="text-sm text-[var(--nv-on-surface-variant)]">{t('auth.profileSubtitle')}</p>

          <TextField
            label={t('auth.displayName')}
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Sara Khan"
            required
          />

          <TextField
            label={t('auth.username')}
            dir="ltr"
            value={username}
            onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_]/g, '').toLowerCase())}
            placeholder="sara_khan"
            error={
              username.trim().length > 0 && !check.valid
                ? t('auth.usernameHint')
                : username.trim().length > 0 && !check.available
                ? t('auth.usernameTaken')
                : null
            }
            hint={check.valid && check.available ? t('auth.usernameAvailable') : undefined}
          />

          <label className="block text-start">
            <span className="mb-1.5 block text-xs font-semibold text-[var(--nv-on-surface-variant)]">
              {t('auth.aboutLabel')}
            </span>
            <textarea
              rows={3}
              maxLength={140}
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              className="w-full rounded-xl border border-[var(--nv-outline-variant)] bg-[var(--nv-surface-lowest)] p-3 text-sm text-[var(--nv-on-surface)] focus:outline-none focus:ring-2 focus:ring-[var(--nv-primary)]"
            />
          </label>

          <Button type="submit" disabled={!displayName.trim()} className="w-full">
            <span>{t('auth.completeSetup')}</span>
            <ArrowRight className="h-4 w-4 rtl:rotate-180" />
          </Button>
        </form>
      </div>
      <AvatarCropModal
        file={cropFile}
        onCancel={() => setCropFile(null)}
        onSave={async (croppedFile) => {
          const res = await novaService.uploadEncryptedAvatar(croppedFile, 'me');
          setCropFile(null);
          if (res.ok) {
            pushToast(t('settings.photoUpdatedToast'), 'success');
          } else {
            pushToast(t('chats.fileTooLargeAvatar'), 'danger');
          }
        }}
      />
    </AuthShell>
  );
}

export function PermissionsOnboardingPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const completeProfileSetup = useAppStore((s) => s.completeProfileSetup);
  const pushToast = useAppStore((s) => s.pushToast);

  const handleAllow = () => {
    novaService.enableContactSync();
    completeProfileSetup();
    pushToast(t('auth.contactSyncEnabledToast'), 'success');
    navigate('/chats');
  };

  const handleNotNow = () => {
    completeProfileSetup();
    navigate('/chats');
  };

  return (
    <AuthShell>
      <div className="w-full max-w-lg rounded-3xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-6 shadow-lg space-y-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--nv-surface-container)] text-[var(--nv-primary)]">
            <UserCheck className="h-6 w-6" />
          </div>
          <span className="rounded-md bg-[var(--nv-tertiary-fixed)] px-2.5 py-1 text-xs font-bold uppercase text-[var(--nv-on-tertiary-fixed)]">
            {t('auth.optionalBadge')}
          </span>
        </div>

        <div>
          <h1 className="text-2xl font-bold text-[var(--nv-on-surface)]">{t('auth.permTitle')}</h1>
          <p className="mt-1.5 text-sm text-[var(--nv-on-surface-variant)]">{t('auth.permSubtitle')}</p>
        </div>

        <div className="rounded-2xl border border-[var(--nv-outline-variant)]/60 bg-[var(--nv-surface-low)] p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-[var(--nv-on-surface)]">{t('auth.contactSyncTitle')}</h2>
            <span className="text-[11px] font-bold uppercase text-[var(--nv-primary)]">
              {t('auth.optionalBadge')}
            </span>
          </div>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--nv-on-surface-variant)]">
            {t('auth.contactSyncDesc')}
          </p>
          <p className="mt-2 text-[11px] font-semibold text-[var(--nv-success)]">
            ✓ {t('auth.revokeNote')}
          </p>
        </div>

        <div className="space-y-2.5">
          <Button className="w-full" onClick={handleAllow}>
            {t('auth.allowContacts')}
          </Button>
          <Button variant="secondary" className="w-full" onClick={handleNotNow}>
            {t('auth.notNow')}
          </Button>
        </div>
      </div>
    </AuthShell>
  );
}

export function NewDeviceConfirmationPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const confirmNewDevice = useAppStore((s) => s.confirmNewDevice);
  const signOut = useAppStore((s) => s.signOut);

  return (
    <AuthShell>
      <div className="w-full max-w-md rounded-3xl border border-[var(--nv-outline-variant)]/70 bg-[var(--nv-surface-lowest)] p-6 shadow-lg space-y-5">
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-500/15 text-amber-500">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-[var(--nv-on-surface)]">{t('auth.newDeviceTitle')}</h1>
          <p className="mt-1.5 text-sm text-[var(--nv-on-surface-variant)]">{t('auth.newDeviceDesc')}</p>
        </div>

        <div className="rounded-2xl bg-[var(--nv-surface-low)] p-4 space-y-2 text-xs">
          <div className="flex justify-between gap-2">
            <span className="text-[var(--nv-on-surface-variant)]">{t('auth.sessionPlatform')}</span>
            <span className="font-bold">{t('auth.webBrowserEnclave')}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[var(--nv-on-surface-variant)]">{t('auth.deviceFingerprint')}</span>
            <bdi dir="ltr" className="font-mono-code font-bold">89f4:ac10:55b9:0091</bdi>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[var(--nv-on-surface-variant)]">{t('auth.priorHistory')}</span>
            <span className="font-semibold text-amber-600 dark:text-amber-300">
              {t('auth.requiresBackupSync')}
            </span>
          </div>
        </div>

        <div className="space-y-2.5">
          <Button
            className="w-full"
            onClick={() => {
              confirmNewDevice();
              navigate('/chats');
            }}
          >
            {t('auth.approveDevice')}
          </Button>
          <Button
            variant="secondary"
            className="w-full"
            onClick={() => {
              void novaService.signOutFromBackend();
              signOut();
              navigate('/welcome');
            }}
          >
            {t('auth.denyDevice')}
          </Button>
        </div>
      </div>
    </AuthShell>
  );
}
