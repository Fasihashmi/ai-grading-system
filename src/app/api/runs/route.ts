import { NextResponse } from 'next/server';
import { createKnowledgeRun, listKnowledgeRuns } from '../../../lib/knowledge-database';

export const runtime = 'nodejs';

export async function GET() {
  return NextResponse.json({ success: true, runs: listKnowledgeRuns() });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({})) as { method?: string; task?: string; total?: number };
  if (!body.task?.trim()) return NextResponse.json({ success: false, error: 'A task is required to create a grading run.' }, { status: 400 });
  const runId = createKnowledgeRun(body.method?.trim() || 'bulk', body.task.trim(), Number(body.total ?? 0));
  return NextResponse.json({ success: true, runId });
}
