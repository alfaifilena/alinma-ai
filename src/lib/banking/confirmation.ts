export const CONFIRMATION_TTL_MS = 5 * 60 * 1000;
export function confirmationExpired(p: { expiresAt?: string | undefined }, now = Date.now()) {
  return (
    !p.expiresAt || !Number.isFinite(Date.parse(p.expiresAt)) || now >= Date.parse(p.expiresAt)
  );
}
export const demoCookieOptions = {
  httpOnly: true,
  sameSite: "none" as const,
  secure: true,
  partitioned: true,
  path: "/",
  maxAge: 60 * 60 * 24 * 30,
};
