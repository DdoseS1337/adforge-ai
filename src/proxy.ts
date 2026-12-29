import { type NextRequest, NextResponse } from 'next/server';
import { refusal } from '@/server/guard';

export function proxy(request: NextRequest) {
  const reason = refusal(request);
  return reason ? new NextResponse(reason, { status: 403 }) : NextResponse.next();
}

export const config = {
  // Завантаження файлів перевіряє себе саме: проксі тримав би тіло запиту в памʼяті двічі.
  matcher: ['/((?!_next/static|_next/image|api/[^/]+/upload).*)'],
};
