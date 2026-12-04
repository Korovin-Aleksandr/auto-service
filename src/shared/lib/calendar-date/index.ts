import { z } from 'zod';

export const calendarDateSchema = z.iso.date({ error: 'Укажите дату.' }).refine(
  (value) => value >= '0001-01-01', 'Укажите корректную дату.',
);
