import { describe, expect, it } from "vitest";
import {
  completeTimer,
  configureTimer,
  elapsedMs,
  formatClock,
  idleTimer,
  pauseTimer,
  remainingSeconds,
  resetTimer,
  startTimer,
} from "./timer";

describe("timer", () => {
  it("does not accumulate while idle", () => {
    const state = idleTimer();
    expect(elapsedMs(state, 1000)).toBe(0);
  });

  it("tracks elapsed time from the start timestamp", () => {
    const state = startTimer(idleTimer(), 1000);
    expect(elapsedMs(state, 61_000)).toBe(60_000);
    expect(remainingSeconds(state, 61_000)).toBe(24 * 60); // 25 分钟目标
  });

  it("keeps accurate time across pause and resume", () => {
    let state = startTimer(idleTimer(), 1000);
    state = pauseTimer(state, 11_000); // 累计 10 秒
    expect(elapsedMs(state, 999_999)).toBe(10_000);
    state = startTimer(state, 1_000_000);
    expect(elapsedMs(state, 1_005_000)).toBe(15_000);
  });

  it("computes remaining seconds with a custom target", () => {
    const state = startTimer(configureTimer(idleTimer(), { targetMinutes: 1 }), 0);
    expect(remainingSeconds(state, 30_000)).toBe(30);
    expect(remainingSeconds(state, 90_000)).toBe(0);
  });

  it("returns null remaining for free timing", () => {
    const state = startTimer(configureTimer(idleTimer(), { targetMinutes: 0 }), 0);
    expect(remainingSeconds(state, 10_000)).toBeNull();
  });

  it("ignores configuration while running", () => {
    const state = startTimer(idleTimer(), 0);
    expect(configureTimer(state, { title: "新标题" }).title).toBe("专注");
  });

  it("resets accumulated time", () => {
    const state = pauseTimer(startTimer(idleTimer(), 0), 5000);
    expect(resetTimer(state).accumulatedMs).toBe(0);
  });

  it("completes into a session with rounded seconds", () => {
    const state = startTimer(idleTimer(), 0);
    const completed = completeTimer(state, 25_400);
    expect(completed?.seconds).toBe(25);
    expect(completed?.startedAt.getTime()).toBe(0); // 从第一次启动算起
    expect(completed?.endedAt.getTime()).toBe(25_400);
  });

  it("rejects sub-second sessions", () => {
    expect(completeTimer(startTimer(idleTimer(), 0), 500)).toBeNull();
  });

  it("formats clocks", () => {
    expect(formatClock(0)).toBe("00:00");
    expect(formatClock(65_000)).toBe("01:05");
    expect(formatClock(3_661_000)).toBe("1:01:01");
  });
});
