import type { Settings } from "./model";
import { frequencyInstruction } from "./prompt";

function until(
  target: EventTarget,
  event: string,
  ready: () => boolean,
  signal: AbortSignal,
) {
  return new Promise<void>((resolve, reject) => {
    function check() {
      if (!signal.aborted && !ready()) return;
      target.removeEventListener(event, check);
      signal.removeEventListener("abort", check);
      if (signal.aborted) reject(signal.reason);
      else resolve();
    }
    target.addEventListener(event, check);
    signal.addEventListener("abort", check);
    check();
  });
}

// One instance per rehearsal. The caller owns local tracks and the audio player.
export class Live {
  private peer?: RTCPeerConnection;
  private events?: RTCDataChannel;
  private video?: RTCRtpTransceiver;
  private abort = new AbortController();
  private ready = false;
  private closing?: Promise<void>;
  private ended = false;
  private disconnected = new AbortController();
  private jobs = new Set<string>();
  private lostTimer?: ReturnType<typeof setTimeout>;
  finalUsageSeconds?: number;
  finalized = false;

  constructor(
    private onText: (
      role: "user" | "ai",
      delta: string,
      startMs: number,
      endMs: number,
    ) => void,
    private onAudio: (stream: MediaStream) => void,
    private onFailure: (message: string) => void,
    private onThinking: (active: boolean) => void,
  ) {}

  async start(
    settings: Settings,
    mic: MediaStream,
    screen: MediaStream | null,
  ) {
    if (this.peer || this.closing)
      throw new Error("新しいセッションを作成してください。");
    const pc = (this.peer = new RTCPeerConnection());
    const signal = AbortSignal.any([
      this.abort.signal,
      AbortSignal.timeout(35000),
    ]);
    try {
      const audio = mic.getAudioTracks()[0];
      if (!audio || audio.readyState === "ended")
        throw new Error("マイクを再接続してください。");
      pc.addTrack(audio, mic);
      this.video = pc.addTransceiver("video", { direction: "sendonly" });
      pc.ontrack = ({ track, streams }) => {
        if (track.kind === "audio" && !this.closing)
          this.onAudio(streams[0] ?? new MediaStream([track]));
      };
      pc.onconnectionstatechange = () => {
        clearTimeout(this.lostTimer);
        if (pc.connectionState === "failed") this.fail();
        if (pc.connectionState === "disconnected")
          this.lostTimer = setTimeout(() => this.fail(), 8000);
      };
      const dc = (this.events = pc.createDataChannel("oai-events"));
      dc.addEventListener("message", ({ data }) => this.receive(data));
      dc.addEventListener("close", () => {
        this.disconnected.abort();
        this.fail();
      });
      dc.addEventListener("error", () => this.fail());

      await pc.setLocalDescription(await pc.createOffer());
      await until(
        pc,
        "icegatheringstatechange",
        () => pc.iceGatheringState === "complete",
        AbortSignal.any([signal, AbortSignal.timeout(10000)]),
      );
      const sdp = pc.localDescription?.sdp;
      if (!sdp || !/H264\/90000/i.test(sdp))
        throw new Error("H.264 対応ブラウザで開いてください。");
      const response = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sdp, settings }),
        signal,
      });
      if (!response.ok) {
        const errors: Record<number, string> = {
          403: "接続元またはアクセス権限を確認してください。",
          429: "利用上限に達しました。時間をおいて再試行してください。",
          503: "サーバーの Live API 設定を確認してください。",
        };
        throw new Error(
          errors[response.status] ??
            "Live API に接続できません。モデルの利用権限と設定を確認してください。",
        );
      }
      const answer = await response.json();
      await pc.setRemoteDescription({
        type: "answer",
        sdp: answer.transport.sdp,
      });
      // HTTP already starts the session. Do not send a session.start command.
      await until(dc, "message", () => this.ready, signal);
      if (this.video.currentDirection !== "sendonly")
        throw new Error("映像の接続に失敗しました。");
      if (screen) await this.share(screen);
      signal.throwIfAborted();
    } catch (error) {
      await this.close();
      if (error instanceof DOMException && error.name === "TimeoutError")
        throw new Error("接続がタイムアウトしました。");
      throw error;
    }
  }

  async share(screen: MediaStream | null) {
    if (!this.ready || !this.video || this.closing) return;
    const track = screen?.getVideoTracks()[0] ?? null;
    if (screen && track?.readyState !== "live")
      throw new Error("画面共有が終了しました。");
    await this.video.sender.replaceTrack(track);
    this.instruct(
      track
        ? "共有を開始。現在の画面については新しい映像を使う。変更は読み上げない。"
        : "共有を停止。以前の映像は過去の資料として扱い、現在の画面は見えない。変更は読み上げない。",
    );
  }

  setFrequency(frequency: string) {
    // speech_eagerness is immutable. Only steer the policy mid-call.
    this.instruct(frequencyInstruction(frequency));
  }

  private instruct(content: string) {
    if (!this.ready || this.closing || this.events?.readyState !== "open")
      return;
    this.events.send(
      JSON.stringify({
        type: "session.instructions.append",
        event_id: crypto.randomUUID(),
        delegation_id: null,
        content,
      }),
    );
  }

  private receive(data: string) {
    if (this.ended) return;
    try {
      const e = JSON.parse(data);
      switch (e.type) {
        case "session.started":
          this.ready = true;
          break;
        case "session.input_transcript.delta":
        case "session.output_transcript.delta":
          if (
            typeof e.delta === "string" &&
            Number.isFinite(e.start_ms) &&
            Number.isFinite(e.end_ms)
          ) {
            this.onText(
              e.type === "session.input_transcript.delta" ? "user" : "ai",
              e.delta,
              e.start_ms,
              e.end_ms,
            );
          }
          break;
        case "session.delegation.created":
          if (e.delegation.target === "responses") {
            this.jobs.add(e.delegation.id);
            this.onThinking(true);
          } else if (!this.closing) {
            this.events?.send(
              JSON.stringify({
                type: "session.thinking.append",
                event_id: crypto.randomUUID(),
                delegation_id: e.delegation.id,
                content:
                  "The backend is disabled. Continue coaching without external assistance.",
              }),
            );
          }
          break;
        case "response.event":
          if (
            [
              "response.completed",
              "response.failed",
              "response.incomplete",
            ].includes(e.event.type)
          ) {
            this.jobs.delete(e.delegation_id);
            this.onThinking(this.jobs.size > 0);
          }
          break;
        case "session.closed":
          this.finalized = true;
          this.finalUsageSeconds = e.usage?.seconds;
          this.fail("Live セッションが終了しました。");
          break;
        case "error":
          this.fail(
            "Live API がリクエストを拒否しました。設定を確認してください。",
          );
      }
    } catch {
      this.fail("Live イベントの処理に失敗しました。");
    }
  }

  private fail(message = "Live 接続が切断されました。") {
    if (this.ended || this.closing) return;
    this.abort.abort(new Error(message));
    void this.close();
    if (this.ready) this.onFailure(message);
  }

  close(): Promise<void> {
    return (this.closing ??= this.finish());
  }

  private async finish() {
    this.abort.abort();
    clearTimeout(this.lostTimer);
    const dc = this.events;
    try {
      if (
        !this.finalized &&
        this.ready &&
        dc?.readyState === "open" &&
        !this.disconnected.signal.aborted
      ) {
        this.peer?.getSenders().forEach(({ track }) => {
          if (track) track.enabled = false;
        });
        dc.send(JSON.stringify({ type: "session.close" }));
        await until(
          dc,
          "message",
          () => this.finalized,
          AbortSignal.any([
            this.disconnected.signal,
            AbortSignal.timeout(15000),
          ]),
        );
      }
    } catch {
      // Keep finalized=false when the final usage report could not be received.
    } finally {
      this.ended = true;
      dc?.close();
      if (this.peer) {
        this.peer.onconnectionstatechange = null;
        this.peer.getReceivers().forEach(({ track }) => track.stop());
        this.peer.close();
      }
    }
  }
}
