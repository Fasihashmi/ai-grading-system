import { NextResponse } from 'next/server';
import { getSetting, saveSetting } from '../../../lib/database';

export const runtime = 'nodejs';

export async function GET() {
  return NextResponse.json({ success: true, settings: { n8nWebhookUrl: getSetting('n8nWebhookUrl') } });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({})) as { n8nWebhookUrl?: string };
  const value = body.n8nWebhookUrl?.trim() ?? '';
  if (value) {
    try {
      const url = new URL(value);
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error('invalid protocol');
    } catch {
      return NextResponse.json({ success: false, error: 'n8n webhook URL must be a valid HTTP or HTTPS URL.' }, { status: 400 });
    }
  }
  saveSetting('n8nWebhookUrl', value);
  return NextResponse.json({ success: true, settings: { n8nWebhookUrl: value } });
}
