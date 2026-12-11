import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import type { ProfileDto } from '@/entities/profile';
import { AvatarUpload } from '@/features/attachments';
import { ProfileNameForm } from '@/features/profile';
import { moscowTimeZone } from '@/shared/lib/calendar-date';

import styles from './profile.module.css';

export { AccountScreen } from './account-screen';

const registrationDate = new Intl.DateTimeFormat('ru-RU', {
  dateStyle: 'medium', timeZone: moscowTimeZone,
});

type ProfileScreenProps = {
  profile: ProfileDto;
  admin: boolean;
  signOut: ReactNode;
};

export function ProfileScreen({ profile, admin, signOut }: ProfileScreenProps) {
  const registeredAt = registrationDate.format(new Date(profile.createdAt));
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
    <Link className={styles.row} href="/profile/settings">Пароль и активные сеансы <ChevronRight size={18} aria-hidden="true" /></Link>
    {admin && <Link className={styles.row} href="/admin">Справочник автомобилей <ChevronRight size={18} aria-hidden="true" /></Link>}
    {signOut}
  </div>;
}
