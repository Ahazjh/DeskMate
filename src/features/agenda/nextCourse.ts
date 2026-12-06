import { addDaysToKey, combineDateTime, parseDayKey, todayKey } from "./dateUtils";
import { clockToMinutes, courseMatchesWeek, resolvePeriodTimes, semesterWeek } from "./timetable";
import type { AgendaSnapshot, Course } from "./types";

export interface NextCourse {
  course: Course;
  /** 上课日期 YYYY-MM-DD */
  day: string;
  /** 开始时刻 HH:mm */
  start: string;
  /** 结束时刻 HH:mm */
  end: string;
  /** 距离上课还有多少分钟（可能跨天） */
  minutesUntil: number;
  /** 是否就是今天 */
  today: boolean;
}

/**
 * 计算下一节课：从当前时刻起，先找今天还没结束的课程，
 * 再按天向后最多找 7 天（覆盖周末与单双周）。
 *
 * 时间统一用「当天 00:00 起的分钟数」比较，跨天时加上 1440 的偏移，
 * 这样 minutesUntil 天然表达「还要多久」。
 */
export function findNextCourse(
  snapshot: AgendaSnapshot,
  now: Date = new Date(),
): NextCourse | null {
  const baseDay = todayKey(now);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  for (let offset = 0; offset <= 7; offset += 1) {
    const day = addDaysToKey(baseDay, offset);
    const weekday = ((parseDayKey(day).getDay() + 6) % 7) + 1;
    const week = semesterWeek(snapshot.timetableSettings.semesterStart, day);
    const periodTimes = resolvePeriodTimes(snapshot.timetableSettings, parseDayKey(day));

    const candidates: NextCourse[] = [];
    for (const course of snapshot.courses) {
      if (course.weekday !== weekday) continue;
      if (week !== null && week > 0 && !courseMatchesWeek(course.weeks, week)) continue;
      const startPeriod = periodTimes.find((item) => item.period === course.startPeriod);
      const endPeriod = periodTimes.find((item) => item.period === course.endPeriod);
      const start = startPeriod?.start ?? "";
      const end = endPeriod?.end ?? "";
      const startMinutes = clockToMinutes(start);
      if (startMinutes === null) continue;

      // 今天已经开始（结束时刻已过）的课跳过；正在进行中的课也算「下一节」
      const endMinutes = clockToMinutes(end);
      if (offset === 0 && endMinutes !== null && endMinutes <= nowMinutes) continue;

      candidates.push({
        course,
        day,
        start,
        end,
        minutesUntil: startMinutes + offset * 1440 - nowMinutes,
        today: offset === 0,
      });
    }

    if (candidates.length > 0) {
      candidates.sort((a, b) => a.minutesUntil - b.minutesUntil);
      return candidates[0];
    }
  }

  return null;
}

/** 把剩余分钟数格式化成简短中文提示，如「还有 25 分钟」「明天 08:00」。 */
export function formatCountdown(next: NextCourse, now: Date = new Date()): string {
  const minutes = next.minutesUntil;
  if (minutes <= 0) return "正在进行";

  if (!next.today) {
    const dayDiff = Math.round(
      (parseDayKey(next.day).getTime() - parseDayKey(todayKey(now)).getTime()) / 86_400_000,
    );
    if (dayDiff === 1) return `明天 ${next.start}`;
    return `${dayDiff} 天后 ${next.start}`;
  }

  if (minutes < 60) return `还有 ${minutes} 分钟`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (rest === 0) return `还有 ${hours} 小时`;
  return `还有 ${hours} 小时 ${rest} 分`;
}

/** 供界面组合日期时间 ISO，便于复用现有工具函数。 */
export function nextCourseStartIso(next: NextCourse): string {
  return combineDateTime(next.day, next.start);
}
