import { z } from 'zod';

export const editProfileSchema = z.strictObject({
  name: z.string().trim().min(1, 'Введите имя.').max(128, 'Имя должно быть не длиннее 128 символов.'),
});

export type ProfileDto = {
  name: string;
  email: string;
  image: string | null;
  hasAvatar: boolean;
  createdAt: string;
  activeCount: number;
  archiveCount: number;
};
