import { NextResponse } from 'next/server';
import { listEvaluations } from '../../../lib/database';

export const runtime = 'nodejs';

export async function GET() {
  return NextResponse.json({ success: true, evaluations: listEvaluations() });
}
