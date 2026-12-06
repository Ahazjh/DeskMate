export interface FocusSession {
  id: string;
  title: string;
  /** 实际专注时长（秒） */
  seconds: number;
  startedAt: string;
  endedAt: string;
  /** 目标时长（分钟），0 表示自由计时 */
  targetMinutes: number;
  /** course / todo / free */
  kind: string;
}

export interface FocusSessionInput {
  title: string;
  seconds: number;
  startedAt: string;
  endedAt: string;
  targetMinutes: number;
  kind: string;
}
