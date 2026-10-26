import { NextResponse } from 'next/server';
import { finishKnowledgeRun } from '../../../../lib/knowledge-database';

export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) return NextResponse.json({ success: false, error: 'Invalid run id.' }, { status: 400 });
  const body = await request.json().catch(() => ({})) as { completed?: number; failed?: number; status?: string };
  finishKnowledgeRun(Number(id), Number(body.completed ?? 0), Number(body.failed ?? 0), body.status ?? 'completed');
  return NextResponse.json({ success: true, runId: Number(id) });
}
