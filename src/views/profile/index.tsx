import { ChevronRight, Database, KeyRound, Trophy } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import type { GamificationSummaryDto } from '@/entities/gamification';
import type { ProfileDto } from '@/entities/profile';
import { AvatarUpload } from '@/features/attachments';
import { ProfileNameForm, ThemeQuickToggle, ThemeSwitcher } from '@/features/profile';
import { moscowTimeZone } from '@/shared/lib/calendar-date';
import { ScreenHeader } from '@/shared/ui/screen-header';

import styles from './profile.module.css';

export { AccountScreen } from './account-screen';

const registrationDate = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'medium', timeZone: moscowTimeZone,
});
const numberFormat = new Intl.NumberFormat('ru-RU');

type ProfileScreenProps = {
  profile: ProfileDto;
  gamification: GamificationSummaryDto;
  achievementsHref?: string;
  admin: boolean;
  signOut: ReactNode;
};

export function ProfileScreen({ profile, gamification, achievementsHref, admin, signOut }: ProfileScreenProps) {
  const registeredAt = registrationDate.format(new Date(profile.createdAt));
  const { level, unlockedCount, totalCount } = gamification;
  const remainingXp = Math.max(0, level.requiredForNext - level.progressXp);

  const levelCardBody = (
    <>
      <div className={styles.levelTop}>
        <span className={styles.levelKicker}>
          <Trophy size={16} aria-hidden="true" />
          Личный уровень владельца
        </span>
        {achievementsHref && <ChevronRight size={18} aria-hidden="true" />}
      </div>
      <div className={styles.levelHeadline}>
        <div className={styles.levelRank}>
          <strong>{level.level} LVL</strong>
          <span>{level.title}</span>
        </div>
        <span className={styles.levelTotalXp}>{numberFormat.format(level.totalXp)} XP</span>
      </div>
      <div className={styles.xpTrack} aria-hidden="true">
        <div className={styles.xpFill} style={{ width: `${level.progressPercent}%` }} />
      </div>
      <div className={styles.xpMeta}>
        <span>Получено {unlockedCount} из {totalCount} личных наград</span>
        <span>Ещё {numberFormat.format(remainingXp)} XP до {level.level + 1} LVL</span>
      </div>
    </>
  );

  return (
    <>
      <ScreenHeader title="Профиль" wide mark={false} action={<ThemeQuickToggle />} />
      <div className={styles.page}>
        <section className={styles.panel}>
          <div className={styles.profileHeading}>
            <AvatarUpload hasAvatar={profile.hasAvatar} />
            <div className={styles.profileCopy}>
              <h2>{profile.name}</h2>
              <p className={styles.muted}>{profile.email}</p>
              <small className={styles.registered}>На платформе с {registeredAt}</small>
            </div>
          </div>
          <ProfileNameForm name={profile.name} />
        </section>

        <div className={styles.counters}>
          <Link href="/garage?list=1" className={styles.counterCard}>
            <strong>{profile.activeCount}</strong>
            <span>Активных авто</span>
          </Link>
          <Link href="/garage?list=1" className={styles.counterCard}>
            <strong>{profile.archiveCount}</strong>
            <span>В архиве</span>
          </Link>
        </div>

        {achievementsHref ? (
          <Link className={styles.levelCard} href={achievementsHref}>
            {levelCardBody}
          </Link>
        ) : (
          <section className={styles.levelCard}>{levelCardBody}</section>
        )}

        <ThemeSwitcher />

        <div className={styles.menuCard}>
          <Link className={styles.menuRow} href="/profile/settings">
            <span className={styles.menuIcon} aria-hidden="true"><KeyRound size={17} /></span>
            <span className={styles.menuCopy}>
              <strong>Пароль и активные сеансы</strong>
              <small>Смена пароля и контроль устройств</small>
            </span>
            <ChevronRight size={18} className={styles.menuChevron} aria-hidden="true" />
          </Link>
          {admin && (
            <Link className={styles.menuRow} href="/admin">
              <span className={styles.menuIcon} data-tone="violet" aria-hidden="true"><Database size={17} /></span>
              <span className={styles.menuCopy}>
                <strong>Админ-панель</strong>
                <small>Пользователи, авто, справочник и аудит</small>
              </span>
              <ChevronRight size={18} className={styles.menuChevron} aria-hidden="true" />
            </Link>
          )}
        </div>

        {signOut}
      </div>
    </>
  );
}
