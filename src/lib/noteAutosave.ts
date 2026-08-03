export interface NoteSaveSnapshot {
  noteId: number;
  title: string;
  content: string;
}

export interface NoteAutosaveController {
  schedule(snapshot: NoteSaveSnapshot): void;
  flush(): Promise<void>;
  retry(): Promise<void>;
  cancel(noteId: number): Promise<void>;
  dispose(): Promise<void>;
}

export type AutosaveKey = string | number;

export interface AutosaveController<T> {
  schedule(snapshot: T): void;
  flush(): Promise<void>;
  retry(): Promise<void>;
  cancel(key: AutosaveKey): Promise<void>;
  dispose(): Promise<void>;
}

export function createAutosaveController<T>(
  save: (snapshot: T) => Promise<void>,
  getKey: (snapshot: T) => AutosaveKey,
  delayMs = 1000,
): AutosaveController<T> {
  let pending: T | null = null;
  let failed: T | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let queue: Promise<void> = Promise.resolve();

  const clearTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };

  const flush = async () => {
    clearTimer();
    const snapshot = pending ?? failed;
    if (!snapshot) {
      await queue;
      return;
    }
    if (pending === snapshot) pending = null;
    if (failed === snapshot) failed = null;

    const run = queue.then(() => save(snapshot));
    queue = run.catch(() => undefined);
    try {
      await run;
    } catch (error) {
      // Do not replace a later edit for this same key; it contains all newer text.
      if (pending === null) failed = snapshot;
      throw error;
    }
  };

  return {
    schedule(snapshot) {
      pending = snapshot;
      if (failed && getKey(failed) === getKey(snapshot)) failed = null;
      clearTimer();
      timer = setTimeout(() => {
        void flush().catch(() => undefined);
      }, delayMs);
    },
    flush,
    retry: flush,
    async cancel(key) {
      if (pending && getKey(pending) === key) {
        pending = null;
        clearTimer();
      }
      if (failed && getKey(failed) === key) failed = null;
      await queue;
    },
    async dispose() {
      await flush();
      clearTimer();
    },
  };
}

export function createNoteAutosaveController(
  save: (snapshot: NoteSaveSnapshot) => Promise<void>,
  delayMs = 1000,
): NoteAutosaveController {
  const generic = createAutosaveController(
    save,
    (snapshot) => snapshot.noteId,
    delayMs,
  );
  return {
    schedule: generic.schedule,
    flush: generic.flush,
    retry: generic.retry,
    cancel: (noteId) => generic.cancel(noteId),
    dispose: generic.dispose,
  };
}
