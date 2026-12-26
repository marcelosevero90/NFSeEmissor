import { NextResponse } from 'next/server';
import { clearAccountantSessionCookie } from '@/lib/auth';

export async function POST() {
  await clearAccountantSessionCookie();
  return NextResponse.json({ ok: true });
}
