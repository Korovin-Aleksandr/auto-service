import { ArrowRight, ChevronRight, CircleAlert, CircleCheck } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { ScreenHeader } from '@/shared/ui/screen-header';

import { AuthForm } from './form';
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
  return (
    <AuthScreen title="Цифровой гараж">
      <p className={styles.intro}>Храните историю автомобиля, записи об обслуживании и расходы в одном месте.</p>
      <Link href="/login" className={styles.action}>Войти <ArrowRight size={18} aria-hidden="true" /></Link>
      <div className={styles.links}>
        <AuthLink href="/register">Зарегистрироваться</AuthLink>
      </div>
    </AuthScreen>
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

export { AccountScreen, ProtectedShell } from './protected';
export { SignOut } from './session-controls';
