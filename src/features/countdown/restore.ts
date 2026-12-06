import { invoke } from "@tauri-apps/api/core";
import { ISLAND_BOUNDS_ID, ISLAND_NOTE_ID } from "./constants";
import { loadCountdowns } from "./store";
import { loadTileBounds } from "./tileBounds";

/**
 * 应用启动时恢复聚合岛窗口。
 *
 * 倒计时数据存于前端 localStorage，Rust 端在 setup 阶段读不到，
 * 因此由主窗口挂载后调用：若存在「已固定」的倒计时，就重新打开聚合岛。
 * `open_tile_window` 是幂等的（已存在的窗口会被聚焦），重复调用安全。
 */
export async function restoreCountdownIsland(): Promise<void> {
  const hasPinned = loadCountdowns().some((item) => item.pinned);
  if (!hasPinned) return;

  await invoke("open_tile_window", {
    noteId: ISLAND_NOTE_ID,
    bounds: loadTileBounds(ISLAND_BOUNDS_ID),
  });
}
