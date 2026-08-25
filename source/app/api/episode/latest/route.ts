/**
 * Read-only episode inspection surface (SVC-05-FE / FR-13).
 *
 *   GET /api/episode/latest
 *     200 → the most recent persisted episode as JSON
 *     404 → {"error":"No episodes found"} when none exist
 *
 * Only GET is exported, so POST/PUT/DELETE return 405 by Next.js convention
 * (the surface is read-only; no mutation is possible here).
 */
import { NextResponse } from "next/server";
import { getLatestEpisode } from "@/lib/db/episodes";
import { isDbConfigured } from "@/lib/db/client";
import { logger } from "@/lib/logger";

export const dynamic = "force-dynamic";

export async function GET(): Promise<NextResponse> {
  if (!isDbConfigured()) {
    return NextResponse.json({ error: "No episodes found" }, { status: 404 });
  }
  try {
    const episode = await getLatestEpisode();
    if (!episode) {
      return NextResponse.json({ error: "No episodes found" }, { status: 404 });
    }
    return NextResponse.json(episode, { status: 200 });
  } catch (err) {
    logger.error(`inspection: query failed`, {
      reason: err instanceof Error ? err.message : String(err),
    });
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
