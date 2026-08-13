/**
 * Trigger authentication (SVC-05-BE / NFR-06). Bearer-token validation using a
 * constant-time comparison to avoid leaking secret length/содержимое via timing.
 */

/** Extracts the token from an `Authorization: Bearer <token>` header. */
export function extractBearer(header: string | null): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1]!.trim() : null;
}

/** Constant-time string comparison. */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

/**
 * Validates the request's bearer token against the configured secret. Returns
 * false when the secret is unset (fail closed) or the token does not match.
 */
export function isValidBearerToken(authorizationHeader: string | null, expectedSecret: string): boolean {
  if (!expectedSecret) return false;
  const token = extractBearer(authorizationHeader);
  if (!token) return false;
  return timingSafeEqual(token, expectedSecret);
}
