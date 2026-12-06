import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { showToast } from "../../components/Toast";
import { getErrorMessage } from "../notes/api";
import { todayKey } from "../agenda/dateUtils";
import { isValidDay, sortCountdowns } from "./calc";
import { ISLAND_BOUNDS_ID, ISLAND_NOTE_ID } from "./constants";
import { COUNTDOWNS_CHANGED_EVENT, emitCountdownsChanged } from "./events";
import { loadCountdowns, newCountdown, saveCountdowns, updateCountdown } from "./store";
import { loadTileBounds } from "./tileBounds";
import type { Countdown, CountdownInput } from "./types";

const COLORS = ["#5d7d6a", "#b8865b", "#8a6ea8", "#c06a6a", "#6a8ba8"];

interface CountdownPanelProps {
  compact?: boolean;
}

export function CountdownPanel({ compact = false }: CountdownPanelProps) {
  const { t } = useTranslation();
  const [countdowns, setCountdowns] = useState<Countdown[]>([]);
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    setCountdowns(loadCountdowns());
    // 聚合岛等其它窗口改动倒计时后广播此事件，这里重新读取以同步图钉状态。
    const unlisten = listen(COUNTDOWNS_CHANGED_EVENT, () => setCountdowns(loadCountdowns()));
    return () => {
      void unlisten.then((fn) => fn());
    };
  }, []);

  useEffect(() => {
    const id = globalThis.setInterval(() => setNow(new Date()), 60_000);
    return () => globalThis.clearInterval(id);
  }, []);

  const persist = useCallback((next: Countdown[]) => {
    setCountdowns(next);
    saveCountdowns(next);
    // 广播给其它窗口（尤其聚合岛），保证其显示与图钉状态一致。
    void emitCountdownsChanged();
  }, []);

  const today = todayKey(now);
  const sorted = useMemo(() => sortCountdowns(countdowns, today), [countdowns, today]);

  const handleAdd = () => {
    if (!title.trim()) {
      showToast(t("countdown.needTitle", { defaultValue: "请填写名称" }));
      return;
    }
    if (!isValidDay(date)) {
      showToast(t("countdown.needDate", { defaultValue: "请选择有效日期" }));
      return;
    }
    const input: CountdownInput = {
      title,
      date,
      time: time || undefined,
      color: COLORS[countdowns.length % COLORS.length],
    };
    persist([...countdowns, newCountdown(input)]);
    setTitle("");
    setDate("");
    setTime("");
  };

  const handleTogglePin = async (countdown: Countdown) => {
    const nextPinned = !countdown.pinned;
    persist(updateCountdown(countdowns, countdown.id, { pinned: nextPinned }));
    // 取消固定：若已无固定项则关闭聚合窗口，否则聚合岛通过 storage 事件刷新。
    if (!nextPinned) {
      const stillPinned = countdowns.some((item) => item.pinned && item.id !== countdown.id);
      if (!stillPinned) {
        try {
          await invoke("close_tile_window", { noteId: ISLAND_NOTE_ID });
        } catch {
          // 窗口可能已关闭，忽略
        }
      }
      return;
    }
    // 固定：打开（或聚焦）聚合窗口，沿用上次的窗口位置/尺寸。
    try {
      await invoke("open_tile_window", {
        noteId: ISLAND_NOTE_ID,
        bounds: loadTileBounds(ISLAND_BOUNDS_ID),
      });
    } catch (cause) {
      showToast(getErrorMessage(cause));
    }
  };

  const handleRemove = (id: string) => {
    persist(countdowns.filter((item) => item.id !== id));
  };

  return (
    <div className="space-y-3">
      {!compact ? (
        <div className="flex gap-2">
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") handleAdd();
            }}
            placeholder={t("countdown.titlePlaceholder", { defaultValue: "如：期末考试" })}
            className="flex-1 min-w-0 h-8 px-2.5 rounded-lg border border-paper-deep/40 bg-cloud/60 text-[11.5px] text-ink-soft placeholder:text-ink-ghost focus:outline-none focus:border-bamboo/60"
          />
          <input
            type="date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            className="h-8 px-2 rounded-lg border border-paper-deep/40 bg-cloud/60 text-[11px] text-ink-soft focus:outline-none focus:border-bamboo/60"
          />
          <input
            type="time"
            value={time}
            onChange={(event) => setTime(event.target.value)}
            className="h-8 px-2 rounded-lg border border-paper-deep/40 bg-cloud/60 text-[11px] text-ink-soft focus:outline-none focus:border-bamboo/60"
          />
          <button
            type="button"
            onClick={handleAdd}
            className="h-8 px-3 rounded-lg bg-bamboo text-cloud text-[11px] font-body hover:opacity-90 cursor-pointer"
          >
            {t("countdown.add", { defaultValue: "添加" })}
          </button>
        </div>
      ) : null}

      {sorted.length === 0 ? (
        <div className="py-3 text-center text-[11px] text-ink-ghost">
          {t("countdown.empty", { defaultValue: "还没有倒计时" })}
        </div>
      ) : (
        <div className={`${compact ? "space-y-1" : "space-y-1.5"}`}>
          {sorted.map((status) => (
            <div
              key={status.countdown.id}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-paper-deep/35 bg-paper/40"
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: status.countdown.color ?? "#5d7d6a" }}
              />
              <span
                className={`flex-1 min-w-0 text-[11.5px] truncate ${status.past ? "text-ink-ghost line-through" : "text-ink-soft"}`}
                title={status.countdown.title}
              >
                {status.countdown.title}
              </span>
              <span className="text-[10px] font-mono text-ink-ghost shrink-0">
                {status.countdown.date.slice(5)}
                {status.countdown.time ? ` ${status.countdown.time}` : ""}
              </span>
              <span
                className={`text-[11px] font-mono tabular-nums shrink-0 ${
                  status.today ? "text-red-400" : status.past ? "text-ink-ghost" : "text-bamboo"
                }`}
              >
                {status.label}
              </span>
              {!compact ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleTogglePin(status.countdown)}
                    title={t("countdown.pin", { defaultValue: "钉到桌面" })}
                    className={`w-5 h-5 flex items-center justify-center rounded cursor-pointer shrink-0 ${
                      status.countdown.pinned ? "text-bamboo" : "text-ink-ghost hover:text-bamboo"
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
                    onClick={() => handleRemove(status.countdown.id)}
                    title={t("countdown.remove", { defaultValue: "删除" })}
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
