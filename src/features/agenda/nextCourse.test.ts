import { describe, expect, it } from "vitest";
import { findNextCourse, formatCountdown } from "./nextCourse";
import { DEFAULT_PERIOD_TIMES, defaultTimetableSettings } from "./timetable";
import type { AgendaSnapshot, Course } from "./types";

function course(overrides: Partial<Course> = {}): Course {
  return {
    id: "c1",
    name: "高等数学",
    weekday: 1,
    startPeriod: 1,
    endPeriod: 2,
    location: "教三 101",
    teacher: "张老师",
    weeks: "1-16",
    color: null,
    note: "",
    createdAt: "2026-01-01T00:00:00Z",
    updatedAt: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function snapshot(courses: Course[], semesterStart: string | null = null): AgendaSnapshot {
  return {
    todos: [],
    events: [],
    courses,
    dailyTasks: [],
    dailyChecks: {},
    courseOverrides: [],
    partnerProfile: { name: "", relation: "other", color: null },
    partnerCourses: [],
    timetableSettings: { ...defaultTimetableSettings(), semesterStart },
  };
}

function at(date: string, hour: number, minute = 0): Date {
  return new Date(`${date}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00`);
}

const p1 = DEFAULT_PERIOD_TIMES[0]; // 08:00
const p2 = DEFAULT_PERIOD_TIMES[1];

describe("findNextCourse", () => {
  it("finds today's next course before it starts", () => {
    // 2026-01-05 是周一
    const now = at("2026-01-05", 7, 30);
    const next = findNextCourse(snapshot([course()]), now);

    expect(next).not.toBeNull();
    expect(next?.course.name).toBe("高等数学");
    expect(next?.today).toBe(true);
    expect(next?.minutesUntil).toBe(30);
    expect(next?.start).toBe(p1.start);
    expect(next?.end).toBe(p2.end);
  });

  it("skips courses that already ended today", () => {
    // 课程 08:00-09:35，现在 10:00 已结束；下一条是同一天的第 3 节
    const now = at("2026-01-05", 10, 0);
    const courses = [
      course({ id: "morning", name: "高数", startPeriod: 1, endPeriod: 2 }),
      course({ id: "later", name: "英语", startPeriod: 3, endPeriod: 4 }),
    ];
    const next = findNextCourse(snapshot(courses), now);

    expect(next?.course.name).toBe("英语");
  });

  it("keeps an in-progress course as the next course", () => {
    const now = at("2026-01-05", 8, 30);
    const next = findNextCourse(snapshot([course()]), now);

    expect(next?.course.name).toBe("高等数学");
    expect(next?.minutesUntil).toBeLessThanOrEqual(0);
  });

  it("looks ahead to the next day when today has no more courses", () => {
    // 2026-01-05 周一，只有周三 (weekday=3) 的课
    const now = at("2026-01-05", 20, 0);
    const courses = [course({ weekday: 3, name: "概率论" })];
    const next = findNextCourse(snapshot(courses), now);

    expect(next?.course.name).toBe("概率论");
    expect(next?.today).toBe(false);
    expect(next?.day).toBe("2026-01-07");
    expect(next?.minutesUntil).toBeGreaterThan(1440);
  });

  it("respects single/double-week rules", () => {
    // 学期从 2026-01-05（周一）开始，当天是第 1 周（单周），双周课不应出现
    const now = at("2026-01-05", 7, 0);
    const courses = [course({ weeks: "2-16(双)" })];
    const next = findNextCourse(snapshot(courses, "2026-01-05"), now);

    // 双周课在第 1 周不应有课；下一节最早也要到第 2 周的周一
    expect(next?.day).not.toBe("2026-01-05");
  });

  it("returns null when there are no courses at all", () => {
    const next = findNextCourse(snapshot([]), at("2026-01-05", 8, 0));
    expect(next).toBeNull();
  });
});

describe("formatCountdown", () => {
  it("formats minutes, hours and tomorrow", () => {
    const base = course();
    const now = at("2026-01-05", 8, 0);

    expect(
      formatCountdown(
        {
          course: base,
          day: "2026-01-05",
          start: "08:30",
          end: "09:15",
          minutesUntil: 30,
          today: true,
        },
        now,
      ),
    ).toBe("还有 30 分钟");
    expect(
      formatCountdown(
        {
          course: base,
          day: "2026-01-05",
          start: "10:00",
          end: "11:30",
          minutesUntil: 120,
          today: true,
        },
        now,
      ),
    ).toBe("还有 2 小时");
    expect(
      formatCountdown(
        {
          course: base,
          day: "2026-01-06",
          start: "08:00",
          end: "09:30",
          minutesUntil: 1500,
          today: false,
        },
        now,
      ),
    ).toBe("明天 08:00");
    expect(
      formatCountdown(
        {
          course: base,
          day: "2026-01-08",
          start: "08:00",
          end: "09:30",
          minutesUntil: 4300,
          today: false,
        },
        now,
      ),
    ).toBe("3 天后 08:00");
    expect(
      formatCountdown(
        {
          course: base,
          day: "2026-01-05",
          start: "08:00",
          end: "09:30",
          minutesUntil: 0,
          today: true,
        },
        now,
      ),
    ).toBe("正在进行");
  });
});
