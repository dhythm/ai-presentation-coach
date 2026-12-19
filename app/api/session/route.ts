import { z } from "zod";
import { guard } from "@/lib/guard";
import { settingsSchema } from "@/lib/model";
import { sessionConfig } from "@/lib/prompt";

const offer = z.strictObject({
  sdp: z
    .string()
    .max(60000)
    .startsWith("v=0")
    .includes("m=audio ")
    .includes("m=video ")
    .regex(/H264\/90000/i),
  settings: settingsSchema,
});

const answer = z.object({
  session: z.object({ id: z.string().min(1) }),
  transport: z.object({ type: z.literal("webrtc"), sdp: z.string().min(1) }),
});

export async function POST(request: Request) {
  const denied = guard(request, "session");
  if (denied) return denied;
  const key = process.env.OPENAI_API_KEY;
  if (!key) return new Response(null, { status: 503 });

  const input = offer.safeParse(await request.json().catch(() => null));
  if (!input.success) return new Response(null, { status: 400 });

  // A session may incur initialization charges even when the answer is lost.
  // Never transparently retry or forward upstream error details to the browser.
  try {
    const upstream = await fetch("https://api.openai.com/v1/live/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(15000)]),
      cache: "no-store",
      body: JSON.stringify({
        session: sessionConfig(
          input.data.settings,
          process.env.OPENAI_LIVE_DELEGATION === "1",
        ),
        transport: { type: "webrtc", sdp: input.data.sdp },
      }),
    });
    if (!upstream.ok) {
      return new Response(null, {
        status: upstream.status === 429 ? 429 : 502,
      });
    }
    return Response.json(answer.parse(await upstream.json()), {
      status: 201,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
