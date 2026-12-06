import { invoke } from "@tauri-apps/api/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { restoreCountdownIsland } from "./restore";

vi.mock("@tauri-apps/api/core", () => ({
  invoke: vi.fn(),
}));

function makeStore() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
    clear: () => map.clear(),
  };
}

describe("restoreCountdownIsland", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    const store = makeStore();
    vi.stubGlobal("localStorage", store);
  });

  it("没有固定的倒计时时不打开窗口", async () => {
    localStorage.setItem(
      "deskmate-countdowns",
      JSON.stringify([
        {
          id: "cd-1",
          title: "考试",
          date: "2026-12-31",
          color: null,
          pinned: false,
          createdAt: "2026-12-01T00:00:00.000Z",
        },
      ]),
    );

    await restoreCountdownIsland();

    expect(invoke).not.toHaveBeenCalled();
  });

  it("有固定的倒计时时打开聚合岛并沿用存档 bounds", async () => {
    vi.mocked(invoke).mockResolvedValue("ok");
    localStorage.setItem(
      "deskmate-countdowns",
      JSON.stringify([
        {
          id: "cd-1",
          title: "考试",
          date: "2026-12-31",
          color: null,
          pinned: true,
          createdAt: "2026-12-01T00:00:00.000Z",
        },
      ]),
    );
    const bounds = { x: 100, y: 3, width: 218, height: 32 };
    localStorage.setItem("deskmate-countdown-island-bounds-v2:island", JSON.stringify(bounds));

    await restoreCountdownIsland();

    expect(invoke).toHaveBeenCalledWith("open_tile_window", {
      noteId: "countdown:island",
      bounds,
    });
  });

  it("有固定倒计时但无 bounds 存档时传 null", async () => {
    vi.mocked(invoke).mockResolvedValue("ok");
    localStorage.setItem(
      "deskmate-countdowns",
      JSON.stringify([
        {
          id: "cd-1",
          title: "考试",
          date: "2026-12-31",
          color: null,
          pinned: true,
          createdAt: "2026-12-01T00:00:00.000Z",
        },
      ]),
    );

    await restoreCountdownIsland();

    expect(invoke).toHaveBeenCalledWith("open_tile_window", {
      noteId: "countdown:island",
      bounds: null,
    });
  });
});
