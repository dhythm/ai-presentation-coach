import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/session/route";
import { Live } from "./live";
import { sessionConfig } from "./prompt";
import type { Settings } from "./model";

const settings: Settings = {
  title: "事業計画",
  audience: "投資家",
  purpose: "提案",
  minutes: 5,
  coach: "Executive",
  frequency: "Intensive",
  language: "日本語",
};

function setup() {
  const audio = { kind: "audio", enabled: true, readyState: "live" };
  const video = { kind: "video", readyState: "live" };
  const mic = { getAudioTracks: () => [audio] } as unknown as MediaStream;
  const screen = { getVideoTracks: () => [video] } as unknown as MediaStream;
  const dc = Object.assign(new EventTarget(), {
    send: vi.fn(),
    close: vi.fn(),
    readyState: "open",
  });
  function emit(event: object) {
    dc.dispatchEvent(
      new MessageEvent("message", { data: JSON.stringify(event) }),
    );
  }
  const tx = {
    currentDirection: "sendonly",
    sender: { replaceTrack: vi.fn() },
  };
  const pc = Object.assign(new EventTarget(), {
    addTrack: vi.fn(),
    addTransceiver: vi.fn(() => tx),
    createDataChannel: vi.fn(() => dc),
    createOffer: vi.fn(),
    setLocalDescription: vi.fn(),
    setRemoteDescription: vi.fn(() => emit({ type: "session.started" })),
    localDescription: { sdp: "v=0\r\nm=video 9\r\na=rtpmap:100 H264/90000" },
    iceGatheringState: "complete",
    getSenders: () => [{ track: audio }],
    getReceivers: () => [],
    close: vi.fn(),
  });
  vi.stubGlobal("RTCPeerConnection", function () {
    return pc;
  });
  const post = vi.fn(async () =>
    Response.json({ transport: { type: "webrtc", sdp: "answer" } }),
  );
  vi.stubGlobal("fetch", post);
  const text = vi.fn(),
    fail = vi.fn(),
    thinking = vi.fn();
  const live = new Live(text, vi.fn(), fail, thinking);
  return {
    live,
    post,
    pc,
    dc,
    text,
    fail,
    thinking,
    emit,
    tx,
    mic,
    audio,
    video,
    screen,
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("GPT-Live WebRTC", () => {
  it("configures the server-owned model, initial speaking policy and optional delegation", () => {
    expect(sessionConfig(settings, false)).toMatchObject({
      model: "gpt-live-1.2",
      speech_eagerness: "high",
      delegation: { type: "client" },
      store: false,
    });
    expect(
      sessionConfig({ ...settings, frequency: "Silent" }, true),
    ).toMatchObject({
      speech_eagerness: "low",
      delegation: { type: "responses", responses: { model: "gpt-6-luna" } },
    });
  });

  it("negotiates one peer and keeps it open until finalization", async () => {
    const { live, pc, dc, emit, mic, screen, audio, tx, video, fail } = setup();
    await live.start(settings, mic, screen);
    expect(pc.addTrack).toHaveBeenCalledWith(audio, mic);
    expect(pc.addTransceiver).toHaveBeenCalledWith("video", {
      direction: "sendonly",
    });
    expect(pc.createDataChannel).toHaveBeenCalledWith("oai-events");
    expect(pc.setRemoteDescription).toHaveBeenCalledWith({
      type: "answer",
      sdp: "answer",
    });
    expect(tx.sender.replaceTrack).toHaveBeenCalledWith(video);
    await live.share(null);
    expect(tx.sender.replaceTrack).toHaveBeenLastCalledWith(null);
    live.setFrequency("Gentle");
    expect(JSON.parse(dc.send.mock.lastCall![0])).toMatchObject({
      type: "session.instructions.append",
      delegation_id: null,
    });
    const closing = live.close();
    expect(audio.enabled).toBe(false);
    expect(dc.send).toHaveBeenLastCalledWith(
      JSON.stringify({ type: "session.close" }),
    );
    expect(pc.close).not.toHaveBeenCalled();
    emit({ type: "session.closed", usage: { seconds: 32 } });
    await closing;
    await live.close();
    expect(live.finalUsageSeconds).toBe(32);
    expect(pc.close).toHaveBeenCalledOnce();
    expect(dc.close).toHaveBeenCalledOnce();
    expect(fail).not.toHaveBeenCalled();
  });

  it("preserves overlapping transcript fragments and separates backend work from speech", async () => {
    const { live, emit, text, thinking, fail, mic, pc } = setup();
    await live.start(settings, mic, null);
    emit({
      type: "session.input_transcript.delta",
      delta: " Hi",
      start_ms: 100,
      end_ms: 250,
    });
    emit({
      type: "session.output_transcript.delta",
      delta: "はい",
      start_ms: 120,
      end_ms: 450,
    });
    expect(text.mock.calls).toEqual([
      ["user", " Hi", 100, 250],
      ["ai", "はい", 120, 450],
    ]);
    emit({
      type: "session.delegation.created",
      delegation: { target: "responses", id: "one" },
    });
    emit({
      type: "response.event",
      delegation_id: "one",
      event: { type: "response.completed" },
    });
    expect(thinking.mock.calls).toEqual([[true], [false]]);
    emit({ type: "session.closed", reason: "expired" });
    expect(fail).toHaveBeenCalledOnce();
    expect(pc.close).toHaveBeenCalledOnce();
  });

  it("does not retry a billed handshake or leak the upstream body", async () => {
    const { live, post, pc, mic } = setup();
    post.mockResolvedValueOnce(new Response("sensitive", { status: 429 }));
    await expect(live.start(settings, mic, null)).rejects.toThrow("利用上限");
    expect(post).toHaveBeenCalledOnce();
    expect(pc.close).toHaveBeenCalledOnce();
  });

  it("does not claim finalization if the channel closes before session.closed", async () => {
    const { live, pc, dc, mic, fail } = setup();
    await live.start(settings, mic, null);
    const closing = live.close();
    dc.dispatchEvent(new Event("close"));
    await closing;
    expect(live.finalized).toBe(false);
    expect(pc.close).toHaveBeenCalledOnce();
    expect(fail).not.toHaveBeenCalled();
  });

  it("closes gracefully on an API error and reports a sanitized message", async () => {
    const { live, pc, dc, mic, fail, emit } = setup();
    await live.start(settings, mic, null);
    emit({ type: "error", error: { message: "sensitive" } });
    expect(fail).toHaveBeenCalledOnce();
    expect(fail.mock.calls[0][0]).not.toContain("sensitive");
    expect(dc.send).toHaveBeenCalledWith(
      JSON.stringify({ type: "session.close" }),
    );
    emit({ type: "session.closed" });
    await live.close();
    expect(pc.close).toHaveBeenCalledOnce();
  });

  it("rejects unsupported codecs before opening a paid session", async () => {
    const { live, post, pc, mic } = setup();
    pc.localDescription.sdp = "v=0";
    await expect(live.start(settings, mic, null)).rejects.toThrow("H.264");
    expect(post).not.toHaveBeenCalled();
    expect(pc.close).toHaveBeenCalledOnce();
  });
});

describe("session endpoint", () => {
  function request(extra = {}, authorized = true) {
    const origin = "https://coach.example";
    const password = crypto.randomUUID();
    vi.stubEnv("COACH_PASSWORD", password);
    vi.stubEnv("COACH_MODE", "live");
    vi.stubEnv("OPENAI_API_KEY", "test-only");
    const body = JSON.stringify({
      sdp: "v=0\r\nm=audio 9\r\nm=video 9\r\na=rtpmap:100 H264/90000",
      settings,
      ...extra,
    });
    return new Request(origin + "/api/session", {
      method: "POST",
      body,
      headers: {
        "Content-Type": "application/json",
        "Content-Length": String(Buffer.byteLength(body)),
        origin,
        authorization: authorized ? "Basic " + btoa("coach:" + password) : "",
      },
    });
  }

  it("denies unauthenticated callers and model overrides before outbound requests", async () => {
    const post = vi.fn();
    vi.stubGlobal("fetch", post);
    expect((await POST(request({}, false))).status).toBe(403);
    expect((await POST(request({ session: { model: "other" } }))).status).toBe(
      400,
    );
    expect(post).not.toHaveBeenCalled();
  });

  it("returns only validated WebRTC fields and never forwards upstream errors", async () => {
    const answer = {
      session: { id: "live_test" },
      transport: { type: "webrtc", sdp: "answer" },
    };
    const post = vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ ...answer, unexpected: "sensitive" }),
      )
      .mockResolvedValueOnce(new Response("sensitive", { status: 401 }));
    vi.stubGlobal("fetch", post);
    const response = await POST(request());
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual(answer);
    const [url, options] = post.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/live/sessions");
    expect(JSON.parse(options.body)).toMatchObject({
      session: { model: "gpt-live-1.2", store: false },
      transport: { type: "webrtc" },
    });
    const denied = await POST(request());
    expect(denied.status).toBe(502);
    expect(await denied.text()).toBe("");
  });
});
