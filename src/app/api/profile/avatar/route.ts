import { avatarHttp } from '@/server/attachments/http';

export function GET(request: Request) {
  return avatarHttp(request);
}

export function POST(request: Request) {
  return avatarHttp(request);
}

export function DELETE(request: Request) {
  return avatarHttp(request);
}
