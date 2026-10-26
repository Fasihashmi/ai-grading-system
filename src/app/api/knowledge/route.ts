import { NextResponse } from 'next/server';
import { listStudents, listKnowledgeRuns, searchKnowledge } from '../../../lib/knowledge-database';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  const url = new URL(request.url);
  const query = url.searchParams.get('q')?.trim() ?? '';
  const studentKey = url.searchParams.get('student')?.trim() ?? '';
  return NextResponse.json({
    success: true,
    students: listStudents(),
    runs: listKnowledgeRuns(),
    matches: query || studentKey ? searchKnowledge(query || studentKey, studentKey) : []
  });
}
