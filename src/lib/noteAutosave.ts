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

export function createNoteAutosaveController(
  save: (snapshot: NoteSaveSnapshot) => Promise<void>,
  delayMs = 1000,
): NoteAutosaveController {
  let pending: NoteSaveSnapshot | null = null;
  let failed: NoteSaveSnapshot | null = null;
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
      // Do not replace a later edit for this same note; it contains all newer text.
      if (pending === null) failed = snapshot;
      throw error;
    }
  };

  return {
    schedule(snapshot) {
      pending = snapshot;
      if (failed?.noteId === snapshot.noteId) failed = null;
      clearTimer();
      timer = setTimeout(() => {
        void flush().catch(() => undefined);
      }, delayMs);
    },
    flush,
    retry: flush,
    async cancel(noteId) {
      if (pending?.noteId === noteId) {
        pending = null;
        clearTimer();
      }
      if (failed?.noteId === noteId) failed = null;
      await queue;
    },
    async dispose() {
      await flush();
      clearTimer();
    },
  };
}
