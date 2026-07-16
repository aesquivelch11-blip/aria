export interface NoteSaveSnapshot {
  noteId: number;
  title: string;
  content: string;
}

export interface NoteAutosaveController {
  schedule(snapshot: NoteSaveSnapshot): void;
  flush(): Promise<void>;
  cancel(noteId: number): Promise<void>;
  dispose(): Promise<void>;
}

export function createNoteAutosaveController(
  save: (snapshot: NoteSaveSnapshot) => Promise<void>,
  delayMs = 1000,
): NoteAutosaveController {
  let pending: NoteSaveSnapshot | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let queue: Promise<void> = Promise.resolve();

  const clearTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
  };

  const flush = async () => {
    clearTimer();
    const snapshot = pending;
    if (!snapshot) {
      await queue;
      return;
    }
    pending = null;
    const run = queue.then(() => save(snapshot));
    queue = run.catch(() => undefined);
    await run;
  };

  return {
    schedule(snapshot) {
      pending = snapshot;
      clearTimer();
      timer = setTimeout(() => { void flush(); }, delayMs);
    },
    flush,
    async cancel(noteId) {
      if (pending?.noteId === noteId) {
        pending = null;
        clearTimer();
      }
      await queue;
    },
    async dispose() {
      await flush();
      clearTimer();
    },
  };
}
