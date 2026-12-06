import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { showToast } from "../../components/Toast";
import { CountdownPanel } from "../countdown/CountdownPanel";
import { ClipboardPanel } from "../clipboard/ClipboardPanel";
import { getErrorMessage } from "../notes/api";
import { focusAdd, focusClear, focusRemove, focusSessions } from "./api";
import { computeFocusStats, formatDuration } from "./stats";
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
  type TimerState,
} from "./timer";
import type { FocusSession } from "./types";

const TARGETS = [5, 15, 25, 45, 0];
const RING_RADIUS = 52;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function FocusWorkspace() {
  const { t } = useTranslation();
  const [timer, setTimer] = useState<TimerState>(idleTimer);
  const [now, setNow] = useState(() => Date.now());
  const [sessions, setSessions] = useState<FocusSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const reload = useCallback(async () => {
    try {
      setSessions(await focusSessions());
    } catch (cause) {
      showToast(getErrorMessage(cause));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void reload();
  }, [reload]);

  // 计时中每 250ms 刷新一次显示，保证倒计时平滑
  useEffect(() => {
    if (!timer.running) return;
    const id = globalThis.setInterval(() => setNow(Date.now()), 250);
    return () => globalThis.clearInterval(id);
  }, [timer.running]);

  const displayMs = elapsedMs(timer, now);
  const remaining = remainingSeconds(timer, now);
  const today = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }, [now]);
  const stats = useMemo(() => computeFocusStats(sessions, today, 7), [sessions, today]);

  const progress = useMemo(() => {
    if (timer.targetMinutes <= 0) return 0;
    return Math.min(1, displayMs / (timer.targetMinutes * 60_000));
  }, [displayMs, timer.targetMinutes]);

  const handleStartPause = () => {
    const stamp = Date.now();
    setNow(stamp);
    setTimer((current) =>
      current.running ? pauseTimer(current, stamp) : startTimer(current, stamp),
    );
  };

  const handleFinish = async () => {
    if (saving) return;
    const stamp = Date.now();
    const completed = completeTimer(timer, stamp);
    if (!completed) {
      showToast(t("focus.tooShort", { defaultValue: "专注时间太短，未记录" }));
      setTimer(resetTimer(timer));
      return;
    }
    setSaving(true);
    try {
      await focusAdd({
        title: timer.title.trim() || t("focus.defaultTitle", { defaultValue: "专注" }),
        seconds: completed.seconds,
        startedAt: completed.startedAt.toISOString(),
        endedAt: completed.endedAt.toISOString(),
        targetMinutes: timer.targetMinutes,
        kind: timer.kind,
      });
      setTimer(resetTimer(timer));
      await reload();
      showToast(t("focus.saved", { defaultValue: "已记录本次专注" }));
    } catch (cause) {
      showToast(getErrorMessage(cause));
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async (id: string) => {
    try {
      await focusRemove(id);
      await reload();
    } catch (cause) {
      showToast(getErrorMessage(cause));
    }
  };

  const handleClear = async () => {
    try {
      await focusClear();
      await reload();
    } catch (cause) {
      showToast(getErrorMessage(cause));
    }
  };

  const maxDaySeconds = Math.max(1, ...stats.days.map((day) => day.seconds));

  return (
    <div className="flex-1 min-w-0 min-h-0 overflow-y-auto px-6 py-5 font-body">
      <div className="w-full max-w-6xl mx-auto space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-[15px] font-display font-medium text-ink-soft">
            {t("focus.title", { defaultValue: "专注计时" })}
          </h2>
          <span className="text-[11px] text-ink-ghost">
            {t("focus.subtitle", { defaultValue: "每一段专注，都算数" })}
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {/* 左列：专注核心 */}
          <div className="min-w-0 space-y-4">
            {/* 计时器主区 */}
            <div className="rounded-xl border border-paper-deep/40 bg-paper/50 px-6 py-5 flex flex-col items-center gap-4">
              <div className="relative" style={{ width: 128, height: 128 }}>
                <svg width="128" height="128" className="-rotate-90">
                  <circle
                    cx="64"
                    cy="64"
                    r={RING_RADIUS}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="5"
                    className="text-paper-deep/30"
                  />
                  <circle
                    cx="64"
                    cy="64"
                    r={RING_RADIUS}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="5"
                    strokeLinecap="round"
                    className={`${timer.running ? "text-bamboo" : "text-ink-ghost"} transition-all`}
                    strokeDasharray={RING_CIRCUMFERENCE}
                    strokeDashoffset={RING_CIRCUMFERENCE * (1 - progress)}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-[26px] font-mono tabular-nums text-ink-soft leading-none">
                    {formatClock(displayMs)}
                  </span>
                  {remaining !== null ? (
                    <span className="mt-1 text-[10px] font-mono text-ink-ghost">
                      {t("focus.remaining", { defaultValue: "剩余" })}{" "}
                      {formatClock(remaining * 1000)}
                    </span>
                  ) : (
                    <span className="mt-1 text-[10px] text-ink-ghost">
                      {t("focus.free", { defaultValue: "自由计时" })}
                    </span>
                  )}
                </div>
              </div>

              <input
                value={timer.title}
                disabled={timer.running}
                onChange={(event) =>
                  setTimer((current) => configureTimer(current, { title: event.target.value }))
                }
                placeholder={t("focus.titlePlaceholder", { defaultValue: "在做什么？" })}
                className="w-64 h-8 px-3 text-center rounded-lg border border-paper-deep/40 bg-cloud/60 text-[12px] text-ink-soft placeholder:text-ink-ghost focus:outline-none focus:border-bamboo/60 disabled:opacity-60"
              />

              <div className="flex items-center gap-1">
                {TARGETS.map((minutes) => (
                  <button
                    key={minutes}
                    type="button"
                    disabled={timer.running}
                    onClick={() =>
                      setTimer((current) => configureTimer(current, { targetMinutes: minutes }))
                    }
                    className={`h-6 px-2 rounded text-[10.5px] font-body cursor-pointer disabled:opacity-50 ${
                      timer.targetMinutes === minutes
                        ? "bg-bamboo-mist/70 text-bamboo"
                        : "text-ink-ghost hover:bg-paper-warm"
                    }`}
                  >
                    {minutes === 0 ? t("focus.freeShort", { defaultValue: "自由" }) : `${minutes}m`}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleStartPause}
                  className="h-9 px-6 rounded-lg bg-bamboo text-cloud text-[12px] font-body hover:opacity-90 cursor-pointer"
                >
                  {timer.running
                    ? t("focus.pause", { defaultValue: "暂停" })
                    : displayMs > 0
                      ? t("focus.resume", { defaultValue: "继续" })
                      : t("focus.start", { defaultValue: "开始" })}
                </button>
                {displayMs > 0 ? (
                  <button
                    type="button"
                    onClick={() => void handleFinish()}
                    disabled={saving}
                    className="h-9 px-5 rounded-lg border border-paper-deep/50 text-[12px] font-body text-ink-faint hover:text-bamboo hover:border-bamboo/50 cursor-pointer disabled:opacity-50"
                  >
                    {t("focus.finish", { defaultValue: "结束并记录" })}
                  </button>
                ) : null}
              </div>
            </div>

            {/* 本周统计 */}
            <div className="rounded-xl border border-paper-deep/40 bg-paper/50 px-5 py-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-[12px] font-medium text-ink-soft">
                  {t("focus.weekStats", { defaultValue: "最近 7 天" })}
                </h3>
                <div className="flex items-center gap-3 text-[10.5px] text-ink-ghost">
                  <span>
                    {t("focus.today", { defaultValue: "今日" })}{" "}
                    <b className="text-bamboo font-mono">{formatDuration(stats.todaySeconds)}</b>
                  </span>
                  <span>
                    {t("focus.week", { defaultValue: "本周" })}{" "}
                    <b className="text-bamboo font-mono">{formatDuration(stats.weekSeconds)}</b>
                  </span>
                  <span>
                    {t("focus.streak", { defaultValue: "连续" })}{" "}
                    <b className="text-bamboo font-mono">
                      {stats.streak}
                      {t("focus.days", { defaultValue: "天" })}
                    </b>
                  </span>
                </div>
              </div>
              <div className="h-24 flex items-end gap-2">
                {stats.days.map((day) => (
                  <div key={day.day} className="flex-1 flex flex-col items-center gap-1 group">
                    <div className="w-full flex-1 flex items-end">
                      <div
                        className="w-full rounded-t bg-bamboo/70 group-hover:bg-bamboo transition-colors"
                        style={{ height: `${Math.max(2, (day.seconds / maxDaySeconds) * 100)}%` }}
                        title={`${day.day} · ${formatDuration(day.seconds)}`}
                      />
                    </div>
                    <span className="text-[9px] font-mono text-ink-ghost">{day.day.slice(5)}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* 历史记录 */}
            <div className="rounded-xl border border-paper-deep/40 bg-paper/50 px-5 py-4">
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-[12px] font-medium text-ink-soft">
                  {t("focus.history", { defaultValue: "专注记录" })}
                  <span className="ml-1.5 text-[10px] font-mono text-ink-ghost">
                    {sessions.length}
                  </span>
                </h3>
                {sessions.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => void handleClear()}
                    className="text-[10px] text-ink-ghost hover:text-red-400 cursor-pointer"
                  >
                    {t("focus.clear", { defaultValue: "清空" })}
                  </button>
                ) : null}
              </div>
              {loading ? (
                <div className="py-4 text-center text-[11px] text-ink-ghost">
                  {t("common.loading", { defaultValue: "加载中…" })}
                </div>
              ) : sessions.length === 0 ? (
                <div className="py-4 text-center text-[11px] text-ink-ghost">
                  {t("focus.empty", { defaultValue: "还没有专注记录" })}
                </div>
              ) : (
                <div className="space-y-1 max-h-52 overflow-y-auto">
                  {sessions.map((session) => (
                    <div
                      key={session.id}
                      className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-paper-warm/60"
                    >
                      <span className="flex-1 min-w-0 text-[11.5px] text-ink-soft truncate">
                        {session.title}
                      </span>
                      <span className="text-[10px] font-mono text-ink-ghost">
                        {new Date(session.startedAt).toLocaleString()}
                      </span>
                      <span className="text-[11px] font-mono text-bamboo">
                        {formatDuration(session.seconds)}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleRemove(session.id)}
                        aria-label="delete"
                        className="w-5 h-5 flex items-center justify-center rounded text-ink-ghost hover:text-red-400 cursor-pointer"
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
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 右列：效率工具 */}
          <div className="min-w-0 space-y-4">
            {/* 倒计时磁贴 */}
            <div className="rounded-xl border border-paper-deep/40 bg-paper/50 px-5 py-4">
              <div className="flex items-baseline justify-between mb-3">
                <h3 className="text-[12px] font-medium text-ink-soft">
                  {t("countdown.title", { defaultValue: "倒计时磁贴" })}
                </h3>
                <span className="text-[10px] text-ink-ghost">
                  {t("countdown.hint", { defaultValue: "点图钉可钉到桌面" })}
                </span>
              </div>
              <CountdownPanel />
            </div>

            {/* 剪贴板历史 */}
            <div className="rounded-xl border border-paper-deep/40 bg-paper/50 px-5 py-4">
              <div className="flex items-baseline justify-between mb-3">
                <h3 className="text-[12px] font-medium text-ink-soft">
                  {t("clipboard.title", { defaultValue: "剪贴板历史" })}
                </h3>
                <span className="text-[10px] text-ink-ghost">
                  {t("clipboard.hint", { defaultValue: "纯本地保存" })}
                </span>
              </div>
              <ClipboardPanel />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
