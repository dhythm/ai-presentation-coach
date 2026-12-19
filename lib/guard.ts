export function liveEnabled(host: string | null) {
  return (
    Boolean(process.env.OPENAI_API_KEY?.trim()) &&
    /^(localhost|127\.0\.0\.1|\[::1\])(:[0-9]+)?$/i.test(host ?? "")
  );
}

const calls = { session: [] as number[], report: [] as number[] };
export function guard(req: Request, kind: keyof typeof calls) {
  const host = req.headers.get("host");
  const origin = req.headers.get("origin");
  if (
    !liveEnabled(host) ||
    origin !== new URL(req.url).protocol + "//" + host ||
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
