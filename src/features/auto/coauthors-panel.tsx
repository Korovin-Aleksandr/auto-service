'use client';

import { Check, Copy, Link2, LogOut, Trash2, UserMinus } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { z } from 'zod';

import type { AutoInviteDto, AutoMemberDto } from '@/entities/auto';
import { formatMoscowTimestamp } from '@/shared/lib/calendar-date';
import { RequestError, sendJson } from '@/shared/lib/json-request';
import { startNavigationLoading, trackRequestLoading } from '@/shared/lib/loading';

import styles from './coauthors-panel.module.css';

const createdInviteSchema = z.object({
  id: z.string(),
  inviteUrl: z.string(),
  expiresAt: z.string(),
  createdAt: z.string(),
});

const coauthorsStateSchema = z.object({
  members: z.array(z.object({
    id: z.string(),
    userId: z.string(),
    name: z.string(),
    email: z.string(),
    joinedAt: z.string(),
  })),
  invites: z.array(z.object({
    id: z.string(),
    expiresAt: z.string(),
    createdAt: z.string(),
  })),
});

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

type CoauthorsPanelProps = {
  autoId: string;
  initialMembers: AutoMemberDto[];
  initialInvites: AutoInviteDto[];
};

export function CoauthorsPanel({ autoId, initialMembers, initialInvites }: CoauthorsPanelProps) {
  const router = useRouter();
  const revokeDialogRef = useRef<HTMLDialogElement>(null);
  const revokeTitleId = useId();
  const [liveState, setLiveState] = useState<{ members: AutoMemberDto[]; invites: AutoInviteDto[] } | null>(null);
  const [freshLink, setFreshLink] = useState<{ id: string; url: string; expiresAt: string } | null>(null);
  const [pendingRevoke, setPendingRevoke] = useState<AutoMemberDto | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const members = liveState?.members ?? initialMembers;
  const invites = liveState?.invites ?? initialInvites;
  const visibleFreshLink = freshLink && invites.some((item) => item.id === freshLink.id) ? freshLink : null;

  useEffect(() => {
    const controller = new AbortController();

    async function refreshLiveState() {
      if (document.visibilityState !== 'visible') return;
      try {
        const response = await fetch(`/api/autos/${autoId}/members`, {
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok) return;
        const parsed = coauthorsStateSchema.safeParse(await response.json().catch(() => null));
        if (!parsed.success || controller.signal.aborted) return;
        setLiveState(parsed.data);
      } catch {
        // Ignore transient background refresh errors.
      }
    }

    void refreshLiveState();
    const options = { signal: controller.signal };
    window.addEventListener('focus', refreshLiveState, options);
    document.addEventListener('visibilitychange', refreshLiveState, options);
    return () => controller.abort();
  }, [autoId]);

  async function createInvite() {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    setCopied(false);
    try {
      const payload = await sendJson(`/api/autos/${autoId}/invites`, 'POST');
      const created = createdInviteSchema.parse(payload);
      setFreshLink({ id: created.id, url: created.inviteUrl, expiresAt: created.expiresAt });
      setLiveState((prev) => ({
        members: prev?.members ?? initialMembers,
        invites: [{ id: created.id, expiresAt: created.expiresAt, createdAt: created.createdAt }, ...(prev?.invites ?? initialInvites)],
      }));
      router.refresh();
    } catch (err) {
      setError(err instanceof RequestError ? err.message : 'Не удалось создать ссылку-приглашение.');
    } finally {
      setBusy(false);
    }
  }

  async function copyInvite() {
    if (!visibleFreshLink) return;
    try {
      await navigator.clipboard.writeText(visibleFreshLink.url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setError('Не удалось скопировать ссылку. Скопируйте её вручную из поля выше.');
    }
  }

  async function revokeInvite(inviteId: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await sendJson(`/api/autos/${autoId}/invites/${inviteId}`, 'DELETE');
      setLiveState((prev) => ({
        members: prev?.members ?? initialMembers,
        invites: (prev?.invites ?? initialInvites).filter((item) => item.id !== inviteId),
      }));
      setNotice('Ссылка-приглашение удалена.');
      router.refresh();
    } catch (err) {
      setError(err instanceof RequestError ? err.message : 'Не удалось удалить ссылку-приглашение.');
    } finally {
      setBusy(false);
    }
  }

  function requestRevokeMember(member: AutoMemberDto) {
    setError('');
    setPendingRevoke(member);
    revokeDialogRef.current?.showModal();
  }

  function closeRevokeDialog() {
    revokeDialogRef.current?.close();
    setPendingRevoke(null);
  }

  async function confirmRevokeMember() {
    if (busy || !pendingRevoke) return;
    const member = pendingRevoke;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await sendJson(`/api/autos/${autoId}/members/${member.id}`, 'DELETE');
      setLiveState((prev) => ({
        members: (prev?.members ?? initialMembers).filter((item) => item.id !== member.id),
        invites: prev?.invites ?? initialInvites,
      }));
      closeRevokeDialog();
      setNotice(`Права пользователя ${member.name} отозваны. Ранее внесённые записи сохранились в истории.`);
      router.refresh();
    } catch (err) {
      setError(err instanceof RequestError ? err.message : 'Не удалось отозвать права.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.panel}>
      <p className={styles.intro}>
        Отправьте одноразовую ссылку-приглашение члену семьи или второму водителю. После регистрации или входа автомобиль сразу появится в его гараже.
        Соавтор видит всю информацию по авто и может редактировать только свои записи; вы можете редактировать любые записи.
      </p>

      <button type="button" className={styles.primary} disabled={busy} onClick={createInvite}>
        <Link2 size={17} aria-hidden="true" />
        Создать инвайт-ссылку
      </button>

      {visibleFreshLink && (
        <div className={styles.inviteBox}>
          <span className={styles.inviteLabel}>
            Ссылка готова (действует до {formatMoscowTimestamp(visibleFreshLink.expiresAt)})
          </span>
          <div className={styles.inviteUrl}>{visibleFreshLink.url}</div>
          <div className={styles.inviteActions}>
            <button type="button" className={styles.secondary} onClick={copyInvite}>
              {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
              {copied ? 'Скопировано' : 'Скопировать ссылку'}
            </button>
          </div>
        </div>
      )}

      {error && <p className={styles.error} role="alert">{error}</p>}
      {notice && <p className={styles.success} role="status">{notice}</p>}

      <span className={styles.sectionLabel}>Соавторы ({members.length})</span>
      {members.length > 0 ? (
        <ul className={styles.list}>
          {members.map((member) => (
            <li key={member.id} className={styles.row}>
              <div className={styles.person}>
                <span className={styles.avatar} aria-hidden="true">{initials(member.name)}</span>
                <div className={styles.meta}>
                  <strong>{member.name}</strong>
                  <small>{member.email} · с {formatMoscowTimestamp(member.joinedAt)}</small>
                </div>
              </div>
              <button
                type="button"
                className={`${styles.danger} ${styles.compactBtn}`}
                disabled={busy}
                onClick={() => requestRevokeMember(member)}
              >
                <UserMinus size={15} aria-hidden="true" />
                Отозвать права
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.intro}>Пока никто не подключён.</p>
      )}

      {invites.length > 0 && (
        <>
          <span className={styles.sectionLabel}>Неиспользованные ссылки ({invites.length})</span>
          <ul className={styles.list}>
            {invites.map((invite) => (
              <li key={invite.id} className={styles.row}>
                <div className={styles.meta}>
                  <strong>Одноразовое приглашение</strong>
                  <small>Действует до {formatMoscowTimestamp(invite.expiresAt)}</small>
                </div>
                <button
                  type="button"
                  className={`${styles.danger} ${styles.compactBtn}`}
                  disabled={busy}
                  onClick={() => revokeInvite(invite.id)}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  Удалить
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <dialog
        ref={revokeDialogRef}
        className={styles.dialog}
        aria-labelledby={revokeTitleId}
        onCancel={(event) => { if (busy) event.preventDefault(); }}
        onClose={() => setPendingRevoke(null)}
      >
        <div className={styles.dialogBody}>
          <h2 id={revokeTitleId}>Отозвать права у {pendingRevoke?.name ?? 'соавтора'}?</h2>
          <p className={styles.intro}>
            Пользователь сразу потеряет доступ к автомобилю. Все ранее внесённые им записи сохранятся в истории автомобиля.
          </p>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <div className={styles.dialogActions}>
            <button type="button" className={styles.secondary} disabled={busy} onClick={closeRevokeDialog}>
              Отмена
            </button>
            <button type="button" className={styles.danger} disabled={busy} onClick={confirmRevokeMember}>
              {busy ? 'Отзыв…' : 'Отозвать права'}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}

type LeaveSharedAutoProps = {
  autoId: string;
  autoLabel: string;
  ownerName: string;
};

export function LeaveSharedAuto({ autoId, autoLabel, ownerName }: LeaveSharedAutoProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirmLeave() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await trackRequestLoading(async () => {
        await sendJson(`/api/autos/${autoId}/members/leave`, 'POST');
        dialogRef.current?.close();
        const target = '/garage?list=1';
        startNavigationLoading(target);
        router.replace(target);
        router.refresh();
      });
    } catch (err) {
      setError(err instanceof RequestError ? err.message : 'Не удалось отказаться от ведения автомобиля.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={styles.panel}>
      <p className={styles.intro}>
        Вы подключены к автомобилю как соавтор (владелец: <strong>{ownerName}</strong>).
        Вы видите всю историю и можете добавлять и редактировать свои записи. Свои личные автомобили вы по-прежнему ведёте отдельно в гараже.
      </p>
      {error && <p className={styles.error} role="alert">{error}</p>}
      <button type="button" className={styles.danger} disabled={busy} onClick={() => dialogRef.current?.showModal()}>
        <LogOut size={17} aria-hidden="true" />
        Отказаться от ведения автомобиля
      </button>

      <dialog
        ref={dialogRef}
        className={styles.dialog}
        aria-labelledby={titleId}
        onCancel={(event) => { if (busy) event.preventDefault(); }}
      >
        <div className={styles.dialogBody}>
          <h2 id={titleId}>Отказаться от ведения {autoLabel}?</h2>
          <p className={styles.intro}>
            Автомобиль исчезнет из вашего гаража. Ваши собственные автомобили останутся на месте, а ранее внесённые записи сохранятся в истории этого авто.
          </p>
          {error && <p className={styles.error} role="alert">{error}</p>}
          <div className={styles.dialogActions}>
            <button type="button" className={styles.secondary} disabled={busy} onClick={() => dialogRef.current?.close()}>
              Отмена
            </button>
            <button type="button" className={styles.danger} disabled={busy} onClick={confirmLeave}>
              {busy ? 'Выход…' : 'Отказаться'}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
