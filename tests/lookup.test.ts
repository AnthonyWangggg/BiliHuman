import { it, vi, expect, afterEach } from "vitest";
import { defaults } from "../lib/rules";
afterEach(() => vi.unstubAllGlobals());
it("permission, mode, throttling, data minimisation and failure fallback", async () => {
  let listener: any;
  const state: Record<string, any> = { ...defaults };
  let permission = false;
  vi.stubGlobal("defineBackground", (fn: () => void) => fn());
  vi.stubGlobal("browser", {
    alarms: { onAlarm: { addListener: vi.fn() } },
    storage: {
      onChanged: { addListener: vi.fn() },
      local: {
        get: async () => ({ ...state }),
        set: async (patch: object) => Object.assign(state, patch),
      },
    },
    permissions: { contains: async () => permission },
    runtime: {
      getManifest: () => ({ version: "0.5.9" }),
      onStartup: { addListener: vi.fn() },
      onInstalled: { addListener: vi.fn() },
      onMessage: { addListener: (fn: any) => (listener = fn) },
    },
  });
  const fetcher = vi.fn(async () => ({
    ok: true,
    json: async () => ({
      code: 0,
      data: { card: { mid: "42", sign: "AI自动运营" } },
    }),
  }));
  vi.stubGlobal("fetch", fetcher);
  await import("../entrypoints/background");
  const call = async (id: string, mode: string) => {
    const result = await new Promise((resolve) =>
      listener({ type: "lookup", mode, id }, { tab: {} }, resolve),
    );
    await Promise.resolve();
    return result;
  };
  expect(await call("42", "manual")).toBe("disabled");
  state.mode = "manual";
  expect(await call("42", "manual")).toBe("permission");
  expect(fetcher).not.toHaveBeenCalled();
  permission = true;
  expect(await call("42", "manual")).toBe("ok");
  expect(fetcher).toHaveBeenCalledWith(
    "https://api.bilibili.com/x/web-interface/card?mid=42",
    expect.objectContaining({ credentials: "omit", redirect: "error" }),
  );
  expect(state.cache["42"]).toEqual({ signal: "auto", at: expect.any(Number) });
  expect(await call("42", "manual")).toBe("cached");
  state.mode = "smart";
  expect(await call("43", "smart")).toBe("wait");
  state.last = 0;
  expect(await call("43", "smart")).toBe("error");
  expect(state.cache["43"]).toBeUndefined();
  state.last = 0;
  fetcher.mockRejectedValueOnce(new Error());
  expect(await call("44", "smart")).toBe("error");
  expect(state.cache["44"]).toBeUndefined();
});
