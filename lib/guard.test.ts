import { afterEach, expect, it, vi } from "vitest";
import { liveEnabled } from "./guard";

afterEach(() => vi.unstubAllEnvs());

it.each([undefined, "", "  "])(
  "starts in mock mode without a usable key (%s)",
  (key) => {
    vi.stubEnv("OPENAI_API_KEY", key);
    expect(liveEnabled("localhost:3000")).toBe(false);
  },
);

it("uses the API key alone for local access", () => {
  vi.stubEnv("OPENAI_API_KEY", "test-only");
  for (const host of ["localhost", "127.0.0.1:3000", "[::1]:3000"]) {
    expect(liveEnabled(host)).toBe(true);
  }
  for (const host of [
    null,
    "localhost.example.org",
    "192.168.0.1",
    "example.org",
  ]) {
    expect(liveEnabled(host)).toBe(false);
  }
});
