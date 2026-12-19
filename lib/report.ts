import { z } from "zod";
import type { Line, Metrics, Settings } from "./model";

export const axes = [
  "論理性",
  "説得力",
  "資料との整合性",
  "わかりやすさ",
  "話し方",
  "時間配分",
] as const;
export const advice = ["良かった点", "改善すべき点", "次回の練習課題"] as const;
const rating = z
  .strictObject({
    score: z.number().int().min(0).max(100),
    reason: z.string(),
    quote: z.string(),
  })
  .nullable();

export const evaluationSchema = z.strictObject({
  論理性: rating,
  説得力: rating,
  資料との整合性: rating,
  わかりやすさ: rating,
  話し方: rating,
  良かった点: z.string().nullable(),
  改善すべき点: z.string().nullable(),
  次回の練習課題: z.string().nullable(),
});
export type Review = z.infer<typeof evaluationSchema> & {
  時間配分: z.infer<typeof rating>;
};

export function clock(seconds: number) {
  const s = Math.round(Math.abs(seconds));
  return [Math.floor(s / 60), s % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
}

export function diff(seconds: number, minutes: number) {
  const d = Math.round(seconds) - minutes * 60;
  return d === 0 ? "目標どおり" : (d < 0 ? "−" : "+") + clock(d);
}

export function withEvidence(
  data: z.infer<typeof evaluationSchema>,
  lines: Line[],
  seconds: number,
  minutes: number,
): Review {
  const goal = minutes * 60;
  const result: Review = { ...data, 時間配分: null };
  for (const axis of axes) {
    const item = result[axis];
    if (!item) continue;
    const role = axis === "資料との整合性" ? "ai" : "user";
    if (
      !item.reason.trim() ||
      !item.quote.trim() ||
      !lines.some(
        (line) => line.role === role && line.text.includes(item.quote),
      )
    ) {
      result[axis] = null;
    }
  }
  if (
    seconds > 0 &&
    goal > 0 &&
    lines.some((l) => l.role === "user" && l.text.trim())
  ) {
    result["時間配分"] = {
      score: Math.max(
        0,
        Math.round(100 * (1 - Math.abs(seconds - goal) / goal)),
      ),
      quote: "",
      reason:
        "目標 " +
        clock(goal) +
        " に対し " +
        clock(seconds) +
        "。目標からのずれの割合を100点から減点。",
    };
  }
  return result;
}

export function total(review: Review | null) {
  if (!review) return null;
  const scores = axes.flatMap((a) => review[a]?.score ?? []);
  return scores.length >= 2
    ? Math.round(scores.reduce((sum, s) => sum + s, 0) / scores.length)
    : null;
}
export const sample: Review = {
  論理性: {
    score: 88,
    reason: "課題から解決策、導入効果へ順序よく展開できています。",
    quote: "",
  },
  説得力: {
    score: 85,
    reason: "削減率とともに、比較した期間を示しましょう。",
    quote: "",
  },
  資料との整合性: {
    score: 72,
    reason: "前年比の言い間違いに気づき、すぐに訂正できました。",
    quote: "",
  },
  わかりやすさ: {
    score: 92,
    reason: "顧客にとってのメリットが一文で伝わります。",
    quote: "",
  },
  話し方: {
    score: 80,
    reason: "重要な数字の前に、一呼吸置く余裕を持ちましょう。",
    quote: "",
  },
  時間配分: {
    score: 87,
    reason: "結論を話す時間をもう少し確保しましょう。",
    quote: "",
  },
  良かった点:
    "市場の課題を具体的に示し、サービス導入後の変化を数字で説明できました。",
  改善すべき点:
    "前年比と成長率は混同しやすい指標です。スライドの数字と単位をセットで確認しましょう。",
  次回の練習課題:
    "売上実績のページをもう一度。前年と今年の金額を示し、一拍置いてから前年比を伝えましょう。",
};
export interface ReportData {
  settings: Settings;
  lines: Line[];
  metrics: Metrics;
  mock: boolean;
}
const escapeMd = (raw: string) =>
  raw.replace(/[\r\n]+/g, " ").replace(/[\\*_#\[\]<>()!~|\x60]/g, "\\$&");

export function markdown(
  { settings, lines, metrics, mock }: ReportData,
  review: Review | null,
) {
  const { seconds, speech, silence, speed, fillers } = metrics;
  const feedback = lines.filter((l) => l.role === "ai");
  const line = (l: Line) =>
    "- " +
    clock(l.at) +
    " " +
    (l.role === "ai" ? "AI" : "発表者") +
    "　" +
    escapeMd(l.text);
  return [
    "# 振り返りレポート　" + escapeMd(settings.title),
    mock ? "**モックモード・評価は架空のサンプルです**" : "AI評価と実測データ",
    "## セッション記録",
    "- 発表時間 " +
      clock(seconds) +
      "（目標 " +
      clock(settings.minutes * 60) +
      "、" +
      diff(seconds, settings.minutes) +
      "）",
    "- フィードバック " + feedback.length + "件",
    "- 発話時間（推定） " + (speech === null ? "—" : clock(speech)),
    "- 無音時間（推定） " + (silence === null ? "—" : clock(silence)),
    "- 発話速度 " + (speed === null ? "—" : speed + " 字/分"),
    "- フィラー候補 " + (fillers === null ? "—" : fillers + " 回"),
    "## 総合スコア " + (total(review) ?? "評価対象外"),
    ...axes.map((a) => {
      const item = review?.[a];
      return (
        "- " +
        a +
        "　" +
        (item
          ? item.score +
            "/100　" +
            escapeMd(item.reason) +
            (item.quote ? "「" + escapeMd(item.quote) + "」" : "")
          : "評価対象外")
      );
    }),
    ...advice.map(
      (a) => "## " + a + "\n" + escapeMd(review?.[a] || "評価対象外"),
    ),
    "## フィードバックのタイムライン",
    ...feedback.map(line),
    "## 会話の文字起こし",
    ...lines.map(line),
  ].join("\n\n");
}
