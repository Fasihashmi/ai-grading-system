import { NextResponse } from 'next/server';
import { searchKnowledge } from '../../../../lib/knowledge-database';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({})) as { question?: string; studentKey?: string };
  const question = body.question?.trim() ?? '';
  if (!question) return NextResponse.json({ success: false, error: 'Ask a question about a past evaluation or student.' }, { status: 400 });

  const matches = searchKnowledge(question, body.studentKey?.trim() ?? '');
  if (!matches.length) {
    return NextResponse.json({ success: true, answer: 'I could not find a matching saved evaluation. Try the student name, repository path, run id, grade, or a distinctive task phrase.', matches: [] });
  }
  const top = matches.slice(0, 5);
  const answer = top.map((match) => {
    const result = match.result;
    const analysis = (result.analysis ?? {}) as Record<string, unknown>;
    const why = Array.isArray(analysis.whyThisScore) ? analysis.whyThisScore.slice(0, 3).join(' ') : 'The saved result did not include a score explanation.';
    const problems = Array.isArray(analysis.whatWentWrong) ? analysis.whatWentWrong.slice(0, 3).join(' ') : 'No stored problems were recorded.';
    const next = Array.isArray(analysis.nextSteps) ? analysis.nextSteps.slice(0, 3).join(' ') : 'Review the downloadable report for next steps.';
    return `${match.displayName} (${match.repository}) scored ${match.score}/100 (${match.grade}).\nSummary: ${String(result.summary ?? 'No summary was saved.')}\nWhy: ${why}\nWhat went wrong: ${problems}\nNext steps: ${next}`;
  }).join('\n\n');
  return NextResponse.json({ success: true, answer, matches: top.map((match) => ({ evaluationId: match.evaluationId, studentKey: match.studentKey, displayName: match.displayName, repository: match.repository, score: match.score, grade: match.grade, createdAt: match.createdAt })) });
}
