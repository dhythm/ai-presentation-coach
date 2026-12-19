import { test, expect } from "@playwright/test";
// Exercise the real browser client. Both peers and media sources stay on the device.
test("映像・音声とイベントをローカルの別Peerに送受信", async ({ page }) => {
  const peer = await page.context().newPage();
  await peer.goto("/slides");
  await page.addInitScript(() => {
    const local: MediaStreamTrack[] = [];
    navigator.mediaDevices.getUserMedia = async () => {
      const ctx = new AudioContext(),
        out = ctx.createMediaStreamDestination(),
        tone = ctx.createOscillator();
      tone.connect(out);
      tone.start();
      local.push(...out.stream.getTracks());
      return out.stream;
    };
    navigator.mediaDevices.getDisplayMedia = async () => {
      const canvas = document.createElement("canvas");
      const pen = canvas.getContext("2d")!;
      setInterval(() => pen.fillRect(Math.random() * 200, 0, 1, 10), 100);
      const screen = canvas.captureStream(10);
      local.push(...screen.getTracks());
      return screen;
    };
    Object.assign(window, { local });
  });
  await page.route("**/api/report", (route) => route.fulfill({ status: 502 }));
  await page.route("**/api/session", async (route) => {
    const offer = route.request().postDataJSON().sdp;
    const sdp = await peer.evaluate(async (offer) => {
      const pc = new RTCPeerConnection();
      Object.assign(window, { pc });
      pc.ondatachannel = ({ channel }) => {
        const send = (type: string, delta = "") =>
          channel.send(
            JSON.stringify({ type, delta, start_ms: 200, end_ms: 900 }),
          );
        channel.onopen = () => {
          send("session.started");
          send("session.input_transcript.delta", "ローカル発表");
          send("session.output_transcript.delta", "ローカル助言");
        };
        channel.onmessage = (e) => {
          if (JSON.parse(e.data).type === "session.close")
            send("session.closed");
        };
      };
      await pc.setRemoteDescription({ type: "offer", sdp: offer });
      const ctx = new AudioContext(),
        out = ctx.createMediaStreamDestination();
      pc.addTrack(out.stream.getAudioTracks()[0], out.stream);
      await pc.setLocalDescription(await pc.createAnswer());
      if (pc.iceGatheringState !== "complete")
        await new Promise<void>((resolve) => {
          pc.onicegatheringstatechange = () => {
            if (pc.iceGatheringState === "complete") resolve();
          };
        });
      return pc.localDescription!.sdp;
    }, offer);
    await route.fulfill({ json: { transport: { type: "webrtc", sdp } } });
  });
  await page.goto("/");
  await expect(page.getByText("モックモード", { exact: true })).toHaveCount(0);
  await page.getByText("画面共有", { exact: true }).click();
  await expect(page.locator("video")).toBeVisible();
  await page.getByText("練習を開始").click();
  await expect(page.locator("article")).toContainText("ローカル助言", {
    timeout: 10000,
  });
  await expect(page.locator(".speaker-caption")).toContainText("ローカル発表");
  await expect
    .poll(() =>
      peer.evaluate(async () => {
        const pc = Reflect.get(window, "pc") as RTCPeerConnection;
        const kinds: string[] = [];
        (await pc.getStats()).forEach((s) => {
          if (s.type === "inbound-rtp" && s.bytesReceived > 0)
            kinds.push(s.kind);
        });
        return kinds.sort();
      }),
    )
    .toEqual(["audio", "video"]);
  await page.getByText("練習を終了").click();
  await expect(page.getByText("振り返りレポート")).toBeVisible();
  expect(
    await page.evaluate(() =>
      (Reflect.get(window, "local") as MediaStreamTrack[]).map(
        (t) => t.readyState,
      ),
    ),
  ).toEqual(["ended", "ended"]);
  await peer.close();
});

test("キーだけでローカルAPIの入力検証に到達し、別オリジンは拒否する", async ({
  request,
  baseURL,
}) => {
  for (const path of ["/api/session", "/api/report"]) {
    const local = await request.post(path, {
      data: {},
      headers: { origin: baseURL! },
    });
    expect(local.status()).toBe(400);
    const other = await request.post(path, {
      data: {},
      headers: { origin: "https://example.com" },
    });
    expect(other.status()).toBe(403);
  }
});
