import { ChevronRight, UserRound } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import type { getProfile } from '@/server/garage/profile';

import { CatalogManager, ProfileNameForm } from './account-forms';
import styles from './garage.module.css';

export { CatalogManager };

export function ProfileScreen({ profile, admin, signOut }: {
  profile: Awaited<ReturnType<typeof getProfile>>;
  admin: boolean;
  signOut: ReactNode;
}) {
  const registeredAt = new Intl.DateTimeFormat('ru-RU', {
    dateStyle: 'medium', timeZone: 'Europe/Moscow',
  }).format(new Date(profile.createdAt));
  return <div className={styles.page}>
    <section className={styles.panel}>
      <div className={styles.profileHeading}>
        <span className={styles.avatar}>
          <UserRound size={25} aria-hidden="true" />
        </span>
        <div><h2>{profile.name}</h2><p className={styles.muted}>{profile.email}</p></div>
      </div>
      <dl className={styles.specs}>
        <div><dt>Дата регистрации</dt><dd>{registeredAt}</dd></div>
        <div><dt>Активных автомобилей</dt><dd>{profile.activeCount}</dd></div>
        <div><dt>В архиве</dt><dd>{profile.archiveCount}</dd></div>
      </dl>
      <ProfileNameForm name={profile.name} />
    </section>
    <Link className={styles.row} href="/profile/settings">Пароль и активные сеансы <ChevronRight size={18} aria-hidden="true" /></Link>
    {admin && <Link className={styles.row} href="/admin">Справочник автомобилей <ChevronRight size={18} aria-hidden="true" /></Link>}
    {signOut}
  </div>;
}
