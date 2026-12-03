import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';

import { RequestError } from '@/shared/lib/json-request';

export function applyRequestError<T extends FieldValues>(
  error: unknown, fields: readonly Path<T>[], setError: UseFormSetError<T>,
) {
  if (error instanceof RequestError) {
    let first = true;
    for (const field of fields) {
      const message = error.fieldErrors?.[field]?.[0];
      if (!message) continue;
      setError(field, { type: error.code ?? 'server', message }, { shouldFocus: first });
      first = false;
    }
  }
  return error instanceof RequestError ? error.message : 'Не удалось сохранить данные. Попробуйте ещё раз.';
}
