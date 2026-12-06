import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { readText, writeText } from "@tauri-apps/plugin-clipboard-manager";
import { showToast } from "../../components/Toast";
import { addEntry, loadHistory, saveHistory, type ClipboardEntry } from "./store";

interface ClipboardPanelProps {
  compact?: boolean;
}

export function ClipboardPanel({ compact = false }: ClipboardPanelProps) {
  const { t } = useTranslation();
  const [entries, setEntries] = useState<ClipboardEntry[]>([]);
  const [query, setQuery] = useState("");

  useEffect(() => {
    setEntries(loadHistory());
  }, []);

  const persist = useCallback((next: ClipboardEntry[]) => {
    setEntries(next);
    saveHistory(next);
  }, []);

  const handleCapture = async () => {
    try {
      const text = await readText();
      if (!text?.trim()) {
        showToast(t("clipboard.empty", { defaultValue: "剪贴板是空的" }));
        return;
      }
      persist(addEntry(entries, text));
      showToast(t("clipboard.captured", { defaultValue: "已捕获剪贴板内容" }));
    } catch (cause) {
      showToast(String(cause));
    }
  };

  const handleCopy = async (entry: ClipboardEntry) => {
    try {
      await writeText(entry.text);
      showToast(t("clipboard.copied", { defaultValue: "已复制到剪贴板" }));
    } catch (cause) {
      showToast(String(cause));
    }
  };

  const handleTogglePin = (id: string) => {
    persist(
      entries.map((entry) => (entry.id === id ? { ...entry, pinned: !entry.pinned } : entry)),
    );
  };

  const handleRemove = (id: string) => {
    persist(entries.filter((entry) => entry.id !== id));
  };

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const sorted = [...entries].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      return b.createdAt.localeCompare(a.createdAt);
    });
    return keyword ? sorted.filter((entry) => entry.text.toLowerCase().includes(keyword)) : sorted;
  }, [entries, query]);

  return (
    <div className="space-y-3">
      {!compact ? (
        <div className="flex gap-2">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={t("clipboard.search", { defaultValue: "搜索历史…" })}
            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-paper-deep/40 bg-cloud/60 text-[11.5px] text-ink-soft placeholder:text-ink-ghost focus:outline-none focus:border-bamboo/60"
          />
          <button
            type="button"
            onClick={() => void handleCapture()}
            className="h-8 px-3 rounded-lg bg-bamboo text-cloud text-[11px] font-body hover:opacity-90 cursor-pointer"
          >
            {t("clipboard.capture", { defaultValue: "捕获剪贴板" })}
          </button>
          {entries.length > 0 ? (
            <button
              type="button"
              onClick={() => persist([])}
              className="h-8 px-2 rounded-lg border border-paper-deep/40 text-[11px] text-ink-ghost hover:text-red-400 cursor-pointer"
            >
              {t("clipboard.clear", { defaultValue: "清空" })}
            </button>
          ) : null}
        </div>
      ) : null}

      {filtered.length === 0 ? (
        <div className="py-3 text-center text-[11px] text-ink-ghost">
          {t("clipboard.emptyHistory", { defaultValue: "还没有历史记录" })}
        </div>
      ) : (
        <div className="space-y-1 max-h-52 overflow-y-auto">
          {filtered.map((entry) => (
            <div
              key={entry.id}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-paper-deep/35 bg-paper/40"
            >
              <button
                type="button"
                onClick={() => void handleCopy(entry)}
                title={t("clipboard.copy", { defaultValue: "复制" })}
                className="flex-1 min-w-0 text-left text-[11.5px] text-ink-soft truncate cursor-pointer hover:text-bamboo"
              >
                {entry.text.replace(/\s+/g, " ")}
              </button>
              <span className="text-[9.5px] font-mono text-ink-ghost shrink-0">
                {new Date(entry.createdAt).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
              {!compact ? (
                <>
                  <button
                    type="button"
                    onClick={() => handleTogglePin(entry.id)}
                    title={t("clipboard.pin", { defaultValue: "置顶" })}
                    className={`w-5 h-5 flex items-center justify-center rounded cursor-pointer shrink-0 ${
                      entry.pinned ? "text-bamboo" : "text-ink-ghost hover:text-bamboo"
                    }`}
                  >
                    <svg
                      width="11"
                      height="11"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M12 17v5M9 3h6l-1 6 3 3v2H7v-2l3-3-1-6z" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleRemove(entry.id)}
                    title={t("clipboard.remove", { defaultValue: "删除" })}
                    className="w-5 h-5 flex items-center justify-center rounded text-ink-ghost hover:text-red-400 cursor-pointer shrink-0"
                  >
                    <svg
                      width="10"
                      height="10"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <path d="M18 6L6 18M6 6l12 12" />
                    </svg>
                  </button>
                </>
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
