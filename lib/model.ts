import { z } from "zod";
export const coaches = [
  "Standard Coach",
  "Executive",
  "Consultant",
  "Customer",
  "Strict Coach",
] as const;
export const modes = ["Silent", "Gentle", "Standard", "Intensive"] as const;
export const settingsSchema = z.object({
  title: z.string().trim().min(1).max(100),
  purpose: z.string().max(200),
  audience: z.string().max(120),
  minutes: z.number().int().min(1).max(30),
  coach: z.enum(coaches),
  frequency: z.enum(modes),
  language: z.enum(["日本語", "English"]),
});
export type Settings = z.infer<typeof settingsSchema>;
export const initial: Settings = {
  title: "生成AIを活用した業務効率化SaaSの事業計画",
  purpose: "事業計画の提案",
  audience: "経営層",
  minutes: 10,
  coach: "Standard Coach",
  frequency: "Standard",
  language: "日本語",
};
export type Line = { role: "user" | "ai"; text: string; at: number };
export type Metrics = {
  seconds: number;
  speech: number | null;
  silence: number | null;
  speed: number | null;
  fillers: number | null;
};
export function clock(n: number) {
  return [Math.floor(n / 60), Math.floor(n % 60)]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
}
export function stats(
  lines: Line[],
  seconds: number,
  speech: number | null,
  silence: number | null,
): Metrics {
  const text = lines
    .filter((l) => l.role === "user")
    .map((l) => l.text)
    .join(" ");
  const fillers = text
    ? Array.from(
        text.matchAll(
          /え[ーえ]+(?:っ?と)?|(?:^|[、。\s])(?:あの[ーぉ]?|その[ーぉ]?|まあ|なんか|というか)(?=[、。\s]|$)/gu,
        ),
      ).length
    : null;
  const count = Array.from(text.replace(/[\p{P}\s]/gu, "")).length;
  return {
    seconds,
    speech,
    silence,
    speed:
      count && speech && speech >= 3 ? Math.round((count * 60) / speech) : null,
    fillers,
  };
}
export class Transcript {
  lines: Line[] = [];
  private end = { ai: -Infinity, user: -Infinity };
  append(role: Line["role"], delta: string, start: number, end: number) {
    const last = this.lines.findLast((l) => l.role === role);
    if (
      last &&
      start - this.end[role] < 1500 &&
      start >= last.at * 1000 &&
      last.text.length < 500
    )
      last.text += delta;
    else this.lines.push({ role, text: delta, at: Math.floor(start / 1000) });
    this.end[role] = end;
    return this.lines.slice().sort((a, b) => a.at - b.at);
  }
}
export function stop(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}
