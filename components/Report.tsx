"use client";

import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Download,
  RotateCcw,
  Target,
  MessagesSquare,
  Timer,
  Sparkles,
} from "lucide-react";
import {
  advice,
  axes,
  clock,
  diff,
  markdown,
  sample,
  total,
  type ReportData,
  type Review,
} from "@/lib/report";
import s from "./Report.module.css";

export default function Report({
  settings,
  lines,
  metrics,
  mock,
  onReset,
}: ReportData & { onReset: () => void }) {
  const [review, setReview] = useState<Review | null>(mock ? sample : null);
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [all, setAll] = useState(false);
  const hasSpeech = lines.some((l) => l.role === "user" && l.text.trim());
  const loading = !review && !failed && hasSpeech;
  const payload = JSON.stringify({ settings, lines, metrics });
  useEffect(() => {
    if (mock || !hasSpeech) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch("/api/report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: payload,
          signal: abort.signal,
        });
        if (!res.ok) throw new Error();
        setReview(await res.json());
      } catch {
        if (!abort.signal.aborted) setFailed(true);
      }
    }, 100);
    return () => {
      clearTimeout(timer);
      abort.abort();
    };
  }, [payload, mock, retry, hasSpeech]);
  const feedback = lines.filter((l) => l.role === "ai");
  const visible = all ? lines : feedback;
  const score = total(review);
  function save() {
    const url = URL.createObjectURL(
      new Blob([markdown({ settings, lines, metrics, mock }, review)], {
        type: "text/markdown;charset=utf-8",
      }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "presentation-report" + (mock ? "-mock" : "") + ".md";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
  const icons = [CheckCircle2, ArrowUpRight, Target];
  return (
    <main className={s.report}>
      <div className={s.top}>
        <div>
          <h1>振り返りレポート</h1>
          <p>
            {settings.title}　·　{settings.coach}
          </p>
        </div>
        <div className={s.actions}>
          <button disabled={loading} onClick={save}>
            <Download size={16} />
            Markdown 保存
          </button>
          <button className={s.primary} onClick={onReset}>
            <RotateCcw size={16} />
            もう一度練習
          </button>
        </div>
      </div>
      <section className={s.summary}>
        <div className={s.score}>
          <div
            className={s.ring}
            style={{
              background:
                "conic-gradient(#315efb " + (score ?? 0) + "%, #e7edfb 0)",
            }}
          >
            <strong>{score ?? "—"}</strong>
          </div>
          <div>
            総合スコア
            <small>
              {mock
                ? "モック・評価サンプル"
                : score === null
                  ? "評価可能な項目が2つ必要"
                  : "対象項目の平均 / 100点"}
            </small>
          </div>
        </div>
        <div>
          <span>
            <Timer />
            発表時間
          </span>
          <b>{clock(metrics.seconds)}</b>
          <small>
            目標 {clock(settings.minutes * 60)}　
            {diff(metrics.seconds, settings.minutes)}
          </small>
        </div>
        <div>
          <span>
            <MessagesSquare />
            フィードバック
          </span>
          <b>
            {feedback.length} <em>件</em>
          </b>
          <small>AI コーチの発言数</small>
        </div>
        <div>
          <span>
            <Sparkles />
            発話速度
          </span>
          <b>
            {metrics.speed ?? "—"} <em>字/分</em>
          </b>
          <small>フィラー候補 {metrics.fillers ?? "—"} 回</small>
        </div>
      </section>
      {!review && (
        <div className={s.notice} role="status">
          {loading
            ? "文字起こしをもとに評価を作成しています…"
            : failed
              ? "AI 評価を取得できませんでした。セッション記録は保存できます。"
              : "発表者の文字起こしがないため、評価対象外です。"}
          {failed && (
            <button
              onClick={() => {
                setFailed(false);
                setRetry((n) => n + 1);
              }}
            >
              再試行
              <ArrowRight size={14} />
            </button>
          )}
        </div>
      )}
      <div className={s.grid}>
        <section>
          <h2>項目別評価</h2>
          {axes.map((a) => {
            const item = review?.[a];
            return (
              <div className={s.row} key={a}>
                <div>
                  {a}
                  <div className={s.track}>
                    <div style={{ width: (item?.score ?? 0) + "%" }} />
                  </div>
                  <b>{item?.score ?? "—"}</b>
                </div>
                <p>
                  {item?.reason ?? (loading ? "評価中" : "評価対象外")}
                  {item?.quote && <>「{item.quote}」</>}
                </p>
              </div>
            );
          })}
        </section>
        <section>
          <h2>コーチからのアドバイス</h2>
          {advice.map((a, i) => {
            const Icon = icons[i];
            return (
              <div key={a} className={s.tip}>
                <h3>
                  <Icon size={18} />
                  {a}
                </h3>
                <p>{review?.[a] ?? (loading ? "評価中" : "評価対象外")}</p>
              </div>
            );
          })}
        </section>
      </div>
      <section className={s.log}>
        <div className={s.top}>
          <div className={s.actions}>
            <button aria-pressed={!all} onClick={() => setAll(false)}>
              フィードバック
            </button>
            <button aria-pressed={all} onClick={() => setAll(true)}>
              文字起こし
            </button>
          </div>
          <p>
            発話 {metrics.speech === null ? "—" : clock(metrics.speech)}　無音{" "}
            {metrics.silence === null ? "—" : clock(metrics.silence)}（推定）
          </p>
        </div>
        {!visible.length && <p>記録はありません。</p>}
        {visible.map((line, i) => (
          <div key={i}>
            <time>{clock(line.at)}</time>
            <strong>{line.role === "ai" ? "AI コーチ" : "あなた"}</strong>
            {line.text}
          </div>
        ))}
      </section>
    </main>
  );
}
