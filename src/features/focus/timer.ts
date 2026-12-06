/**
 * 计时器状态以「开始时间戳 + 累计时长」为准，不依赖 setInterval 累加，
 * 这样即使窗口进入后台、定时器被节流，恢复后计时依然准确。
 */
export interface TimerState {
  /** 是否正在计时 */
  running: boolean;
  /** 本次开始时刻（毫秒时间戳），暂停时为 null */
  startedAt: number | null;
  /** 已经累计的毫秒数（不含当前正在进行的这一段） */
  accumulatedMs: number;
  /** 目标时长（分钟），0 表示自由计时 */
  targetMinutes: number;
  /** 专注标题 */
  title: string;
  kind: string;
}

export function idleTimer(): TimerState {
  return {
    running: false,
    startedAt: null,
    accumulatedMs: 0,
    targetMinutes: 25,
    title: "专注",
    kind: "free",
  };
}

/** 当前已专注的毫秒数。 */
export function elapsedMs(state: TimerState, now: number): number {
  if (!state.running || state.startedAt === null) return state.accumulatedMs;
  return state.accumulatedMs + Math.max(0, now - state.startedAt);
}

/** 距离目标还剩的秒数；自由计时返回 null。 */
export function remainingSeconds(state: TimerState, now: number): number | null {
  if (state.targetMinutes <= 0) return null;
  const target = state.targetMinutes * 60_000;
  return Math.max(0, Math.ceil((target - elapsedMs(state, now)) / 1000));
}

export function startTimer(state: TimerState, now: number): TimerState {
  if (state.running) return state;
  return { ...state, running: true, startedAt: now };
}

export function pauseTimer(state: TimerState, now: number): TimerState {
  if (!state.running || state.startedAt === null) return state;
  return {
    ...state,
    running: false,
    startedAt: null,
    accumulatedMs: elapsedMs(state, now),
  };
}

export function resetTimer(state: TimerState): TimerState {
  return { ...state, running: false, startedAt: null, accumulatedMs: 0 };
}

/** 把计时器配置成新的专注目标（不在计时中时生效）。 */
export function configureTimer(
  state: TimerState,
  patch: Partial<Pick<TimerState, "title" | "targetMinutes" | "kind">>,
): TimerState {
  if (state.running) return state;
  return { ...state, ...patch };
}

/**
 * 把计时器转成可持久化的会话；时长不足 1 秒视为无效。
 *
 * 开始时刻取第一次启动的时间戳（存在 startedAt 里），而不是用 now 反推 ——
 * 中途暂停过的会话，两者并不相等。若已暂停则 startedAt 为 null，
 * 此时用 now - 累计时长反推。
 */
export function completeTimer(
  state: TimerState,
  now: number,
): { startedAt: Date; endedAt: Date; seconds: number } | null {
  const ms = elapsedMs(state, now);
  if (ms < 1000) return null;
  const started = state.startedAt ?? now - state.accumulatedMs;
  return {
    startedAt: new Date(started),
    endedAt: new Date(now),
    seconds: Math.round(ms / 1000),
  };
}

/** 把毫秒格式化成 mm:ss 或 h:mm:ss。 */
export function formatClock(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const mm = String(minutes).padStart(2, "0");
  const ss = String(seconds).padStart(2, "0");
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}
