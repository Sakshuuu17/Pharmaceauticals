import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(
    {
      status: 'ok',
      service: 'pharmasite',
      phase: '2a-foundation',
    },
    { status: 200 }
  );
}
