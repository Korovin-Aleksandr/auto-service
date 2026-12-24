import 'server-only';

import { authJson } from '@/server/auth/responses';
import { garageId, handleGarageRequest } from '@/server/garage/http';

import { getRatingParticipantCard } from './season';

export function getRatingCardHttp(request: Request, autoId: string) {
  return handleGarageRequest(request, async () => {
    const card = await getRatingParticipantCard(garageId(autoId));
    return authJson({ card });
  });
}
