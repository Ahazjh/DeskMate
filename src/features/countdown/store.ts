import type { Countdown, CountdownInput } from "./types";

const STORAGE_KEY = "deskmate-countdowns";

export function loadCountdowns(): Countdown[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is Countdown => {
      if (typeof item !== "object" || item === null) return false;
      const value = item as Record<string, unknown>;
      return (
        typeof value.id === "string" &&
        typeof value.title === "string" &&
        typeof value.date === "string"
      );
    });
  } catch {
    return [];
  }
}

export function saveCountdowns(countdowns: Countdown[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(countdowns));
}

export function newCountdown(input: CountdownInput): Countdown {
  return {
    id: `cd-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    title: input.title.trim(),
    date: input.date,
    time: input.time || undefined,
    color: input.color ?? null,
    pinned: input.pinned ?? false,
    createdAt: new Date().toISOString(),
  };
}

export function updateCountdown(
  countdowns: Countdown[],
  id: string,
  patch: Partial<CountdownInput>,
): Countdown[] {
  return countdowns.map((item) => (item.id === id ? { ...item, ...patch } : item));
}
