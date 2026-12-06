import type { WindowBounds } from "../windows/api";

/**
 * 灵动岛聚合窗口的尺寸与定位计算。
 *
 * - 默认态（compact）：贴在屏幕顶部、水平居中的小胶囊，像手机状态栏，
 *   只显示最近的一个倒计时；宽度缩到刚好容纳信息。
 * - hover 态（expanded）：过渡展开成垂直堆叠的卡片，整体保持小巧。
 *
 * 所有 bounds 都是物理像素（和 Tauri 的 outerPosition / innerSize /
 * Monitor.size 单位一致）；设计稿用逻辑像素表达，再按 scaleFactor 换算。
 */

/** 默认态基准逻辑高度：贴顶的小胶囊，只比一行字略高。 */
export const ISLAND_BASE_HEIGHT_LOGICAL = 32;

/**
 * 默认态基准逻辑宽度：恰好容纳信息。
 * 组成：图标 20 + 间距 6 + 「还有 xx 天」约 62 + 间距 6 + 标题 10 个中文字 100
 *      + 左右 padding 22 + 边框 2 ≈ 218。
 */
export const ISLAND_BASE_WIDTH_LOGICAL = 218;

/** 展开态基准逻辑宽度：容纳图标 + 内容 + 关闭按钮 + 日期/进度条。 */
export const ISLAND_EXPANDED_WIDTH_LOGICAL = 300;

/** 距屏幕顶部的逻辑偏移（贴顶，类似状态栏）。 */
export const ISLAND_TOP_LOGICAL = 3;

/** 展开态每张卡片的逻辑高度预算（卡片 62 + 间距 6）。 */
export const ISLAND_CARD_LOGICAL_HEIGHT = 68;

/** 展开态容器的上下补白逻辑像素。 */
export const ISLAND_EXPAND_PADDING_LOGICAL = 6;

interface MonitorLike {
  position: { x: number; y: number };
  size: { width: number; height: number };
  scaleFactor: number;
}

function safeScale(scale: number): number {
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

/** 计算默认位置：屏幕水平居中、紧贴顶部（类似手机状态栏）。 */
export function defaultIslandBounds(monitor: MonitorLike): WindowBounds {
  const scale = safeScale(monitor.scaleFactor);
  const width = Math.round(ISLAND_BASE_WIDTH_LOGICAL * scale);
  const height = Math.round(ISLAND_BASE_HEIGHT_LOGICAL * scale);
  const top = Math.round(ISLAND_TOP_LOGICAL * scale);

  return {
    x: Math.round(monitor.position.x + (monitor.size.width - width) / 2),
    y: Math.round(monitor.position.y + top),
    width,
    height,
  };
}

/**
 * 展开态高度：基于卡片数计算，与当前窗口高度无关，
 * 避免拉伸窗口后形态跳到最大高度。
 */
export function expandedIslandHeight(cardCount: number, scale: number): number {
  const factor = safeScale(scale);
  const perCard = Math.round(ISLAND_CARD_LOGICAL_HEIGHT * factor);
  const padding = Math.round(ISLAND_EXPAND_PADDING_LOGICAL * factor);
  return Math.max(
    Math.round(ISLAND_BASE_HEIGHT_LOGICAL * factor),
    Math.max(1, cardCount) * perCard + padding,
  );
}

/** 收起态高度（物理像素）。 */
export function compactIslandHeight(scale: number): number {
  return Math.round(ISLAND_BASE_HEIGHT_LOGICAL * safeScale(scale));
}

/**
 * 以 base 的水平中心为锚点，生成指定宽高的窗口 bounds。
 * 顶部 y 保持不变（贴顶），保证展开/收起时水平中心稳定、
 * 视觉上「由中心向外」变化。
 */
export function anchoredBounds(
  base: WindowBounds,
  widthLogical: number,
  height: number,
  scale: number,
): WindowBounds {
  const factor = safeScale(scale);
  const width = Math.round(widthLogical * factor);
  const centerX = base.x + base.width / 2;
  return {
    x: Math.round(centerX - width / 2),
    y: base.y,
    width,
    height,
  };
}
