export const mileageSources = {
  manual: 'Вручную',
  event: 'Из журнала',
  fuel: 'Из заправки',
  purchase: 'При покупке',
  sale: 'При завершении владения',
} as const;

export type MileageSource = keyof typeof mileageSources;

export type MileageReading = {
  id: string;
  eventId: string | null;
  fuelRecordId: string | null;
  mileage: number;
  recordedAt: string;
  createdAt: string;
  source: MileageSource;
  note: string | null;
  version: number;
  lowerThanPrevious: boolean;
  authorName?: string;
  canEdit?: boolean;
};
