export interface Countdown {
  id: string;
  /** 事件名称，如「期末考试」「高数 DDL」 */
  title: string;
  /** 目标日期 YYYY-MM-DD */
  date: string;
  /** 可选的具体时刻 HH:mm */
  time?: string;
  /** 颜色标记 */
  color: string | null;
  /** 是否在桌面磁贴显示 */
  pinned: boolean;
  createdAt: string;
}

export interface CountdownInput {
  title: string;
  date: string;
  time?: string;
  color?: string | null;
  pinned?: boolean;
}

export interface CountdownStatus {
  countdown: Countdown;
  /** 距离目标的整天数（按日期差，忽略时刻） */
  days: number;
  /** 是否已过期 */
  past: boolean;
  /** 是否就是今天 */
  today: boolean;
  /** 人类可读提示 */
  label: string;
}
