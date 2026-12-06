import { parseDayKey } from "../agenda/dateUtils";
import type { Countdown, CountdownStatus } from "./types";

/**
 * 按日期计算倒计时天数：目标日期 00:00 减去今天 00:00，除以一天的毫秒数。
 * 用 UTC 差值避免夏令时导致的 23/25 小时误差。
 */
export function daysUntil(date: string, today: string): number {
  const target = Date.UTC(
    parseDayKey(date).getFullYear(),
    parseDayKey(date).getMonth(),
    parseDayKey(date).getDate(),
  );
  const base = Date.UTC(
    parseDayKey(today).getFullYear(),
    parseDayKey(today).getMonth(),
    parseDayKey(today).getDate(),
  );
  return Math.round((target - base) / 86_400_000);
}

/** 按剩余天数给出简短提示。 */
export function countdownLabel(days: number): string {
  if (days < 0) return `已过 ${Math.abs(days)} 天`;
  if (days === 0) return "就是今天";
  if (days === 1) return "明天";
  return `还有 ${days} 天`;
}

export function statusOf(countdown: Countdown, today: string): CountdownStatus {
  const days = daysUntil(countdown.date, today);
  return {
    countdown,
    days,
    past: days < 0,
    today: days === 0,
    label: countdownLabel(days),
  };
}

/** 按日期升序排列；已过期的排最后。 */
export function sortCountdowns(countdowns: Countdown[], today: string): CountdownStatus[] {
  return countdowns
    .map((countdown) => statusOf(countdown, today))
    .sort((a, b) => {
      if (a.past !== b.past) return a.past ? 1 : -1;
      return a.countdown.date.localeCompare(b.countdown.date);
    });
}

/** 校验日期字符串是否为合法 YYYY-MM-DD（用 UTC 避免时区偏移）。 */
export function isValidDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}
