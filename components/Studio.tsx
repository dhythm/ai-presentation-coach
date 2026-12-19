"use client";
import { useState, useEffect, useRef, useEffectEvent } from "react";
import {
  AudioLines,
  Mic,
  MicOff,
  MonitorUp,
  MonitorOff,
  Volume2,
  VolumeX,
  Play,
  Square,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  CircleHelp,
  X,
  Clock3,
  Languages,
  SlidersHorizontal,
  Signal,
  ShieldCheck,
  Presentation,
  Activity,
  Maximize2,
  MessagesSquare,
  Sparkles,
  Settings2,
  Timer,
} from "lucide-react";
import { Dialog } from "radix-ui";
import { motion } from "motion/react";
import { Button } from "./ui/button";
import Deck from "./Deck";
import Report from "./Report";
import Orb from "./Orb";
import { Live } from "@/lib/live";
import { Meter } from "@/lib/media";
import {
  type Settings,
  type Line,
  clock,
  coaches,
  modes,
  initial,
  settingsSchema,
  stats,
  Transcript,
  stop,
} from "@/lib/model";

const labels = ["なし", "控えめ", "標準", "積極的"];
const descriptions = [
  "内容と話し方をバランスよくチェック",
  "意思決定と投資対効果を重視",
  "論理構成とデータの整合性を重視",
  "顧客のメリットと導入リスクを重視",
  "曖昧な表現や論理の飛躍を厳しく指摘",
];
const examples = [
  [
    "本日は生成AIを活用した業務効率化サービスについてご説明します。",
    "冒頭で、誰のどんな課題を解決するのかを一言で伝えてみましょう。",
  ],
  [
    "えーっと、営業の現場では、えーっと、準備に時間がかかります。",
    "「えーっと」の代わりに、一呼吸置くと聞き取りやすくなります。",
  ],
  [
    "弊社のサービスなら圧倒的なコスト削減が可能です。",
    "削減できる時間を数字で示すと、導入効果が伝わります。",
  ],
  [
    "提案書の作成時間を42%削減しました。",
    "比較した期間も添えると、数字の説得力が増しますね。",
  ],
  [
    "今年度の売上高は13億円、前年比150%と大きく成長しています。",
    "スライドの前年比は130%です。いまの「150%」を訂正しましょう。",
  ],
  [
    "ここまでで何か質問はありますか？",
    "全社展開への投資は、どれくらいの期間で回収できる見込みですか？",
  ],
];
function Video({ stream }: { stream: MediaStream }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.srcObject = stream;
    return () => {
      el.srcObject = null;
    };
  }, [stream]);
  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      className="size-full object-contain bg-slate-950"
    />
  );
}
function Modal({
  title,
  trigger,
  children,
}: {
  title: string;
  trigger: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Dialog.Root>
      <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-slate-950/25 z-40" />
        <Dialog.Content aria-describedby={undefined} className="modal">
          <div className="row">
            <Dialog.Title className="text-lg font-bold">{title}</Dialog.Title>
            <Dialog.Close aria-label="閉じる">
              <X />
            </Dialog.Close>
          </div>
          {children}
          <Dialog.Close asChild>
            <Button>閉じる</Button>
          </Dialog.Close>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
type Phase = "setup" | "connecting" | "active" | "closing" | "report";
export default function Studio({ mock }: { mock: boolean }) {
  const [phase, setPhase] = useState<Phase>("setup");
  const [config, set] = useState(initial);
  const [index, page] = useState(0);
  const [devices, list] = useState<MediaDeviceInfo[]>([]);
  const [device, choose] = useState("");
  const [testing, test] = useState(false);
  const [screen, show] = useState<MediaStream | null>(null);
  const [muted, mute] = useState(false),
    [quiet, hush] = useState(false);
  const [seconds, time] = useState(0),
    [lines, write] = useState<Line[]>([]);
  const [error, warn] = useState(""),
    [thinking, think] = useState(false);
  const [level, levels] = useState({ mic: 0, speaker: 0 });
  const [tab, view] = useState(0);
  const mic = useRef<MediaStream | null>(null),
    display = useRef<MediaStream | null>(null),
    audio = useRef<HTMLAudioElement>(null);
  const client = useRef<Live | null>(null),
    meter = useRef<Meter | null>(null),
    transcript = useRef(new Transcript());
  const voiceUntil = useRef(0),
    begin = useRef(0),
    sample = useRef({ at: 0, step: 0 }),
    ending = useRef(false),
    generation = useRef(0),
    sharing = useRef(0);
  const [duration, timing] = useState<{
    speech: number | null;
    silence: number | null;
  }>({ speech: null, silence: null });
  const active = phase === "active",
    setup = phase === "setup" || phase === "connecting",
    busy = phase === "connecting" || phase === "closing";
  const silent = config.frequency === "Silent";
  const feedback = lines.filter((l) => l.role === "ai");
  const metrics = stats(lines, seconds, duration.speech, duration.silence);
  const speaking = level.speaker > 0.025;
  const lastUser = lines.findLast((l) => l.role === "user");
  const coachIndex = coaches.indexOf(config.coach);
  const history = useRef<HTMLDivElement>(null);
  function patch(change: Partial<Settings>) {
    set({ ...config, ...change });
  }
  useEffect(() => {
    if (history.current)
      history.current.scrollTop = history.current.scrollHeight;
  }, [lines, tab]);
  useEffect(() => {
    const media = navigator.mediaDevices;
    const update = () =>
      media
        ?.enumerateDevices?.()
        .then((d) =>
          list(
            d.filter(
              (i) =>
                i.kind === "audioinput" &&
                i.deviceId &&
                i.deviceId !== "default",
            ),
          ),
        )
        .catch(() => {});
    update();
    media?.addEventListener("devicechange", update);
    const leave = () => {
      sharing.current++;
      generation.current++;
      stop(mic.current);
      stop(display.current);
      meter.current?.close();
      meter.current = null;
      void client.current?.close();
    };
    window.addEventListener("pagehide", leave);
    return () => {
      leave();
      media?.removeEventListener("devicechange", update);
      window.removeEventListener("pagehide", leave);
    };
  }, []);
  function move(next: number) {
    page(Math.min(5, Math.max(0, next)));
    sample.current = { at: seconds, step: 0 };
  }
  const keys = useEffectEvent((e: KeyboardEvent) => {
    if (
      screen ||
      busy ||
      phase === "report" ||
      document.querySelector("[role=dialog]") ||
      (e.target as HTMLElement)?.matches("input,select,textarea")
    )
      return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft")
      move(index + (e.key === "ArrowRight" ? 1 : -1));
  });
  useEffect(() => {
    const key = (e: KeyboardEvent) => keys(e);
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  async function changeScreen() {
    warn("");
    if (display.current) {
      stop(display.current);
      display.current = null;
      show(null);
      await client.current
        ?.share(null)
        .catch(() => warn("画面共有の停止を確認できません。"));
      return;
    }
    const id = sharing.current;
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      if (sharing.current !== id || display.current) {
        stop(stream);
        return;
      }
      display.current = stream;
      show(stream);
      stream.getVideoTracks()[0].onended = () => {
        if (display.current === stream) void changeScreen();
      };
      await client.current?.share(stream);
    } catch {
      stop(display.current);
      display.current = null;
      show(null);
      warn(
        "画面を共有できませんでした。共有するタブを選択して再試行してください。",
      );
    }
  }
  function resetMic() {
    generation.current++;
    stop(mic.current);
    mic.current = null;
    meter.current?.close();
    meter.current = null;
    test(false);
    levels({ mic: 0, speaker: 0 });
  }
  async function getMic() {
    const id = ++generation.current;
    meter.current ??= new Meter();
    await meter.current.context.resume();
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        deviceId: device ? { exact: device } : undefined,
      },
    });
    if (id !== generation.current) {
      stop(stream);
      return false;
    }
    mic.current = stream;
    meter.current!.input = meter.current!.monitor(stream);
    stream.getAudioTracks()[0].onended = () => {
      warn("マイクが切断されました。");
      if (client.current) void finish();
      else resetMic();
    };
    list(
      (await navigator.mediaDevices.enumerateDevices()).filter(
        (i) => i.kind === "audioinput" && i.deviceId !== "default",
      ),
    );
    return true;
  }
  async function checkMic() {
    warn("");
    if (testing) {
      resetMic();
      return;
    }
    test(true);
    try {
      await getMic();
    } catch {
      resetMic();
      warn(
        "マイクにアクセスできません。ブラウザの権限設定を確認してください。",
      );
    }
  }
  async function start() {
    warn("");
    if (!settingsSchema.safeParse(config).success) {
      warn("プレゼンのタイトルを入力してください。");
      return;
    }
    if (!mock && !display.current) {
      warn("資料を別タブで開き、画面共有でそのタブを選択してください。");
      return;
    }
    sharing.current++;
    setPhase("connecting");
    transcript.current = new Transcript();
    write([]);
    time(0);
    timing({ speech: null, silence: null });
    view(0);
    mute(false);
    hush(false);
    think(false);
    ending.current = false;
    if (testing) resetMic();
    try {
      if (!mock) {
        if (!(await getMic())) {
          setPhase("setup");
          return;
        }
        const live = new Live(
          (...args) => write(transcript.current.append(...args)),
          (stream) => {
            const player = audio.current!;
            player.srcObject = stream;
            player.muted = silent;
            meter.current!.output = meter.current!.monitor(stream);
            void player.play().catch(() => {
              hush(true);
              warn("AI音声をオンにして再生を許可してください。");
            });
          },
          (message) => {
            warn(message);
            void finish();
          },
          think,
        );
        client.current = live;
        if (!display.current) throw new Error("画面共有が終了しました。");
        await live.start(config, mic.current!, display.current);
      }
      if (ending.current) return;
      sample.current = { at: 0, step: 0 };
      begin.current = performance.now();
      setPhase("active");
    } catch (e) {
      if (ending.current) return;
      warn(
        !mic.current
          ? "マイクにアクセスできません。権限を確認してください。"
          : e instanceof Error
            ? e.message
            : "接続に失敗しました。",
      );
      await client.current?.close();
      client.current = null;
      resetMic();
      setPhase("setup");
    }
  }
  async function finish() {
    if (ending.current) return;
    sharing.current++;
    ending.current = true;
    setPhase("closing");
    stop(display.current);
    display.current = null;
    show(null);
    resetMic();
    const live = client.current;
    if (audio.current) audio.current.srcObject = null;
    await live?.close();
    if (live && !live.finalized)
      warn("接続を終了しましたが、サーバーの最終確認を受信できませんでした。");
    client.current = null;
    setPhase("report");
  }
  const tick = useEffectEvent(() => {
    const t = active
      ? Math.floor((performance.now() - begin.current) / 1000)
      : 0;
    if (active) {
      time(t);
      if (t >= 1800) {
        void finish();
        return;
      }
    }
    const measure = meter.current;
    if (measure) {
      const sampled = measure.sample(active && !muted);
      if (sampled.speaker > 0.025) voiceUntil.current = performance.now() + 360;
      if (voiceUntil.current > performance.now())
        sampled.speaker = Math.max(0.04, sampled.speaker);
      levels(sampled);
      if (active)
        timing({
          speech: Math.round(measure.speech),
          silence: Math.round(measure.silence),
        });
    } else if (mock && active) {
      const item = sample.current,
        elapsed = t - item.at;
      const delay =
        config.frequency === "Intensive"
          ? 2
          : config.frequency === "Gentle"
            ? 6
            : 3;
      if (!muted && item.step === 0 && elapsed >= 1) {
        write(
          transcript.current.append(
            "user",
            examples[index][0],
            t * 1000,
            t * 1000,
          ),
        );
        item.step++;
      }
      if (item.step === 1 && elapsed >= delay && !silent) {
        write(
          transcript.current.append(
            "ai",
            examples[index][1],
            t * 1000,
            t * 1000,
          ),
        );
        item.step++;
        item.at = t;
      }
      think(item.step === 1 && !silent);
      levels({
        mic: muted ? 0 : 0.3 + Math.random() * 0.4,
        speaker:
          !silent && item.step === 2 && t - item.at < 5
            ? 0.25 + Math.random() * 0.65
            : 0,
      });
    }
  });
  useEffect(() => {
    if (active || testing) {
      const timer = setInterval(() => tick(), 100);
      return () => clearInterval(timer);
    }
  }, [active, testing]);
  const nav = !screen && (mock || setup) && (
    <div className="nav">
      <button
        aria-label="前のスライド"
        disabled={!index}
        onClick={() => move(index - 1)}
      >
        <ChevronLeft />
      </button>
      <span>
        {index + 1} <i>/</i> 6
      </span>
      <button
        aria-label="次のスライド"
        disabled={index === 5}
        onClick={() => move(index + 1)}
      >
        <ChevronRight />
      </button>
    </div>
  );
  const slide = (
    <div className="frame">
      {screen ? (
        <Video stream={screen} />
      ) : mock || setup ? (
        <Deck index={index} />
      ) : (
        <button className="center size-full" onClick={changeScreen}>
          <MonitorUp />
          画面共有を再開
        </button>
      )}
    </div>
  );
  const external = (
    <a
      href={"/slides?page=" + (index + 1)}
      target="_blank"
      rel="noopener"
      className="center link"
      aria-label="サンプル資料を別タブで開く"
    >
      <ExternalLink size={16} />
      別タブで開く
    </a>
  );
  const meterBar = (
    <span className="meter">
      {Array.from({ length: 15 }, (_, i) => (
        <i
          key={i}
          style={{ background: i < level.mic * 15 ? "#26bd90" : undefined }}
        />
      ))}
    </span>
  );
  const privacy = mock
    ? "モックモードでは音声・映像を外部に送信しません。"
    : "マイク音声・共有画面・設定・字幕・計測値をOpenAIに送信します。上限30分。";
  const status = speaking
    ? "発話中"
    : thinking
      ? "考え中"
      : silent
        ? "サイレント"
        : "聞き取り中";
  return (
    <>
      <audio ref={audio} autoPlay muted={quiet || silent} />
      <header className="mast">
        <div className="row">
          <div className="center min-w-0">
            <div className="brand">
              <span>
                <AudioLines size={24} strokeWidth={2.5} />
              </span>
              Pitchly
            </div>
            <span className="sub">
              {setup ? "AI Presentation Coach" : config.title}
            </span>
          </div>
          <div className="center shrink-0">
            {mock && (
              <span className="mock">
                <i />
                モックモード
              </span>
            )}
            {active && (
              <>
                <span className="live">
                  <i />
                  LIVE
                </span>
                <strong className="digits">
                  {clock(seconds)} <small>/ {clock(config.minutes * 60)}</small>
                </strong>
                <Signal
                  size={18}
                  color="#0aa67a"
                  aria-label={mock ? "シミュレーション" : "接続済み"}
                />
              </>
            )}
            <Modal
              title="Pitchly の使い方"
              trigger={
                <button aria-label="使い方" className="help">
                  <CircleHelp size={20} />
                </button>
              }
            >
              <p>
                1.
                サンプル資料は左右キーで移動できます。実際の練習では「別タブで開く」から資料を開き、「画面共有」で発表タブを選択します。
              </p>
              <p>
                2.
                目標時間とコーチを選び、練習を開始します。5枚目で前年比を150%と言ってみましょう。
              </p>
              <p>
                3. 終了後にレポートを保存できます。
                {mock
                  ? "モックの発話・助言・評価は固定例です。音声は再生されません。"
                  : "共有中は機密情報や通知の映り込みに注意してください。"}
              </p>
              <p>{privacy}</p>
            </Modal>
          </div>
        </div>
      </header>
      {error && (
        <div role="alert" className="alert">
          {error}
          <button onClick={() => warn("")} aria-label="通知を閉じる">
            <X size={18} />
          </button>
        </div>
      )}
      {phase === "report" ? (
        <Report
          settings={config}
          metrics={metrics}
          lines={lines}
          mock={mock}
          onReset={() => {
            setPhase("setup");
            warn("");
            page(0);
          }}
        />
      ) : setup ? (
        <main className="setup">
          <h1>セッション設定</h1>
          <div className="columns">
            <section className="preview">
              <div className="row">
                <h2>
                  <Presentation />
                  プレゼン資料
                </h2>
                {external}
              </div>
              {slide}
              <div className="row caption">
                <span className="center">
                  {screen ? "画面共有プレビュー" : "サンプル資料"}
                </span>
                {nav}
                <Button
                  variant="outline"
                  disabled={busy}
                  onClick={changeScreen}
                >
                  {screen ? <MonitorOff /> : <MonitorUp />}
                  {screen ? "共有を停止" : "画面共有"}
                </Button>
              </div>
              <div className="mic row">
                <label className="picker">
                  <Mic />
                  <span className="truncate">
                    {devices.find((d) => d.deviceId === device)?.label ||
                      "デフォルトのマイク"}
                  </span>
                  <ChevronDown size={15} />
                  <select
                    aria-label="マイク選択"
                    value={device}
                    disabled={busy}
                    onChange={(e) => {
                      resetMic();
                      choose(e.target.value);
                    }}
                  >
                    <option value="">デフォルトのマイク</option>
                    {devices.map((d, i) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label || "マイク " + (i + 1)}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="center">
                  {meterBar}
                  <Button disabled={busy} variant="outline" onClick={checkMic}>
                    {testing ? "テスト終了" : "マイクテスト"}
                  </Button>
                </div>
              </div>
            </section>
            <fieldset disabled={busy} className="form">
              <h2>
                <SlidersHorizontal />
                練習の設定
              </h2>
              <label>
                プレゼンタイトル
                <input
                  value={config.title}
                  maxLength={100}
                  onChange={(e) => patch({ title: e.target.value })}
                />
              </label>
              <div className="grid grid-cols-2 gap-4">
                <label>
                  目標時間
                  <span className="field">
                    <Clock3 />
                    <select
                      aria-label="目標時間"
                      value={config.minutes}
                      onChange={(e) => patch({ minutes: +e.target.value })}
                    >
                      {[1, 3, 5, 10, 15, 20, 30].map((t) => (
                        <option value={t} key={t}>
                          {t} 分
                        </option>
                      ))}
                    </select>
                    <ChevronDown />
                  </span>
                </label>
                <label>
                  使用言語
                  <span className="field">
                    <Languages />
                    <select
                      aria-label="使用言語"
                      value={config.language}
                      onChange={(e) =>
                        patch({
                          language: e.target.value as Settings["language"],
                        })
                      }
                    >
                      <option>日本語</option>
                      <option>English</option>
                    </select>
                    <ChevronDown />
                  </span>
                </label>
              </div>
              <label>
                AIコーチ
                <span className="coach picker">
                  <Orb />
                  <span>
                    <b>{config.coach}</b>
                    <small>{descriptions[coachIndex]}</small>
                  </span>
                  <ChevronDown />
                  <select
                    aria-label="AIコーチ"
                    value={config.coach}
                    onChange={(e) =>
                      patch({ coach: e.target.value as Settings["coach"] })
                    }
                  >
                    {coaches.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </span>
              </label>
              <div>
                フィードバック頻度
                <div className="segments">
                  {modes.map((m, i) => (
                    <button
                      key={m}
                      title={m}
                      aria-pressed={m === config.frequency}
                      onClick={() => patch({ frequency: m })}
                    >
                      {labels[i]}
                    </button>
                  ))}
                </div>
              </div>
              <Modal
                title="プレゼンの詳細設定"
                trigger={
                  <button className="row details">
                    <span className="center">
                      <Settings2 />
                      詳細設定
                    </span>
                    <span className="center">
                      目的・想定する聴衆
                      <ChevronRight size={16} />
                    </span>
                  </button>
                }
              >
                <label>
                  プレゼンの目的
                  <input
                    maxLength={200}
                    value={config.purpose}
                    onChange={(e) => patch({ purpose: e.target.value })}
                  />
                </label>
                <label>
                  想定する聴衆
                  <input
                    maxLength={120}
                    value={config.audience}
                    onChange={(e) => patch({ audience: e.target.value })}
                  />
                </label>
              </Modal>
              <div className="start">
                <Button className="w-full" size="lg" onClick={start}>
                  <Play size={18} fill="currentColor" />
                  {busy ? "接続中…" : "練習を開始"}
                </Button>
                <small className="center">
                  <ShieldCheck size={15} />
                  {privacy}
                </small>
              </div>
            </fieldset>
          </div>
        </main>
      ) : (
        <main className="practice">
          <div className="stage">
            <section className="viewer">
              <div className="row">
                <h2>
                  <Presentation />
                  {screen
                    ? "共有中の画面"
                    : mock
                      ? "サンプル資料"
                      : "画面共有を停止中"}
                </h2>
                {nav}
                <button
                  title="全画面表示"
                  onClick={(e) =>
                    e.currentTarget.parentElement?.nextElementSibling?.requestFullscreen()
                  }
                >
                  <Maximize2 size={18} />
                </button>
              </div>
              {slide}
              <div className="speaker-caption">
                <span>
                  <Mic size={16} />
                  あなた
                </span>
                <p>
                  {lastUser?.text.slice(-56) ||
                    "発表者の字幕がここに表示されます"}
                </p>
              </div>
              <div className="row progress-label">
                <span className="center">
                  <Timer size={17} />
                  {seconds > config.minutes * 60 ? "超過" : "残り"}{" "}
                  {clock(Math.abs(config.minutes * 60 - seconds))}
                </span>
                <div>
                  <div
                    style={{
                      width:
                        Math.min(100, seconds / (config.minutes * 0.6)) + "%",
                    }}
                  />
                </div>
              </div>
            </section>
            <aside>
              <div className={"hero " + (speaking ? "speaking" : "")}>
                <Orb
                  power={speaking ? level.speaker : level.mic * 0.48}
                  thinking={thinking}
                />
                <b>{config.coach}</b>
                <div className="center">
                  <AudioLines size={17} />
                  {status}
                </div>
              </div>
              <div className="tabs">
                {["フィードバック", "文字起こし"].map((t, i) => (
                  <button
                    aria-pressed={i === tab}
                    onClick={() => view(i)}
                    key={t}
                  >
                    {t}
                    {!i && <span>{feedback.length}</span>}
                  </button>
                ))}
              </div>
              <div className="history" aria-live="polite" ref={history}>
                {!(tab ? lines : feedback).length && (
                  <div className="empty">
                    <MessagesSquare />
                    {silent
                      ? "終了後に振り返りましょう"
                      : "プレゼンを始めてください"}
                  </div>
                )}
                {(tab ? lines : feedback).map((line, i) => (
                  <motion.article
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    key={i}
                    className={line.role}
                  >
                    <b>
                      {line.role === "ai" ? (
                        <>
                          <Sparkles />
                          AIコーチ
                        </>
                      ) : (
                        <>
                          <Mic />
                          あなた
                        </>
                      )}
                      <time>{clock(line.at)}</time>
                    </b>
                    {line.text}
                  </motion.article>
                ))}
              </div>
              <div className="performance">
                <h2>
                  <Activity />
                  パフォーマンス
                </h2>
                <div className="row">
                  {[
                    ["発話速度", metrics.speed, "字/分"],
                    ["フィラー", metrics.fillers, "回"],
                    ["発話時間", metrics.speech, "秒"],
                  ].map(([name, value, unit]) => (
                    <span key={name}>
                      {name}
                      <b>
                        {value ?? "—"} <small>{unit}</small>
                      </b>
                    </span>
                  ))}
                </div>
              </div>
            </aside>
          </div>
          <fieldset disabled={busy} className="bar">
            <Button
              variant="ghost"
              onClick={() => {
                mute(!muted);
                mic.current
                  ?.getAudioTracks()
                  .forEach((t) => (t.enabled = muted));
              }}
            >
              {muted ? <MicOff /> : <Mic />}マイク{muted ? "OFF" : "ON"}
              {meterBar}
            </Button>
            <Button variant="ghost" onClick={changeScreen}>
              {screen ? <MonitorOff /> : <MonitorUp />}
              {screen ? "共有停止" : "画面共有"}
            </Button>
            <Button
              variant="ghost"
              disabled={silent}
              onClick={() => {
                if (quiet && !mock)
                  void audio.current?.play().catch(() => {
                    hush(true);
                    warn("ブラウザの音声再生を許可してください。");
                  });
                hush(!quiet);
              }}
            >
              {quiet || silent ? <VolumeX /> : <Volume2 />}AI音声
              {quiet || silent ? "OFF" : "ON"}
            </Button>
            <label className="picker">
              <SlidersHorizontal />
              頻度：{labels[modes.indexOf(config.frequency)]}
              <ChevronDown size={14} />
              <select
                aria-label="フィードバック頻度"
                value={config.frequency}
                onChange={(e) => {
                  const frequency = e.target.value as Settings["frequency"];
                  client.current?.setFrequency(frequency);
                  patch({ frequency });
                }}
              >
                {modes.map((m, i) => (
                  <option value={m} key={m}>
                    {labels[i]}
                  </option>
                ))}
              </select>
            </label>
            <Button variant="destructive" onClick={finish}>
              <Square fill="currentColor" size={15} />
              {busy ? "終了中…" : "練習を終了"}
            </Button>
          </fieldset>
        </main>
      )}
    </>
  );
}
