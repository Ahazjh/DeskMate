import type { FocusSession } from "./types";

export interface FocusDayStat {
  day: string;
  seconds: number;
  sessions: number;
}

export interface FocusStats {
  todaySeconds: number;
  weekSeconds: number;
  weekSessions: number;
  /** 连续有专注记录的天数（含今天，若今天没有则从昨天算起） */
  streak: number;
  /** 按日期升序排列的最近 N 天 */
  days: FocusDayStat[];
}

function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

function shiftDay(day: string, delta: number): string {
  const date = new Date(`${day}T00:00:00`);
  date.setDate(date.getDate() + delta);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

/** 取某天所在周的周一（周一为一周起点）。 */
export function mondayOf(day: string): string {
  const date = new Date(`${day}T00:00:00`);
  const weekday = (date.getDay() + 6) % 7;
  return shiftDay(day, -weekday);
}

/** 把秒数格式化成「Xh Ym」或「Ym」。 */
export function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

/**
 * 汇总专注统计。
 * @param sessions 全部会话
 * @param today 今天 YYYY-MM-DD
 * @param historyDays 返回的每日序列天数（默认 7）
 */
export function computeFocusStats(
  sessions: FocusSession[],
  today: string,
  historyDays = 7,
): FocusStats {
  const byDay = new Map<string, FocusDayStat>();
  for (const session of sessions) {
    const key = dayKey(session.startedAt);
    const stat = byDay.get(key) ?? { day: key, seconds: 0, sessions: 0 };
    stat.seconds += Math.max(0, session.seconds);
    stat.sessions += 1;
    byDay.set(key, stat);
  }

  const monday = mondayOf(today);
  let weekSeconds = 0;
  let weekSessions = 0;
  for (const [key, stat] of byDay) {
    if (key >= monday && key <= today) {
      weekSeconds += stat.seconds;
      weekSessions += stat.sessions;
    }
  }

  // 连续天数：今天有记录从今天算，否则从昨天算
  let streak = 0;
  let cursor = byDay.has(today) ? today : shiftDay(today, -1);
  while (byDay.has(cursor)) {
    streak += 1;
    cursor = shiftDay(cursor, -1);
  }

  const days: FocusDayStat[] = [];
  for (let i = historyDays - 1; i >= 0; i -= 1) {
    const key = shiftDay(today, -i);
    days.push(byDay.get(key) ?? { day: key, seconds: 0, sessions: 0 });
  }

  return {
    todaySeconds: byDay.get(today)?.seconds ?? 0,
    weekSeconds,
    weekSessions,
    streak,
    days,
  };
}
