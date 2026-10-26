import fs from 'node:fs/promises';
import path from 'node:path';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { id } = await context.params;
  if (!/^\d+$/.test(id)) return NextResponse.json({ success: false, error: 'Invalid evaluation id.' }, { status: 400 });
  const requestedFormat = new URL(request.url).searchParams.get('format');
  const format = requestedFormat === 'json' || requestedFormat === 'txt' ? requestedFormat : 'md';
  const extension = format;
  const reportPath = path.join(process.cwd(), 'data', 'reports', `evaluation-${id}.${extension}`);
  try {
    const report = await fs.readFile(reportPath, 'utf8');
    return new NextResponse(report, {
      headers: {
        'Content-Type': format === 'json' ? 'application/json' : format === 'txt' ? 'text/plain; charset=utf-8' : 'text/markdown; charset=utf-8',
        'Content-Disposition': `attachment; filename="evaluation-${id}.${extension}"`
      }
    });
  } catch {
    return NextResponse.json({ success: false, error: 'Evaluation report not found.' }, { status: 404 });
  }
}
