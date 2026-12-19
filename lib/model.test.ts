import { it, expect, vi } from "vitest";
import {
  stats,
  clock,
  settingsSchema,
  initial,
  Transcript,
  stop,
} from "./model";
it("計時と時間上限", () => {
  expect(clock(605)).toBe("10:05");
  expect(settingsSchema.safeParse({ ...initial, minutes: 31 }).success).toBe(
    false,
  );
  expect(settingsSchema.safeParse({ ...initial, title: " " }).success).toBe(
    false,
  );
});
it("速度と測定不能", () => {
  expect(stats([], 0, null, null).speed).toBeNull();
  expect(
    stats([{ role: "user", text: "営業です。", at: 1 }], 10, 4, 6).speed,
  ).toBe(60);
});
it("単独のフィラーのみ", () => {
  expect(
    stats(
      [
        {
          role: "user",
          text: "えーっと、あの、そのため、あの会社、まあ、売上です。",
          at: 1,
        },
      ],
      5,
      4,
      1,
    ).fillers,
  ).toBe(3);
});
it("同時発話と介入の分割", () => {
  const t = new Transcript();
  t.append("ai", "A", 0, 100);
  t.append("user", "こんにちは", 1, 80);
  t.append("ai", " B", 110, 160);
  expect(t.append("ai", "C", 2000, 2300).map((l) => l.text)).toEqual([
    "A B",
    "こんにちは",
    "C",
  ]);
});
it("全トラック終了", () => {
  const end = vi.fn();
  stop({
    getTracks: () => [{ stop: end }, { stop: end }],
  } as unknown as MediaStream);
  expect(end).toHaveBeenCalledTimes(2);
});
