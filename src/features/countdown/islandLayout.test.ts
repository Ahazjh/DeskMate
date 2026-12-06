import { describe, expect, it } from "vitest";
import {
  anchoredBounds,
  compactIslandHeight,
  defaultIslandBounds,
  expandedIslandHeight,
  ISLAND_BASE_HEIGHT_LOGICAL,
  ISLAND_BASE_WIDTH_LOGICAL,
  ISLAND_CARD_LOGICAL_HEIGHT,
  ISLAND_EXPAND_PADDING_LOGICAL,
  ISLAND_EXPANDED_WIDTH_LOGICAL,
  ISLAND_TOP_LOGICAL,
} from "./islandLayout";

describe("defaultIslandBounds", () => {
  it("在 1x 缩放下水平居中、紧贴顶部", () => {
    const bounds = defaultIslandBounds({
      position: { x: 0, y: 0 },
      size: { width: 1920, height: 1080 },
      scaleFactor: 1,
    });
    expect(bounds.width).toBe(ISLAND_BASE_WIDTH_LOGICAL);
    expect(bounds.height).toBe(ISLAND_BASE_HEIGHT_LOGICAL);
    expect(bounds.x).toBe(Math.round((1920 - ISLAND_BASE_WIDTH_LOGICAL) / 2));
    expect(bounds.y).toBe(ISLAND_TOP_LOGICAL);
  });

  it("在高 DPI 下按 scaleFactor 放大物理尺寸，位置仍居中贴顶", () => {
    const bounds = defaultIslandBounds({
      position: { x: 0, y: 0 },
      size: { width: 3840, height: 2160 },
      scaleFactor: 2,
    });
    expect(bounds.width).toBe(ISLAND_BASE_WIDTH_LOGICAL * 2);
    expect(bounds.height).toBe(ISLAND_BASE_HEIGHT_LOGICAL * 2);
    expect(bounds.x).toBe((3840 - ISLAND_BASE_WIDTH_LOGICAL * 2) / 2);
    expect(bounds.y).toBe(ISLAND_TOP_LOGICAL * 2);
  });

  it("考虑显示器物理偏移（多屏场景）", () => {
    const bounds = defaultIslandBounds({
      position: { x: -1920, y: 0 },
      size: { width: 1920, height: 1080 },
      scaleFactor: 1,
    });
    expect(bounds.x).toBe(-1920 + Math.round((1920 - ISLAND_BASE_WIDTH_LOGICAL) / 2));
  });

  it("非法 scaleFactor 回退为 1", () => {
    const bounds = defaultIslandBounds({
      position: { x: 0, y: 0 },
      size: { width: 1000, height: 800 },
      scaleFactor: 0,
    });
    expect(bounds.width).toBe(ISLAND_BASE_WIDTH_LOGICAL);
    expect(bounds.y).toBe(ISLAND_TOP_LOGICAL);
  });
});

describe("expandedIslandHeight", () => {
  it("1 张卡片时高度按卡片数计算", () => {
    expect(expandedIslandHeight(1, 1)).toBe(
      ISLAND_CARD_LOGICAL_HEIGHT + ISLAND_EXPAND_PADDING_LOGICAL,
    );
  });

  it("多张卡片时线性增长", () => {
    const one = expandedIslandHeight(1, 1);
    const three = expandedIslandHeight(3, 1);
    expect(three - one).toBe(2 * ISLAND_CARD_LOGICAL_HEIGHT);
  });

  it("高 DPI 下按 scaleFactor 放大", () => {
    expect(expandedIslandHeight(2, 2)).toBe(
      2 * ISLAND_CARD_LOGICAL_HEIGHT * 2 + ISLAND_EXPAND_PADDING_LOGICAL * 2,
    );
  });

  it("高度与当前窗口高度无关（拉伸后不跳到最大形态）", () => {
    expect(expandedIslandHeight(1, 1)).toBe(expandedIslandHeight(1, 1));
  });
});

describe("compactIslandHeight", () => {
  it("返回逻辑基准高度的物理像素", () => {
    expect(compactIslandHeight(1)).toBe(ISLAND_BASE_HEIGHT_LOGICAL);
    expect(compactIslandHeight(2)).toBe(ISLAND_BASE_HEIGHT_LOGICAL * 2);
  });
});

describe("anchoredBounds", () => {
  const base = { x: 800, y: 3, width: 218, height: 32 };

  it("展开时水平中心保持不变", () => {
    const expanded = anchoredBounds(base, ISLAND_EXPANDED_WIDTH_LOGICAL, 152, 1);
    expect(expanded.x + expanded.width / 2).toBe(base.x + base.width / 2);
    expect(expanded.y).toBe(base.y);
    expect(expanded.width).toBe(ISLAND_EXPANDED_WIDTH_LOGICAL);
  });

  it("高 DPI 下按 scaleFactor 放大宽度", () => {
    const expanded = anchoredBounds(base, ISLAND_EXPANDED_WIDTH_LOGICAL, 200, 2);
    expect(expanded.width).toBe(ISLAND_EXPANDED_WIDTH_LOGICAL * 2);
  });
});
