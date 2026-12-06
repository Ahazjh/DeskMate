import { beforeEach, describe, expect, it, vi } from "vitest";
import { addEntry, loadHistory, saveHistory } from "./store";

const memory = new Map<string, string>();

vi.stubGlobal("localStorage", {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => void memory.set(key, value),
  clear: () => memory.clear(),
});

describe("clipboard store", () => {
  beforeEach(() => {
    memory.clear();
  });

  it("starts empty", () => {
    expect(loadHistory()).toEqual([]);
  });

  it("adds and persists entries", () => {
    const next = addEntry([], "  hello  ");
    expect(next).toHaveLength(1);
    expect(next[0].text).toBe("hello");
    saveHistory(next);
    expect(loadHistory()[0].text).toBe("hello");
  });

  it("does not duplicate the most recent entry", () => {
    const first = addEntry([], "same");
    expect(addEntry(first, "same")).toHaveLength(1);
    expect(addEntry(first, "different")).toHaveLength(2);
  });

  it("ignores blank text", () => {
    expect(addEntry([], "   ")).toEqual([]);
    expect(addEntry([], "\n\t")).toEqual([]);
  });

  it("returns empty on corrupt storage", () => {
    memory.set("deskmate-clipboard-history", "not json");
    expect(loadHistory()).toEqual([]);
  });
});
