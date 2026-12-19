import { authorized } from "./lib/guard";
export function proxy(req: Request) {
  if (process.env.COACH_MODE !== "live") return;
  if (
    !process.env.OPENAI_API_KEY ||
    (process.env.COACH_PASSWORD?.length ?? 0) < 16
  )
    return new Response(
      "Live mode requires OPENAI_API_KEY and COACH_PASSWORD (16+ characters)",
      { status: 503 },
    );
  if (!authorized(req))
    return new Response("Private access", {
      status: 401,
      headers: { "WWW-Authenticate": 'Basic realm="Presentation Coach"' },
    });
}
export const config = { matcher: ["/", "/api/:path*"] };
