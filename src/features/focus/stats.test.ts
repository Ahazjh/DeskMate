import { describe, expect, it } from "vitest";
import { computeFocusStats, formatDuration, mondayOf } from "./stats";
import type { FocusSession } from "./types";

function session(day: string, seconds: number): FocusSession {
  return {
    id: Math.random().toString(36).slice(2),
    title: "专注",
    seconds,
    startedAt: `${day}T08:00:00.000Z`,
    endedAt: `${day}T08:00:00.000Z`,
    targetMinutes: 25,
    kind: "free",
  };
}

describe("mondayOf", () => {
  it("returns the Monday of the given week", () => {
    expect(mondayOf("2026-01-07")).toBe("2026-01-05"); // 周三
    expect(mondayOf("2026-01-05")).toBe("2026-01-05"); // 周一
    expect(mondayOf("2026-01-11")).toBe("2026-01-05"); // 周日
  });
});

describe("formatDuration", () => {
  it("formats minutes and hours", () => {
    expect(formatDuration(0)).toBe("0m");
    expect(formatDuration(59 * 60)).toBe("59m");
    expect(formatDuration(60 * 60)).toBe("1h");
    expect(formatDuration(90 * 60)).toBe("1h 30m");
  });
});

describe("computeFocusStats", () => {
  const today = "2026-01-07"; // 周三

  it("aggregates today, week, streak and history", () => {
    const sessions = [
      session("2026-01-05", 1500),
      session("2026-01-06", 1800),
      session("2026-01-06", 600),
      session("2026-01-07", 1200),
    ];
    const stats = computeFocusStats(sessions, today, 7);

    expect(stats.todaySeconds).toBe(1200);
    expect(stats.weekSeconds).toBe(1500 + 1800 + 600 + 1200);
    expect(stats.weekSessions).toBe(4);
    expect(stats.streak).toBe(3); // 05、06、07 连续
    expect(stats.days).toHaveLength(7);
    expect(stats.days[6]).toEqual({ day: today, seconds: 1200, sessions: 1 });
  });

  it("counts streak from yesterday when today has no sessions", () => {
    const stats = computeFocusStats([session("2026-01-06", 900)], today, 7);
    expect(stats.todaySeconds).toBe(0);
    expect(stats.streak).toBe(1);
  });

  it("excludes last week from week totals", () => {
    const sessions = [session("2026-01-04", 3600), session("2026-01-05", 900)];
    const stats = computeFocusStats(sessions, today, 7);
    expect(stats.weekSeconds).toBe(900);
  });

  it("handles empty sessions", () => {
    const stats = computeFocusStats([], today, 7);
    expect(stats.streak).toBe(0);
    expect(stats.weekSeconds).toBe(0);
    expect(stats.days.every((d) => d.seconds === 0)).toBe(true);
  });
});
