import { describe, expect, it } from "vitest";
import { initial, stats } from "./model";
import {
  diff,
  evaluationSchema,
  markdown,
  sample,
  total,
  withEvidence,
} from "./report";

const blank = {
  論理性: null,
  説得力: null,
  資料との整合性: null,
  わかりやすさ: null,
  話し方: null,
  良かった点: null,
  改善すべき点: null,
  次回の練習課題: null,
};
const lines = [
  { role: "user" as const, text: "コストを半減できます。", at: 3 },
];
const evidence = {
  score: 80,
  quote: "コストを半減",
  reason: "結論が明確です。",
};

describe("report data", () => {
  it("requires exact evidence, checking slide comparisons against the coach", () => {
    const result = withEvidence(
      {
        ...blank,
        論理性: evidence,
        説得力: { ...evidence, quote: "架空" },
        資料との整合性: evidence,
      },
      lines,
      60,
      1,
    );
    expect(result["説得力"]).toBeNull();
    expect(result["資料との整合性"]).toBeNull();
    expect(result["時間配分"]?.score).toEqual(100);
    expect(total(result)).toEqual(90);
  });
  it("avoids scoring silence or assigning an overall score for timing alone", () => {
    expect(withEvidence(blank, [], 45, 1)["時間配分"]).toBeNull();
    expect(total(withEvidence(blank, lines, 45, 1))).toBeNull();
    expect(total(null)).toBeNull();
    expect(total(sample)).toEqual(84);
  });
  it("rejects scores outside the rubric", () => {
    expect(
      evaluationSchema.safeParse({
        ...blank,
        論理性: { ...evidence, score: 101 },
      }).success,
    ).toEqual(false);
  });
  it("keeps direction for time comparison", () => {
    expect(diff(90, 1)).toEqual("+00:30");
    expect(diff(58, 1)).toEqual("−00:02");
  });
  it("makes demo status clear and escapes embedded HTML and image syntax", () => {
    const md = markdown(
      {
        mock: true,
        settings: { ...initial, title: "<img>![](foo)" },
        lines,
        metrics: stats(lines, 30, null, null),
      },
      sample,
    );
    expect(md).toContain("モック");
    expect(md).not.toContain("<img>");
    expect(md).not.toContain("![]");
    expect(md).toContain("00:03 発表者");
  });
});

import { afterEach, vi } from "vitest";
import { POST } from "../app/api/report/route";

describe("report API", () => {
  const req = () => {
    const body = JSON.stringify({
      settings: initial,
      lines,
      metrics: stats(lines, 90, 20, 70),
    });
    const password = "example-test-password";
    vi.stubEnv("COACH_PASSWORD", password);
    vi.stubEnv("OPENAI_API_KEY", "test-placeholder");
    return new Request("https://coach.test/api/report", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "content-length": String(Buffer.byteLength(body)),
        origin: "https://coach.test",
        authorization:
          "Basic " + Buffer.from("coach:" + password).toString("base64"),
      },
      body,
    });
  };
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  it("does not call the external service in mock mode", async () => {
    const external = vi.fn();
    vi.stubGlobal("fetch", external);
    vi.stubEnv("COACH_MODE", "mock");
    expect((await POST(req())).status).toBe(403);
    expect(external).not.toHaveBeenCalled();
  });
  it("handles incomplete responses without producing a result", async () => {
    vi.stubEnv("COACH_MODE", "live");
    vi.stubGlobal("fetch", async () =>
      Response.json({ status: "incomplete", output: [] }),
    );
    expect((await POST(req())).status).toBe(502);
  });
  it("extracts typed message text and disables Responses storage", async () => {
    vi.stubEnv("COACH_MODE", "live");
    const external = vi.fn<
      (url: string, init: RequestInit) => Promise<Response>
    >(async () =>
      Response.json({
        status: "completed",
        output: [
          { type: "reasoning" },
          {
            type: "message",
            content: [
              {
                type: "output_text",
                text: JSON.stringify({ ...blank, 論理性: evidence }),
              },
            ],
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", external);
    const res = await POST(req());
    expect(res.status).toBe(200);
    expect(JSON.parse(String(external.mock.calls[0][1].body))).toMatchObject({
      store: false,
      text: { format: { type: "json_schema", strict: true } },
    });
    expect((await res.json())["論理性"]).toEqual(evidence);
  });
});
