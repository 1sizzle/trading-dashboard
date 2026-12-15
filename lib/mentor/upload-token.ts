import { timingSafeEqual } from "@/lib/core/auth";

// Short-lived capability links that let the Claude mentor attach screenshots to one journal trade:
// `<tradeId>.<expiresAtMs>.<hmac>`. Signed with SESSION_SECRET under its own prefix, so an upload
// token can never be used as a dashboard session (or the other way round).
export const UPLOAD_LINK_MINUTES = 30;

async function sign(payload: string): Promise<string> {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET environment variable is not set");
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`trade-upload:${payload}`));
  return Buffer.from(signature).toString("base64url");
}

export async function createUploadToken(tradeId: string): Promise<string> {
  const payload = `${tradeId}.${Date.now() + UPLOAD_LINK_MINUTES * 60_000}`;
  return `${payload}.${await sign(payload)}`;
}

export async function readUploadToken(token: string): Promise<string | null> {
  const [tradeId, expires, signature] = token.split(".");
  if (!tradeId || !expires || !signature || Date.now() > Number(expires)) return null;
  return timingSafeEqual(await sign(`${tradeId}.${expires}`), signature) ? tradeId : null;
}
