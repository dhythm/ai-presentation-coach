import { test, expect, type Page } from "@playwright/test";
async function capture(page: Page, name: string) {
  if (!process.env.CAPTURE) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: "docs/" + name + ".png",
    fullPage: true,
    animations: "disabled",
  });
}
test("練習とレポート", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("モックモード", { exact: true })).toBeVisible();
  await capture(page, "setup");
  await page.getByLabel("目標時間").selectOption("5");
  await page.getByLabel("AIコーチ").selectOption("Executive");
  await page.getByText("積極的").click();
  for (let i = 0; i < 4; i++) await page.getByLabel("次のスライド").click();
  await page.getByText("練習を開始").click();
  await expect(page.getByText("LIVE", { exact: true })).toBeVisible();
  await expect(page.locator("article")).toContainText("130%");
  await expect(page.getByText("発話中")).toBeVisible();
  await page.waitForTimeout(450);
  await capture(page, "live");
  await page.setViewportSize({ width: 1920, height: 1080 });
  await capture(page, "wide");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByText("文字起こし").click();
  await expect(page.locator("article.user")).toContainText("150%");
  await page.getByText("マイクON").click();
  await expect(page.getByText("マイクOFF")).toBeVisible();
  await page.getByLabel("フィードバック頻度").selectOption("Silent");
  await page.getByText("練習を終了").click();
  await expect(page.getByText("振り返りレポート")).toBeVisible();
  await capture(page, "report");
  const download = page.waitForEvent("download");
  await page.getByText("Markdown 保存").click();
  expect((await download).suggestedFilename()).toMatch(/\.md$/);
  await page.getByText("もう一度練習").click();
  await expect(page.getByText("セッション設定")).toBeVisible();
});
test("権限拒否後の復帰", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("denied", "NotAllowedError");
    };
  });
  await page.goto("/");
  await page.getByText("マイクテスト").click();
  await expect(page.getByText(/マイクにアクセスできません/)).toBeVisible();
  await page.getByLabel("通知を閉じる").click();
  await page.getByText("練習を開始").click();
  await expect(page.getByText("LIVE", { exact: true })).toBeVisible();
});
test("デモ資料", async ({ page }) => {
  await page.goto("/slides?page=5");
  await expect(page.getByText(/130%に成長/)).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByText("業務時間削減率")).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByText(/130%に成長/)).toBeVisible();
});
test("モックで課金APIを拒否", async ({ request }) => {
  expect((await request.post("/api/session", { data: {} })).status()).toBe(403);
});
test("共有プレビューとブラウザからの停止", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getDisplayMedia = async () => {
      const stream = document.createElement("canvas").captureStream(5);
      window.addEventListener("stoptest", () =>
        stream.getVideoTracks()[0].dispatchEvent(new Event("ended")),
      );
      return stream;
    };
  });
  await page.goto("/");
  await page.getByText("画面共有", { exact: true }).click();
  await expect(page.locator("video")).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event("stoptest")));
  await expect(page.locator("video")).toHaveCount(0);
  await expect(page.getByText("サンプル資料", { exact: true })).toBeVisible();
});
