import { emit } from "@tauri-apps/api/event";

/**
 * 倒计时数据变更事件。
 *
 * Tauri 各窗口是独立 WebView，localStorage 的 `storage` 事件不会跨窗口
 * 互通——在聚合岛里取消固定后，主面板的图钉状态不会自动更新。
 * 因此任何窗口改动倒计时数据后都广播此事件，其他窗口监听并重载。
 */
export const COUNTDOWNS_CHANGED_EVENT = "countdowns-changed";

export function emitCountdownsChanged(): Promise<void> {
  return emit(COUNTDOWNS_CHANGED_EVENT);
}
