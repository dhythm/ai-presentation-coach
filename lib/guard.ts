import { timingSafeEqual } from "node:crypto";
export function authorized(req: Request) {
  const password = process.env.COACH_PASSWORD;
  if (!password || password.length < 16) return false;
  const expected = Buffer.from(
    "Basic " + Buffer.from("coach:" + password).toString("base64"),
  );
  const got = Buffer.from(req.headers.get("authorization") || "");
  return got.length === expected.length && timingSafeEqual(got, expected);
}
const calls = { session: [] as number[], report: [] as number[] };
export function guard(req: Request, kind: keyof typeof calls) {
  if (
    process.env.COACH_MODE !== "live" ||
    !process.env.OPENAI_API_KEY ||
    !authorized(req)
  )
    return new Response(null, { status: 403 });
  const origin = req.headers.get("origin");
  if (
    !origin ||
    origin !== new URL(req.url).origin ||
    !req.headers.get("content-type")?.startsWith("application/json")
  )
    return new Response(null, { status: 403 });
  const size = Number(req.headers.get("content-length"));
  if (!size || size > 250000) return new Response(null, { status: 413 });
  const now = Date.now();
  calls[kind] = calls[kind].filter((t) => now - t < 60000);
  if (calls[kind].length >= 5) return new Response(null, { status: 429 });
  calls[kind].push(now);
  return null;
}
