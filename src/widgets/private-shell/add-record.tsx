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
  const trigger = <Plus size={24} strokeWidth={2.4} aria-hidden="true" />;
  if (!target) {
    return (
      <button type="button" className={styles.addEvent} disabled aria-label="Добавить запись" title="Нужен активный автомобиль">
        {trigger}
      </button>
    );
  }

  const { id, ownershipId, label, licensePlate } = target;
  const options = [
    {
      title: 'Заправка',
      description: 'Литры, цена, расстояние → расчёт расхода',
      icon: Fuel,
      tone: 'green',
      href: fuelUrl(id, ownershipId, { new: '1' }),
    },
    {
      title: 'Событие',
      description: 'ТО, ремонт, тюнинг, запчасти и фото',
      icon: Wrench,
      href: eventUrl(id, ownershipId, '/new'),
    },
    {
      title: 'Ручной расход',
      description: 'Мойка, парковка, страховка и прочие траты',
      icon: Coins,
      tone: 'amber',
      href: expensesUrl(id, ownershipId, { new: '1' }),
    },
  ];

  return (
    <Modal title="Добавить запись" trigger={trigger} triggerClassName={styles.addEvent} sheet>
      <p className={styles.sheetSubtitle}>
        Для <strong>{label}</strong>{licensePlate ? ` · ${licensePlate}` : ''}
      </p>
      <ul className={styles.recordOptions}>
        {options.map(({ title, description, icon: Icon, tone, href }) => (
          <li key={title}>
            <Link className={styles.recordOption} href={withQueryParam(href, 'returnTo', returnTo)}>
              <span className={styles.recordIcon} data-tone={tone}><Icon size={20} aria-hidden="true" /></span>
              <span className={styles.recordCopy}>
                <strong>{title}</strong>
                <small>{description}</small>
              </span>
              <ChevronRight size={17} className={styles.recordChevron} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
