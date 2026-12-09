import { NextResponse } from 'next/server';
import { saveEvaluation } from '../database';
import { writeEvaluationReport } from '../evaluation-report';
import { recordKnowledgeEvaluation } from '../knowledge-database';
import { explainEvaluation } from '../evaluation-explanation';
import { scanLocalRepository } from '../repository-scanner';
import { taskFromInput } from '../task-inspection';

export const runtime = 'nodejs';

function validWebhookUrl(value: unknown) {
  if (typeof value !== 'string' || !value.trim()) return '';
  try {
    const url = new URL(value.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : '';
  } catch {
    return '';
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({})) as {
      repositoryPath?: string;
      userTask?: string;
      task?: string;
      rubric?: string;
      scenario?: string;
      requirements?: string[] | Record<string, unknown>;
      n8nWebhookUrl?: string;
      strictness?: number;
      runId?: number;
      studentKey?: string;
      studentName?: string;
    };
    const repositoryPath = body.repositoryPath?.trim() ?? '';
    const userTask = taskFromInput(body as Record<string, unknown>);
    if (!repositoryPath) return NextResponse.json({ success: false, error: 'A local repository folder is required.' }, { status: 400 });
    if (!userTask) return NextResponse.json({ success: false, error: 'A task or rubric is required before grading.' }, { status: 400 });

    const strictness = Number.isFinite(body.strictness) ? Math.min(100, Math.max(10, Number(body.strictness))) : 85;
    const scan = await scanLocalRepository(repositoryPath, userTask, strictness);
    const baseResult = {
      success: true,
      source: 'local',
      task: userTask,
      repository: scan.repository,
      repositoryCount: 1,
      languages: scan.languages,
      technology: scan.technology,
      architecture: scan.architecture,
      repositoryValidity: {
        valid: scan.analyzedFileCount > 0,
        accessible: true,
        readableFiles: scan.analyzedFileCount,
        taskVerified: scan.taskAvailable,
        scanComplete: scan.scanComplete,
        reason: scan.taskAvailable ? 'The repository was readable and the requested task was verified.' : 'The repository was readable, but the requested task was not fully verified.'
      },
      readiness: {
        score: Math.round((scan.assessment.product / 25) * 100),
        level: scan.assessment.product >= 20 ? 'High' : scan.assessment.product >= 13 ? 'Moderate' : 'Limited',
        summary: 'Product readiness is based on documentation, configuration, entry points, and package metadata.'
      },
      taskAvailable: scan.taskAvailable,
      score: scan.score,
      grade: scan.grade,
      riskLevel: scan.riskLevel,
      summary: `Scanned the complete readable repository surface: ${scan.fileCount} files, ${scan.languages.join(', ') || 'mixed technologies'}, and ${scan.analyzedFileCount} files with content analysis. The implementation received ${scan.grade} (${scan.score}/100).`,
      checks: scan.evidence,
      recommendation: scan.content.secretsDetected ? 'Remove exposed secret-like values and rerun the assessment.' : 'Review the file-level evidence and run the project tests before final submission.',
      scan
    };
    const result = { ...baseResult, analysis: explainEvaluation(baseResult) };
    const evaluationId = saveEvaluation({
      source: 'local',
      repository: scan.repository,
      task: userTask,
      score: scan.score,
      grade: scan.grade,
      status: scan.taskAvailable ? 'graded' : 'task-not-detected',
      result
    });
    recordKnowledgeEvaluation({ runId: body.runId, evaluationId, task: userTask, repository: scan.repository, studentKey: body.studentKey || scan.repository, studentName: body.studentName, result });
    let reportFile = { json: '', markdown: '' };
    try {
      reportFile = await writeEvaluationReport(evaluationId, result);
    } catch (reportError) {
      console.error('Evaluation report generation error:', reportError);
    }
    const completedResult = { ...result, evaluationId, reportFile };

    const webhookUrl = validWebhookUrl(body.n8nWebhookUrl);
    let n8nDelivery = 'not-configured';
    if (webhookUrl) {
      try {
        const response = await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'User-Agent': 'AI-Code-Assessor/1.0' },
          body: JSON.stringify({ event: 'evaluation.completed', evaluationId, result: completedResult }),
          signal: AbortSignal.timeout(8000)
        });
        n8nDelivery = response.ok ? 'delivered' : `failed-${response.status}`;
      } catch {
        n8nDelivery = 'failed';
      }
    }

    return NextResponse.json({ success: true, result: completedResult, evaluationId, n8nDelivery });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Local repository evaluation failed.';
    console.error('Local repository evaluation error:', message);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
