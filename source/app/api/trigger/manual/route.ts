/**
 * Guarded manual dev/testing trigger (SVC-05-BE / FR-14).
 *
 *   POST /api/trigger/manual
 *     Authorization: Bearer <TRIGGER_SECRET>
 *     Body (optional): {"date": "YYYY-MM-DD"}  (defaults to today)
 *
 *     403 → {"error":"Refused: Manual trigger disabled in production environment"}
 *           in production, regardless of secret (production guard checked FIRST)
 *     401 → "Unauthorized" when the dev secret is missing/invalid
 *     400 → {"error":"..."} on a malformed date
 *     200 → {"episodeDate":"YYYY-MM-DD"} and the pipeline starts (fire-and-forget)
 *
 * Status codes follow ADR-006 and the design system (403 in production). The
 * production guard is evaluated before authentication so the route is blocked
 * in production for any caller (0 production executions).
 */
import { NextResponse, type NextRequest } from "next/server";
import { config } from "@/lib/config";
import { isValidBearerToken } from "@/lib/trigger/auth";
import { isValidDateString, todaysEpisodeDate } from "@/lib/trigger/date";
import { startPipeline } from "@/lib/workflow/pipeline";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest): Promise<NextResponse> {
  // 1. Production guard — checked before auth (FR-14, TC_EPIC14_08).
  if (config.isProduction) {
    return NextResponse.json(
      { error: "Refused: Manual trigger disabled in production environment" },
      { status: 403 },
    );
  }

  // 2. Dev-secret authentication (NFR-06).
  const secret = process.env.TRIGGER_SECRET ?? "";
  if (!isValidBearerToken(request.headers.get("authorization"), secret)) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  // 3. Optional caller-supplied date (defaults to today, operator timezone).
  const now = new Date();
  let episodeDate = todaysEpisodeDate(now);
  const body = await readJson(request);
  if (body && typeof body.date === "string" && body.date.trim() !== "") {
    if (!isValidDateString(body.date)) {
      return NextResponse.json(
        { error: "Invalid date; expected YYYY-MM-DD" },
        { status: 400 },
      );
    }
    episodeDate = body.date;
  }

  startPipeline(episodeDate, now.getTime());
  return NextResponse.json({ episodeDate }, { status: 200 });
}

async function readJson(request: NextRequest): Promise<{ date?: unknown } | null> {
  try {
    const text = await request.text();
    if (!text.trim()) return null;
    return JSON.parse(text) as { date?: unknown };
  } catch {
    return null;
  }
}
