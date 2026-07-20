import { invoke } from "@tauri-apps/api/core";
import * as metaRepo from "../db/repositories/meta";

export const DEFAULT_HOTKEY = "Ctrl+Shift+Space";

/** Registers `hotkey` as the global quick-capture shortcut. Returns the active shortcut string. */
export async function registerCaptureHotkey(hotkey: string): Promise<string> {
  return invoke<string>("set_capture_shortcut", { shortcut: hotkey });
}

/** Returns the Rust-managed active capture shortcut, or the default when none is set. */
export async function getActiveCaptureHotkey(): Promise<string> {
  return (
    (await invoke<string | null>("get_capture_shortcut")) ?? DEFAULT_HOTKEY
  );
}

/**
 * Applies the hotkey saved in `_meta` at startup. Rust registers the default at
 * launch, so this only acts on a saved non-default value. Never throws — a bad
 * saved hotkey must not break app startup.
 */
export async function applySavedHotkey(): Promise<void> {
  try {
    const saved = await metaRepo.getMeta("hotkey");
    if (saved && saved !== DEFAULT_HOTKEY) {
      await registerCaptureHotkey(saved);
    }
  } catch (error) {
    console.error("Failed to apply saved capture hotkey", error);
  }
}
