import { NextResponse } from 'next/server';
import { GET as getReport } from '../../lib/api/report';
import { POST as postEvaluate } from '../../lib/api/github-evaluate';
import { POST as postLocalEvaluate } from '../../lib/api/local-evaluate';
import { GET as getKnowledge } from '../../lib/api/knowledge';
import { POST as postKnowledgeQuestion } from '../../lib/api/knowledge-ask';
import { POST as postWebhook } from '../../lib/api/n8n-webhook';
import { POST as postRun } from '../../lib/api/runs';
import { PATCH as patchRun } from '../../lib/api/run';
export const runtime = 'nodejs';
function action(request: Request) {
  return new URL(request.url).searchParams.get('action')?.trim().toLowerCase() ?? '';
}
function invalidAction() {
  return NextResponse.json(
    {
      success: false,
      error: 'Unsupported API action.',
      supportedActions: ['evaluate', 'local-evaluate', 'webhook', 'runs', 'knowledge', 'ask', 'report']
    },
    { status: 404 }
  );
}

async function checkService(name: string, url: string) {
  try {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'AI-Code-Assessor/1.0' },
      signal: AbortSignal.timeout(6000),
      cache: 'no-store'
    });
    return { name, available: response.ok, status: response.status };
  } catch (error) {
    return {
      name,
      available: false,
      error: error instanceof Error && error.name === 'TimeoutError' ? 'Connection timed out.' : 'Could not connect.'
    };
  }
}

export async function GET(request: Request) {
  switch (action(request)) {
    case 'health': {
      const services = await Promise.all([
        checkService('GitHub website', 'https://github.com/'),
        checkService('GitHub API', 'https://api.github.com/rate_limit'),
        checkService('GitHub raw content', 'https://raw.githubusercontent.com/')
      ]);
      return NextResponse.json({
        success: true,
        application: 'available',
        integrations: services,
        checkedAt: new Date().toISOString()
      });
    }
    case 'knowledge':
      return getKnowledge(request);
    case 'report': {
      const id = new URL(request.url).searchParams.get('id') ?? '';
      return getReport(request, { params: Promise.resolve({ id }) });
    }
    default:
      return invalidAction();
  }
}
export async function POST(request: Request) {
  switch (action(request)) {
    case 'evaluate':
      return postEvaluate(request);
    case 'local-evaluate':
      return postLocalEvaluate(request);
    case 'webhook':
      return postWebhook(request);
    case 'runs':
      return postRun(request);
    case 'ask':
      return postKnowledgeQuestion(request);
    default:
      return invalidAction();
  }
}
export async function PATCH(request: Request) {
  if (action(request) !== 'runs') return invalidAction();
  const id = new URL(request.url).searchParams.get('id') ?? '';
  return patchRun(request, { params: Promise.resolve({ id }) });
}