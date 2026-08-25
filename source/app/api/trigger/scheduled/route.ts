/**
 * Scheduled (cron) pipeline trigger (SVC-05-BE / FR-12).
 *
 *   POST|GET /api/trigger/scheduled
 *     Authorization: Bearer <CRON_SECRET>
 *     401 → "Unauthorized" when the bearer token is missing/invalid (NFR-06)
 *     200 → {"episodeDate": "YYYY-MM-DD"} and the pipeline starts (fire-and-forget)
 *
 * Both POST and GET are handled: the automation suite drives POST, while Vercel
 * Cron issues GET with the CRON_SECRET bearer header.
 */
import { NextResponse, type NextRequest } from "next/server";
import { config } from "@/lib/config";
import { isValidBearerToken } from "@/lib/trigger/auth";
import { todaysEpisodeDate } from "@/lib/trigger/date";
import { startPipeline } from "@/lib/workflow/pipeline";

export const dynamic = "force-dynamic";

async function handle(request: NextRequest): Promise<NextResponse> {
  const secret = process.env.CRON_SECRET ?? "";
  if (!isValidBearerToken(request.headers.get("authorization"), secret)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  // Wall-clock read at the trigger boundary (permitted); threaded into the
  // deterministic pipeline body as an argument (NFR-01).
  const now = new Date();
  const episodeDate = todaysEpisodeDate(now);
  startPipeline(episodeDate, now.getTime());

  return NextResponse.json({ episodeDate, timezone: config.operatorTimezone }, { status: 200 });
}

export async function POST(request: NextRequest): Promise<NextResponse> {
  return handle(request);
}

export async function GET(request: NextRequest): Promise<NextResponse> {
  return handle(request);
}
