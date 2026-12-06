export interface ClipboardEntry {
  id: string;
  text: string;
  createdAt: string;
  pinned: boolean;
}

const STORAGE_KEY = "deskmate-clipboard-history";
const MAX_ENTRIES = 100;

export function loadHistory(): ClipboardEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is ClipboardEntry => {
      if (typeof entry !== "object" || entry === null) return false;
      const value = entry as Record<string, unknown>;
      return (
        typeof value.id === "string" &&
        typeof value.text === "string" &&
        typeof value.createdAt === "string"
      );
    });
  } catch {
    return [];
  }
}

export function saveHistory(entries: ClipboardEntry[]): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(entries.slice(0, MAX_ENTRIES)));
}

/** 加入一条记录；内容相同且最近一条一致时不重复添加。 */
export function addEntry(entries: ClipboardEntry[], text: string): ClipboardEntry[] {
  const trimmed = text.trim();
  if (!trimmed) return entries;
  const first = entries[0];
  if (first && first.text === trimmed) return entries;
  const entry: ClipboardEntry = {
    id: `clip-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    text: trimmed,
    createdAt: new Date().toISOString(),
    pinned: false,
  };
  return [entry, ...entries].slice(0, MAX_ENTRIES);
}
