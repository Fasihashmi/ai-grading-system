import { NextResponse } from 'next/server';
import { saveEvaluation } from '../database';
import { scanLocalRepository } from '../repository-scanner';
import { recordKnowledgeEvaluation } from '../knowledge-database';
import { explainEvaluation } from '../evaluation-explanation';
import { taskFromInput } from '../task-inspection';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const expectedToken = process.env.N8N_WEBHOOK_TOKEN;
  if (expectedToken && request.headers.get('x-n8n-token') !== expectedToken) {
    return NextResponse.json({ success: false, error: 'Unauthorized n8n webhook request.' }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({})) as { repositoryPath?: string; userTask?: string; task?: string; rubric?: string; scenario?: string; requirements?: string[] | Record<string, unknown>; strictness?: number; runId?: number; studentKey?: string; studentName?: string };
    const repositoryPath = body.repositoryPath?.trim() ?? '';
    const userTask = taskFromInput(body as Record<string, unknown>);
    if (!repositoryPath || !userTask) return NextResponse.json({ success: false, error: 'repositoryPath and userTask are required.' }, { status: 400 });

    const strictness = Number.isFinite(body.strictness) ? Math.min(100, Math.max(10, Number(body.strictness))) : 85;
    const scan = await scanLocalRepository(repositoryPath, userTask, strictness);
    const baseResult = {
      success: true,
      source: 'n8n',
      task: userTask,
      repository: scan.repository,
      taskAvailable: scan.taskAvailable,
      score: scan.score,
      grade: scan.grade,
      riskLevel: scan.riskLevel,
      summary: `n8n evaluation completed for ${scan.repository}.`,
      checks: scan.evidence,
      scan
    };
    const result = { ...baseResult, analysis: explainEvaluation(baseResult) };
    const evaluationId = saveEvaluation({ source: 'n8n', repository: scan.repository, task: userTask, score: scan.score, grade: scan.grade, status: scan.taskAvailable ? 'graded' : 'task-not-detected', result });
    recordKnowledgeEvaluation({ runId: body.runId, evaluationId, task: userTask, repository: scan.repository, studentKey: body.studentKey || scan.repository, studentName: body.studentName, result });
    return NextResponse.json({ success: true, evaluationId, result });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'n8n evaluation failed.';
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
