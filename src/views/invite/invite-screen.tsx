'use client';

import { CarFront, CircleAlert, Users } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';

import { autoUrl, type InvitePreviewDto } from '@/entities/auto';
import { AuthForm } from '@/features/auth';
import { RequestError, sendJson } from '@/shared/lib/json-request';
import { startNavigationLoading } from '@/shared/lib/loading';
import { ScreenHeader } from '@/shared/ui/screen-header';

import styles from './invite.module.css';

const acceptResponseSchema = z.object({
  autoId: z.string(),
  ownershipId: z.string(),
  alreadyMember: z.boolean(),
});

const INVITE_COOKIE = 'auto_invite_token';

function saveInviteCookie(token: string) {
  document.cookie = `${INVITE_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=259200; SameSite=Lax`;
}

function clearInviteCookie() {
  document.cookie = `${INVITE_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
}

const invalidStatusCopy: Record<Exclude<InvitePreviewDto['status'], 'valid'>, { title: string; text: string }> = {
  not_found: {
    title: 'Приглашение не найдено',
    text: 'Проверьте ссылку или попросите владельца автомобиля создать новую.',
  },
  expired: {
    title: 'Срок действия ссылки истёк',
    text: 'Одноразовые приглашения действуют 72 часа. Попросите владельца создать новую ссылку.',
  },
  used: {
    title: 'Ссылка уже использована',
    text: 'Если вы уже принимали это приглашение, автомобиль находится в вашем гараже.',
  },
  revoked: {
    title: 'Приглашение больше не действует',
    text: 'Владелец удалил ссылку или завершил период владения автомобилем.',
  },
};

type InviteScreenProps = {
  token: string;
  preview: InvitePreviewDto;
  isAuthenticated: boolean;
};

export function InviteScreen({ token, preview, isAuthenticated }: InviteScreenProps) {
  const [authTab, setAuthTab] = useState<'register' | 'login'>('register');
  const [acceptError, setAcceptError] = useState('');
  const [accepting, setAccepting] = useState(isAuthenticated && preview.status === 'valid');
  const acceptedRef = useRef(false);

  useEffect(() => {
    if (preview.status !== 'valid') {
      clearInviteCookie();
      return;
    }

    if (!isAuthenticated) {
      saveInviteCookie(token);
      return;
    }

    if (acceptedRef.current) return;
    acceptedRef.current = true;

    void (async () => {
      try {
        const result = await sendJson(`/api/invites/${encodeURIComponent(token)}/accept`, 'POST');
        const parsed = acceptResponseSchema.parse(result);
        clearInviteCookie();
        const destination = autoUrl(parsed.autoId, parsed.ownershipId);
        startNavigationLoading(destination, { fullReload: true });
        window.location.replace(destination);
      } catch (err) {
        clearInviteCookie();
        setAccepting(false);
        setAcceptError(err instanceof RequestError ? err.message : 'Не удалось подключить автомобиль. Попробуйте ещё раз.');
      }
    })();
  }, [isAuthenticated, preview.status, token]);

  if (preview.status !== 'valid' || !preview.auto) {
    const info = invalidStatusCopy[preview.status === 'valid' ? 'not_found' : preview.status];
    return (
      <main className={styles.screen}>
        <ScreenHeader title="Приглашение" backHref={isAuthenticated ? '/garage' : '/'} />
        <div className={styles.sheet}>
          <section className={styles.card}>
            <h1>{info.title}</h1>
            <p className={styles.intro}>{info.text}</p>
            <Link className={styles.primaryLink} href={isAuthenticated ? '/garage' : '/'}>
              {isAuthenticated ? 'Перейти в гараж' : 'На главную'}
            </Link>
          </section>
        </div>
      </main>
    );
  }

  const carTitle = `${preview.auto.brand} ${preview.auto.model}${preview.auto.productionYear ? ` · ${preview.auto.productionYear}` : ''}`;

  return (
    <main className={styles.screen}>
      <ScreenHeader title="Совместное ведение" backHref={isAuthenticated ? '/garage' : '/'} />
      <div className={styles.sheet}>
        <section className={styles.hero}>
          <div className={styles.heroTop}>
            <span className={styles.kicker}>
              <Users size={13} aria-hidden="true" />
              Приглашение на авто
            </span>
            <span className={styles.plate}>{preview.auto.licensePlate}</span>
          </div>
          <h1>{carTitle}</h1>
          <p className={styles.heroMeta}>
            Пригласил: <strong>{preview.auto.inviterName}</strong> · права соавтора на ведение записей
          </p>
        </section>

        {isAuthenticated ? (
          <section className={styles.card}>
            {accepting && (
              <div className={styles.status} role="status">
                <CarFront size={19} aria-hidden="true" />
                Подключаем автомобиль к вашему гаражу…
              </div>
            )}
            {acceptError && (
              <>
                <p className={styles.error} role="alert">
                  <CircleAlert size={18} aria-hidden="true" />
                  <span>{acceptError}</span>
                </p>
                <Link className={styles.primaryLink} href="/garage">
                  Перейти в гараж
                </Link>
              </>
            )}
          </section>
        ) : (
          <section className={styles.card}>
            <div className={styles.tabs} role="tablist" aria-label="Вход или регистрация">
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'register'}
                className={styles.tab}
                data-active={authTab === 'register' || undefined}
                onClick={() => setAuthTab('register')}
              >
                Регистрация
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={authTab === 'login'}
                className={styles.tab}
                data-active={authTab === 'login' || undefined}
                onClick={() => setAuthTab('login')}
              >
                Уже есть аккаунт
              </button>
            </div>

            {authTab === 'register' ? (
              <>
                <p className={styles.intro}>
                  Зарегистрируйтесь (пароль от 8 символов) и перейдите по ссылке из письма — вы сразу попадёте в кабинет и увидите автомобиль.
                </p>
                <AuthForm key="register" mode="register" />
              </>
            ) : (
              <>
                <p className={styles.intro}>
                  Войдите в свой аккаунт — автомобиль сразу откроется в вашем гараже рядом с вашими машинами.
                </p>
                <AuthForm key="login" mode="login" nextHref={`/invite/${token}`} />
              </>
            )}
          </section>
        )}
      </div>
    </main>
  );
}
