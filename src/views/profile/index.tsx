import { ChevronRight, Trophy } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import type { GamificationSummaryDto } from '@/entities/gamification';
import type { ProfileDto } from '@/entities/profile';
import { AvatarUpload } from '@/features/attachments';
import { ProfileNameForm } from '@/features/profile';
import { moscowTimeZone } from '@/shared/lib/calendar-date';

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
  const levelCardBody = <>
    <div className={styles.levelTop}>
      <span className={styles.levelHeading}>
        <Trophy size={20} aria-hidden="true" />
        <span>Личный уровень</span>
      </span>
      <span className={styles.levelPill}>{level.level} LVL · {level.title}</span>
      {achievementsHref && <ChevronRight size={18} aria-hidden="true" />}
    </div>
    <div className={styles.xpRow}>
      <div className={styles.xpMeta}>
        <span>{numberFormat.format(level.totalXp)} XP · получено {unlockedCount} из {totalCount}</span>
        <span>{numberFormat.format(level.progressXp)} / {numberFormat.format(level.requiredForNext)} XP</span>
      </div>
      <div className={styles.xpTrack} aria-hidden="true">
        <div className={styles.xpFill} style={{ width: `${level.progressPercent}%` }} />
      </div>
    </div>
  </>;

  return <div className={styles.page}>
    <section className={styles.panel}>
      <div className={styles.profileHeading}>
        <AvatarUpload hasAvatar={profile.hasAvatar} />
        <div><h2>{profile.name}</h2><p className={styles.muted}>{profile.email}</p></div>
      </div>
      <dl className={styles.specs}>
        <div><dt>Дата регистрации</dt><dd>{registeredAt}</dd></div>
        <div><dt>Активных автомобилей</dt><dd>{profile.activeCount}</dd></div>
        <div><dt>В архиве</dt><dd>{profile.archiveCount}</dd></div>
      </dl>
      <ProfileNameForm name={profile.name} />
    </section>
    {achievementsHref
      ? <Link className={`${styles.panel} ${styles.levelCard}`} href={achievementsHref}>{levelCardBody}</Link>
      : <section className={`${styles.panel} ${styles.levelCard}`}>{levelCardBody}</section>}
    <Link className={styles.row} href="/profile/settings">Пароль и активные сеансы <ChevronRight size={18} aria-hidden="true" /></Link>
    {admin && <Link className={styles.row} href="/admin">Справочник автомобилей <ChevronRight size={18} aria-hidden="true" /></Link>}
    {signOut}
  </div>;
}
