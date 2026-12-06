import { describe, expect, it } from "vitest";
import { countdownLabel, daysUntil, isValidDay, sortCountdowns } from "./calc";
import type { Countdown } from "./types";

function item(id: string, date: string): Countdown {
  return {
    id,
    title: id,
    date,
    color: null,
    pinned: true,
    createdAt: "2026-01-01T00:00:00Z",
  };
}

describe("daysUntil", () => {
  it("computes day differences", () => {
    expect(daysUntil("2026-01-08", "2026-01-05")).toBe(3);
    expect(daysUntil("2026-01-05", "2026-01-05")).toBe(0);
    expect(daysUntil("2026-01-01", "2026-01-05")).toBe(-4);
  });

  it("handles month and year boundaries", () => {
    expect(daysUntil("2026-02-01", "2026-01-31")).toBe(1);
    expect(daysUntil("2027-01-01", "2026-12-31")).toBe(1);
  });
});

describe("countdownLabel", () => {
  it("formats labels", () => {
    expect(countdownLabel(-3)).toBe("已过 3 天");
    expect(countdownLabel(0)).toBe("就是今天");
    expect(countdownLabel(1)).toBe("明天");
    expect(countdownLabel(10)).toBe("还有 10 天");
  });
});

describe("sortCountdowns", () => {
  it("sorts upcoming first by date and past last", () => {
    const sorted = sortCountdowns(
      [item("past", "2026-01-01"), item("far", "2026-02-01"), item("near", "2026-01-10")],
      "2026-01-05",
    );
    expect(sorted.map((s) => s.countdown.id)).toEqual(["near", "far", "past"]);
    expect(sorted[2].past).toBe(true);
  });
});

describe("isValidDay", () => {
  it("rejects invalid dates", () => {
    expect(isValidDay("2026-01-05")).toBe(true);
    expect(isValidDay("2026-02-30")).toBe(false);
    expect(isValidDay("2026-1-5")).toBe(false);
    expect(isValidDay("not-a-date")).toBe(false);
  });
});
