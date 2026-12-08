import { ChevronRight, Coins, Fuel, Plus, Wrench } from 'lucide-react';
import Link from 'next/link';

import type { ActiveAutoTarget } from '@/entities/auto';
import { eventUrl } from '@/entities/auto-event';
import { expensesUrl } from '@/entities/expense';
import { fuelUrl } from '@/entities/fuel';
import { withQueryParam } from '@/shared/lib/local-href';
import { Modal } from '@/shared/ui/modal';

import styles from './private-shell.module.css';

export function AddRecord({ target, returnTo }: { target?: ActiveAutoTarget; returnTo: string }) {
  const trigger = <Plus size={25} aria-hidden="true" />;
  if (!target) return <button type="button" className={styles.addEvent} disabled
    aria-label="Добавить запись" title="Нужен активный автомобиль">{trigger}</button>;

  const { id, ownershipId } = target;
  const options = [
    { title: 'Заправка', description: 'Добавить данные о заправке', icon: Fuel, tone: 'green',
      href: fuelUrl(id, ownershipId, { new: '1' }) },
    { title: 'Событие', description: 'ТО, ремонт, тюнинг и др.', icon: Wrench,
      href: eventUrl(id, ownershipId, '/new') },
    { title: 'Расход', description: 'Прочие траты: мойка, парковка и др.', icon: Coins, tone: 'amber',
      href: expensesUrl(id, ownershipId, { new: '1' }) },
  ];

  return <Modal title="Добавить запись" trigger={trigger} triggerClassName={styles.addEvent} sheet>
    <ul className={styles.recordOptions}>
      {options.map(({ title, description, icon: Icon, tone, href }) => <li key={title}>
        <Link className={styles.recordOption} href={withQueryParam(href, 'returnTo', returnTo)}>
          <span className={styles.recordIcon} data-tone={tone}><Icon size={22} aria-hidden="true" /></span>
          <span><strong>{title}</strong><small>{description}</small></span>
          <ChevronRight size={17} aria-hidden="true" />
        </Link>
      </li>)}
    </ul>
  </Modal>;
}
