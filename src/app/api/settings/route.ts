import { NextResponse } from 'next/server';
import { logger } from '@/lib/logger';

/**
 * Authority: AI-TRUTH-TABLE.md
 * Purpose: Handle settings persistence and retrieval.
 */

// GET handler to satisfy the hydrate call
export async function GET() {
  try {
    // In a real cloud sync scenario, you'd fetch from a remote DB here.
    // For local-first development, we return a success 200 to avoid the 405 error.
    return NextResponse.json({ success: true, message: "Sync endpoint active" });
  } catch (error) {
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    logger.info("Settings API: Received update", { body });
    return NextResponse.json({ success: true, data: body });
  } catch (error) {
    logger.error("Settings API Error", { error });
    return NextResponse.json({ error: "Internal Server Error" }, { status: 500 });
  }
}