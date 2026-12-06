import { invoke } from "@tauri-apps/api/core";
import type { FocusSession, FocusSessionInput } from "./types";

export function focusSessions(): Promise<FocusSession[]> {
  return invoke("focus_sessions");
}

export function focusAdd(input: FocusSessionInput): Promise<FocusSession> {
  return invoke("focus_add", { input });
}

export function focusRemove(id: string): Promise<void> {
  return invoke("focus_remove", { id });
}

export function focusClear(): Promise<void> {
  return invoke("focus_clear");
}
