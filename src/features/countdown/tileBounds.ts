import type { WindowBounds } from "../windows/api";

/**
 * v2：灵动岛长条胶囊布局。旧版磁贴是方形，位置/尺寸都不再适用，
 * 换 key 让旧 bounds 自然失效，全部回到「屏幕居中靠上」的默认位置。
 */
const STORAGE_PREFIX = "deskmate-countdown-island-bounds-v2:";

export function loadTileBounds(id: string): WindowBounds | null {
  try {
    const raw = localStorage.getItem(STORAGE_PREFIX + id);
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (typeof value !== "object" || value === null) return null;
    const bounds = value as Record<string, unknown>;
    if (
      typeof bounds.x === "number" &&
      typeof bounds.y === "number" &&
      typeof bounds.width === "number" &&
      typeof bounds.height === "number"
    ) {
      return {
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveTileBounds(id: string, bounds: WindowBounds): void {
  localStorage.setItem(STORAGE_PREFIX + id, JSON.stringify(bounds));
}

export function clearTileBounds(id: string): void {
  localStorage.removeItem(STORAGE_PREFIX + id);
}
