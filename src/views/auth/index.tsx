import {
  ArrowRight,
  CarFront,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Fuel,
  NotebookText,
  Sparkles,
  Trophy,
} from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { AuthForm } from '@/features/auth';
import { ScreenHeader } from '@/shared/ui/screen-header';

import styles from './auth.module.css';

function AuthScreen({ title, backHref, children }: {
  title: string;
  backHref?: string;
  children: ReactNode;
}) {
  return (
    <main className={styles.screen}>
      <ScreenHeader title={title} backHref={backHref} />
      <div className={styles.sheet}>
        <section className={styles.card}>{children}</section>
      </div>
    </main>
  );
}

function AuthLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={styles.rowLink}>
      {children}
      <ChevronRight size={18} aria-hidden="true" />
    </Link>
  );
}

export function LandingScreen() {
  const highlights = [
    {
      icon: NotebookText,
      tone: 'blue',
      title: 'Единый бортжурнал',
      description: 'ТО, ремонты, заправки, расходы, чеки и запчасти по месяцам',
    },
    {
      icon: Fuel,
      tone: 'green',
      title: 'Расход с первой заправки',
      description: 'Расчётный расход л/100 км, цена километра и графики трат',
    },
    {
      icon: Trophy,
      tone: 'amber',
      title: 'Уровни и достижения',
      description: 'Понятный прогресс автомобиля и личный опыт владельца',
    },
  ] as const;

  return (
    <main className={styles.landing}>
      <div className={styles.landingInner}>
        <header className={styles.landingTop}>
          <div className={styles.brand}>
            <span className={styles.brandMark} aria-hidden="true"><CarFront size={20} /></span>
            <span>Auto-service</span>
          </div>
          <Link href="/login" className={styles.topLogin}>Войти</Link>
        </header>

        <section className={styles.landingHero}>
          <span className={styles.heroPill}>
            <Sparkles size={13} aria-hidden="true" />
            Цифровая биография вашего авто
          </span>
          <h1>Вся история машины в одном карманном гараже</h1>
          <p>
            Фиксируйте обслуживание, заправки, пробег и бюджет, отслеживайте реальную стоимость владения и развивайте историю автомобиля.
          </p>
        </section>

        <ul className={styles.featureList}>
          {highlights.map(({ icon: Icon, tone, title, description }) => (
            <li key={title} className={styles.featureItem}>
              <span className={styles.featureIcon} data-tone={tone} aria-hidden="true">
                <Icon size={18} />
              </span>
              <div>
                <strong>{title}</strong>
                <p>{description}</p>
              </div>
            </li>
          ))}
        </ul>

        <div className={styles.landingActions}>
          <Link href="/register" className={styles.landingPrimary}>
            Создать гараж бесплатно
            <ArrowRight size={18} aria-hidden="true" />
          </Link>
          <Link href="/login" className={styles.landingSecondary}>
            Уже есть аккаунт — войти
          </Link>
        </div>
      </div>
    </main>
  );
}

export function LoginScreen() {
  return (
    <AuthScreen title="Вход" backHref="/">
      <AuthForm mode="login" />
      <div className={styles.links}>
        <AuthLink href="/register">Создать аккаунт</AuthLink>
        <AuthLink href="/forgot-password">Забыли пароль?</AuthLink>
        <AuthLink href="/verify-email">Подтвердить email</AuthLink>
      </div>
    </AuthScreen>
  );
}

export function RegistrationScreen() {
  return (
    <AuthScreen title="Регистрация" backHref="/login">
      <p className={styles.intro}>Пароль должен содержать от 8 до 128 символов.</p>
      <AuthForm mode="register" />
      <div className={styles.links}><AuthLink href="/login">Войти в аккаунт</AuthLink></div>
    </AuthScreen>
  );
}

export function ForgotPasswordScreen() {
  return (
    <AuthScreen title="Восстановление пароля" backHref="/login">
      <AuthForm mode="forgot" />
    </AuthScreen>
  );
}

export function EmailLinkUnavailableScreen({ title }: { title: string }) {
  return (
    <AuthScreen title={title} backHref="/login">
      <p className={styles.error} role="alert">
        <CircleAlert size={18} aria-hidden="true" />Сейчас не удалось проверить ссылку. Откройте эту же ссылку из письма чуть позже.
      </p>
    </AuthScreen>
  );
}

export function VerifyEmailScreen({ verified, invalid }: { verified: boolean; invalid: boolean }) {
  return (
    <AuthScreen title="Подтверждение почты" backHref="/login">
      {verified ? (
        <p className={styles.notice}><CircleCheck size={18} aria-hidden="true" />Почта подтверждена. Войдите в аккаунт.</p>
      ) : (
        <>
          {invalid && (
            <p className={styles.error}>
              <CircleAlert size={18} aria-hidden="true" />Ссылка недействительна или срок её действия истёк.
            </p>
          )}
          <AuthForm mode="resend" />
        </>
      )}
      <div className={styles.links}><AuthLink href="/login">Перейти ко входу</AuthLink></div>
    </AuthScreen>
  );
}

export function ResetPasswordScreen({ token }: { token?: string }) {
  return (
    <AuthScreen title="Новый пароль" backHref="/login">
      {token ? <AuthForm mode="reset" token={token} /> : (
        <>
          <p className={styles.error}>
            <CircleAlert size={18} aria-hidden="true" />Ссылка недействительна или срок её действия истёк.
          </p>
          <div className={styles.links}><AuthLink href="/forgot-password">Запросить новую ссылку</AuthLink></div>
        </>
      )}
      <div className={styles.links}><AuthLink href="/login">Перейти ко входу</AuthLink></div>
    </AuthScreen>
  );
}
