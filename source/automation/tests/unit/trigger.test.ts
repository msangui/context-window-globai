import { test, expect, describe } from "bun:test";
import { extractBearer, isValidBearerToken, timingSafeEqual } from "@/lib/trigger/auth";
import { formatEpisodeDate, isValidDateString } from "@/lib/trigger/date";

describe("SVC-05-BE trigger auth (TC_EPIC12_03/04, TC_EPIC14_03/04)", () => {
  test("extracts the token from an Authorization: Bearer header", () => {
    expect(extractBearer("Bearer abc123")).toBe("abc123");
    expect(extractBearer("bearer  spaced ")).toBe("spaced");
    expect(extractBearer(null)).toBeNull();
    expect(extractBearer("Basic xyz")).toBeNull();
  });

  test("constant-time compare matches only on equal strings", () => {
    expect(timingSafeEqual("secret", "secret")).toBe(true);
    expect(timingSafeEqual("secret", "secreu")).toBe(false);
    expect(timingSafeEqual("secret", "secre")).toBe(false);
  });

  test("valid only with the correct bearer token; fails closed on empty secret", () => {
    expect(isValidBearerToken("Bearer top", "top")).toBe(true);
    expect(isValidBearerToken("Bearer wrong", "top")).toBe(false);
    expect(isValidBearerToken(null, "top")).toBe(false);
    expect(isValidBearerToken("Bearer anything", "")).toBe(false);
  });
});

describe("SVC-05-BE episode-date computation (TC_EPIC12_07)", () => {
  test("formats YYYY-MM-DD in the operator timezone", () => {
    const instant = new Date("2026-07-30T23:30:00Z");
    expect(formatEpisodeDate(instant, "UTC")).toBe("2026-07-30");
    // In Tokyo (UTC+9) the same instant is already the 31st.
    expect(formatEpisodeDate(instant, "Asia/Tokyo")).toBe("2026-07-31");
  });

  test("unknown timezone falls back to UTC date", () => {
    const instant = new Date("2026-07-30T10:00:00Z");
    expect(formatEpisodeDate(instant, "Not/AZone")).toBe("2026-07-30");
  });

  test("date-string validation accepts YYYY-MM-DD only", () => {
    expect(isValidDateString("2026-07-30")).toBe(true);
    expect(isValidDateString("2026-7-3")).toBe(false);
    expect(isValidDateString("not-a-date")).toBe(false);
  });
});
