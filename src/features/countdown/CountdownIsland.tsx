import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { currentMonitor, getCurrentWindow } from "@tauri-apps/api/window";
import { listen } from "@tauri-apps/api/event";
import { todayKey } from "../agenda/dateUtils";
import {
  animateCurrentWindowBounds,
  getCurrentWindowBounds,
  showCurrentWindow,
  startCurrentWindowDrag,
  startCurrentWindowResize,
  type ResizeDirection,
} from "../windows/controls";
import type { WindowBounds } from "../windows/api";
import { sortCountdowns } from "./calc";
import { ISLAND_BOUNDS_ID } from "./constants";
import { COUNTDOWNS_CHANGED_EVENT, emitCountdownsChanged } from "./events";
import { loadCountdowns, saveCountdowns } from "./store";
import { saveTileBounds } from "./tileBounds";
import {
  anchoredBounds,
  compactIslandHeight,
  defaultIslandBounds,
  expandedIslandHeight,
  ISLAND_BASE_WIDTH_LOGICAL,
  ISLAND_EXPANDED_WIDTH_LOGICAL,
} from "./islandLayout";
import type { CountdownStatus } from "./types";
import "./countdownIsland.css";

const RESIZE_HANDLES: Array<{
  corner: "nw" | "ne" | "sw" | "se";
  direction: ResizeDirection;
}> = [
  { corner: "nw", direction: "NorthWest" },
  { corner: "ne", direction: "NorthEast" },
  { corner: "sw", direction: "SouthWest" },
  { corner: "se", direction: "SouthEast" },
];

/** 内容先缩小到最小的时长，再放大回正常。 */
const SHRINK_MS = 140;
const GROW_MS = 280;
/** 窗口尺寸动画时长（与 grow 阶段重叠）。 */
const WINDOW_ANIM_MS = 220;
/** 动画结束后抑制持久化的时间。 */
const PERSIST_SUPPRESS_MS = 260;
/** hover 防抖：进入略延迟，离开留更长缓冲，避免边缘抖动。 */
const ENTER_DELAY_MS = 70;
const LEAVE_DELAY_MS = 220;

type MorphPhase = "idle" | "shrink" | "grow";

function accentFor(status: CountdownStatus): string {
  if (status.past) return "var(--color-ink-ghost)";
  if (status.today) return "#f87171";
  return status.countdown.color ?? "var(--color-bamboo-light)";
}

function progressOf(createdAt: string, date: string, now: Date): number {
  const created = new Date(createdAt).getTime();
  const target = new Date(`${date}T00:00:00`).getTime();
  if (!Number.isFinite(created) || !Number.isFinite(target) || target <= created) return 1;
  return Math.min(1, Math.max(0, (now.getTime() - created) / (target - created)));
}

function hintOf(status: CountdownStatus): string {
  if (status.past) return `已过 ${Math.abs(status.days)} 天`;
  if (status.today) return "就是今天";
  return `还有 ${status.days} 天`;
}

function bigNumberOf(status: CountdownStatus): string {
  if (status.past) return `+${Math.abs(status.days)}`;
  if (status.days === 0) return "今";
  return String(status.days);
}

/** 沙漏图标（紧急/进行中）/ 日历图标（未来）。 */
function StatusIcon({ urgent }: { urgent: boolean }) {
  if (urgent) {
    return (
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M6 2h12M6 22h12M6 2v4l6 6-6 6v4M18 2v4l-6 6 6 6v4" />
      </svg>
    );
  }
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M3 10h18M8 3v4M16 3v4" />
    </svg>
  );
}

export function CountdownIsland() {
  const [countdowns, setCountdowns] = useState(loadCountdowns);
  const [now, setNow] = useState(() => new Date());
  const [ready, setReady] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [phase, setPhase] = useState<MorphPhase>("idle");

  /** 收起态基准（位置 + 中心），展开态宽度/高度由逻辑基准计算。 */
  const baseRef = useRef<WindowBounds | null>(null);
  const scaleRef = useRef(1);
  const animatingRef = useRef(false);
  const suppressPersistUntilRef = useRef(0);
  const desiredRef = useRef(false);
  const actualRef = useRef(false);
  /** 真实鼠标是否在窗口内容区内（由 enter/leave 更新）。 */
  const pointerInsideRef = useRef(false);
  const hoverTimerRef = useRef<number | null>(null);
  const morphTimersRef = useRef<number[]>([]);
  const reconcileRef = useRef<() => void>(() => undefined);
  const transitionRef = useRef<(next: boolean) => void>(() => undefined);

  const pinned = useMemo(() => {
    const today = todayKey(now);
    return sortCountdowns(
      countdowns.filter((item) => item.pinned),
      today,
    );
  }, [countdowns, now]);
  const pinnedCountRef = useRef(pinned.length);
  pinnedCountRef.current = pinned.length;

  const clearTimers = useCallback(() => {
    if (hoverTimerRef.current !== null) {
      globalThis.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    morphTimersRef.current.forEach((id) => globalThis.clearTimeout(id));
    morphTimersRef.current = [];
  }, []);

  // 首屏：读取 Rust 端已定位好的窗口作为位置基准，然后显示。
  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const monitor = await currentMonitor().catch(() => null);
      scaleRef.current = monitor?.scaleFactor ?? globalThis.devicePixelRatio ?? 1;
      try {
        baseRef.current = await getCurrentWindowBounds();
      } catch {
        baseRef.current = defaultIslandBounds({
          position: { x: 0, y: 0 },
          size: {
            width: Math.round((globalThis.screen?.availWidth ?? 1920) * scaleRef.current),
            height: Math.round((globalThis.screen?.availHeight ?? 1080) * scaleRef.current),
          },
          scaleFactor: scaleRef.current,
        });
      }
      if (cancelled) return;
      setReady(true);
      await showCurrentWindow().catch(() => undefined);
    })();

    const refresh = () => setCountdowns(loadCountdowns());
    globalThis.addEventListener("storage", refresh);
    // 主面板改动倒计时后广播此事件，这里重新读取以保持堆叠卡片同步。
    const unlisten = listen(COUNTDOWNS_CHANGED_EVENT, refresh);
    const timer = globalThis.setInterval(() => setNow(new Date()), 30_000);
    return () => {
      cancelled = true;
      clearTimers();
      globalThis.removeEventListener("storage", refresh);
      void unlisten.then((fn) => fn());
      globalThis.clearInterval(timer);
    };
  }, [clearTimers]);

  // 拖拽/缩放结束后持久化：位置/宽度取当前值，高度归一化回收起态基准。
  useEffect(() => {
    const win = getCurrentWindow();
    const persist = () => {
      if (animatingRef.current) return;
      if (Date.now() < suppressPersistUntilRef.current) return;
      void getCurrentWindowBounds()
        .then((current) => {
          const normalized = anchoredBounds(
            current,
            ISLAND_BASE_WIDTH_LOGICAL,
            compactIslandHeight(scaleRef.current),
            scaleRef.current,
          );
          baseRef.current = normalized;
          saveTileBounds(ISLAND_BOUNDS_ID, normalized);
        })
        .catch(() => undefined);
    };
    const unlistenMoved = win.onMoved(persist).catch(() => () => {});
    const unlistenResized = win.onResized(persist).catch(() => () => {});
    return () => {
      void unlistenMoved.then((fn) => fn());
      void unlistenResized.then((fn) => fn());
    };
  }, []);

  // 窗口形态动画：以 base 水平中心为锚点切换宽度与高度。
  useEffect(() => {
    reconcileRef.current = () => {
      const base = baseRef.current;
      if (!base || animatingRef.current) return;
      const desired = desiredRef.current;
      if (actualRef.current === desired) return;

      const target = desired
        ? anchoredBounds(
            base,
            ISLAND_EXPANDED_WIDTH_LOGICAL,
            expandedIslandHeight(pinnedCountRef.current, scaleRef.current),
            scaleRef.current,
          )
        : anchoredBounds(
            base,
            ISLAND_BASE_WIDTH_LOGICAL,
            compactIslandHeight(scaleRef.current),
            scaleRef.current,
          );

      animatingRef.current = true;
      void animateCurrentWindowBounds(target, WINDOW_ANIM_MS)
        .catch(() => undefined)
        .finally(() => {
          actualRef.current = desired;
          suppressPersistUntilRef.current = Date.now() + PERSIST_SUPPRESS_MS;
          const timer = globalThis.setTimeout(() => {
            animatingRef.current = false;
            reconcileRef.current();
            // 动画期间鼠标可能已移入/移出，结束后按真实状态校对，避免卡在错误形态。
            if (pointerInsideRef.current !== desiredRef.current) {
              transitionRef.current(pointerInsideRef.current);
            }
          }, PERSIST_SUPPRESS_MS);
          morphTimersRef.current.push(timer);
        });
    };
  }, []);

  // 两阶段过渡：先把内容缩到最小，再切换形态并由中心向外放大。
  useEffect(() => {
    transitionRef.current = (next: boolean) => {
      if (animatingRef.current) return;
      if (desiredRef.current === next && actualRef.current === next) return;

      clearTimers();
      desiredRef.current = next;
      setPhase("shrink");

      const toGrow = globalThis.setTimeout(() => {
        setExpanded(next);
        reconcileRef.current();
        setPhase("grow");

        const toIdle = globalThis.setTimeout(() => setPhase("idle"), GROW_MS);
        morphTimersRef.current.push(toIdle);
      }, SHRINK_MS);
      morphTimersRef.current.push(toGrow);
    };
  }, [clearTimers]);

  // hover 防抖：进入/离开都延迟，动画期间忽略，避免边缘反复触发。
  const scheduleHover = useCallback((inside: boolean) => {
    pointerInsideRef.current = inside;
    if (hoverTimerRef.current !== null) globalThis.clearTimeout(hoverTimerRef.current);
    const delay = inside ? ENTER_DELAY_MS : LEAVE_DELAY_MS;
    hoverTimerRef.current = globalThis.setTimeout(() => {
      hoverTimerRef.current = null;
      if (animatingRef.current) return;
      if (desiredRef.current === inside) return;
      transitionRef.current(inside);
    }, delay);
  }, []);

  // 卡片数量变化时，若处于展开态则重新校对高度。
  useEffect(() => {
    if (actualRef.current) reconcileRef.current();
  }, [pinned.length]);

  const handleUnpin = useCallback((id: string) => {
    const next = loadCountdowns().map((item) =>
      item.id === id ? { ...item, pinned: false } : item,
    );
    saveCountdowns(next);
    setCountdowns(next);
    // 广播给主面板，同步图钉按钮状态，避免需要点两次才能重新固定。
    void emitCountdownsChanged();
    if (!next.some((item) => item.pinned)) void getCurrentWindow().close();
  }, []);

  const handleDrag = useCallback((event: React.MouseEvent) => {
    if ((event.target as HTMLElement).closest("button,[data-resize-handle]")) return;
    event.preventDefault();
    void startCurrentWindowDrag().catch(() => undefined);
  }, []);

  const nearest = pinned[0];

  return (
    <div
      className="island-stage widget-hit-area"
      data-expanded={expanded}
      data-phase={phase}
      data-tauri-drag-region="true"
      onMouseEnter={() => scheduleHover(true)}
      onMouseLeave={() => scheduleHover(false)}
      onMouseDown={handleDrag}
    >
      <div className="island-morph">
        {!nearest ? (
          <div className="island-empty" style={{ height: "100%" }}>
            <span>暂无固定的倒计时</span>
          </div>
        ) : (
          <>
            {/* 默认态：贴顶小胶囊，只显示最近的一个倒计时 */}
            <div
              className="island-compact"
              style={{ "--island-accent": accentFor(nearest) } as CSSProperties}
            >
              <span className="island-compact-icon" aria-hidden="true">
                <StatusIcon urgent={nearest.today || nearest.past} />
              </span>
              <span className="island-compact-days">{bigNumberOf(nearest)}</span>
              <span className="island-compact-hint">{hintOf(nearest)}</span>
              <span className="island-compact-title" title={nearest.countdown.title}>
                {nearest.countdown.title}
              </span>
            </div>

            {/* 展开态：垂直堆叠的完整卡片 */}
            <div className="island-window">
              {pinned.map((status) => {
                const accent = accentFor(status);
                const urgent = status.today || status.past;
                const dateText = `${status.countdown.date.slice(5)}${status.countdown.time ? ` · ${status.countdown.time}` : ""}`;
                const progress = progressOf(status.countdown.createdAt, status.countdown.date, now);

                return (
                  <div
                    key={status.countdown.id}
                    className="island-card"
                    data-urgent={urgent}
                    style={{ "--island-accent": accent } as CSSProperties}
                  >
                    <span className="island-sheen" aria-hidden="true" />
                    <span className="island-icon" aria-hidden="true">
                      <StatusIcon urgent={urgent} />
                    </span>
                    <div className="island-body">
                      <div className="island-line">
                        <span className="island-days">{bigNumberOf(status)}</span>
                        <span className="island-hint">{hintOf(status)}</span>
                      </div>
                      <div className="island-title" title={status.countdown.title}>
                        {status.countdown.title}
                      </div>
                      <div className="island-meta">
                        <span className="island-date">{dateText}</span>
                        <div className="island-progress">
                          <div
                            className="island-progress-fill"
                            style={{ width: `${progress * 100}%` }}
                          />
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="island-close"
                      title="取消固定"
                      onMouseDown={(event) => event.stopPropagation()}
                      onClick={() => handleUnpin(status.countdown.id)}
                    >
                      <svg
                        width="12"
                        height="12"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      >
                        <path d="M18 6L6 18M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>

      {ready
        ? RESIZE_HANDLES.map((handle) => (
            <div
              key={handle.corner}
              data-resize-handle="true"
              data-corner={handle.corner}
              className="island-handle"
              onMouseDown={(event) => {
                event.stopPropagation();
                event.preventDefault();
                void startCurrentWindowResize(handle.direction).catch(() => undefined);
              }}
            />
          ))
        : null}
    </div>
  );
}
