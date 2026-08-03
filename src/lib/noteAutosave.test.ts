import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createAutosaveController,
  createNoteAutosaveController,
} from "./noteAutosave";

afterEach(() => vi.useRealTimers());

describe("createNoteAutosaveController", () => {
  it("saves the latest scheduled snapshot after the delay", async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockResolvedValue(undefined);
    const controller = createNoteAutosaveController(save, 1000);
    controller.schedule({ noteId: 1, title: "First", content: "a" });
    controller.schedule({ noteId: 1, title: "Latest", content: "b" });
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({
      noteId: 1,
      title: "Latest",
      content: "b",
    });
  });

  it("flushes pending content before the delay", async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockResolvedValue(undefined);
    const controller = createNoteAutosaveController(save, 1000);
    controller.schedule({ noteId: 1, title: "Draft", content: "unsaved" });
    await controller.flush();
    expect(save).toHaveBeenCalledWith({
      noteId: 1,
      title: "Draft",
      content: "unsaved",
    });
    await vi.advanceTimersByTimeAsync(1000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("does not clear a newer snapshot while an older save is in flight", async () => {
    let release!: () => void;
    const save = vi.fn().mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const controller = createNoteAutosaveController(save, 1000);
    controller.schedule({ noteId: 1, title: "First", content: "a" });
    const firstFlush = controller.flush();
    await Promise.resolve(); // let queue chain call save()
    controller.schedule({ noteId: 1, title: "Second", content: "b" });
    release();
    await firstFlush;
    const secondFlush = controller.flush();
    await Promise.resolve(); // let queue chain call save()
    release();
    await secondFlush;
    expect(save).toHaveBeenNthCalledWith(2, {
      noteId: 1,
      title: "Second",
      content: "b",
    });
  });

  it("flushes and disposes without scheduling another timer", async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const controller = createNoteAutosaveController(save, 1000);
    controller.schedule({ noteId: 1, title: "Draft", content: "body" });
    await controller.dispose();
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("cancels a pending save for the deleted note", async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockResolvedValue(undefined);
    const controller = createNoteAutosaveController(save, 1000);
    controller.schedule({ noteId: 7, title: "Delete me", content: "Draft" });

    await controller.cancel(7);
    await vi.advanceTimersByTimeAsync(1000);

    expect(save).not.toHaveBeenCalled();
  });

  it("waits for an in-flight save before cancellation resolves", async () => {
    let release!: () => void;
    const save = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const controller = createNoteAutosaveController(save, 1000);
    controller.schedule({ noteId: 7, title: "Saving", content: "Body" });
    const flush = controller.flush();
    let cancelled = false;
    const cancel = controller.cancel(7).then(() => {
      cancelled = true;
    });

    await Promise.resolve();
    expect(cancelled).toBe(false);
    release();
    await flush;
    await cancel;
    expect(cancelled).toBe(true);
  });

  it("does not cancel a pending save for another note", async () => {
    vi.useFakeTimers();
    const save = vi.fn().mockResolvedValue(undefined);
    const controller = createNoteAutosaveController(save, 1000);
    controller.schedule({ noteId: 8, title: "Keep", content: "Body" });

    await controller.cancel(7);
    await vi.advanceTimersByTimeAsync(1000);

    expect(save).toHaveBeenCalledWith({
      noteId: 8,
      title: "Keep",
      content: "Body",
    });
  });

  it("retains a failed snapshot so retry writes the same snapshot", async () => {
    const save = vi
      .fn()
      .mockRejectedValueOnce(new Error("disk full"))
      .mockResolvedValueOnce(undefined);
    const controller = createNoteAutosaveController(save, 1000);
    const snapshot = { noteId: 1, title: "Draft", content: "unsaved" };

    controller.schedule(snapshot);
    await expect(controller.flush()).rejects.toThrow("disk full");
    await controller.retry();

    expect(save).toHaveBeenNthCalledWith(1, snapshot);
    expect(save).toHaveBeenNthCalledWith(2, snapshot);
  });

  it("serializes database record snapshots and retries the latest failed snapshot", async () => {
    const save = vi
      .fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(undefined);
    const controller = createAutosaveController(
      save,
      (snapshot: { rowId: number }) => snapshot.rowId,
      1000,
    );
    const snapshot = { rowId: 7, title: "Draft", body: "Body" };

    controller.schedule(snapshot);
    await expect(controller.flush()).rejects.toThrow("offline");
    await controller.retry();

    expect(save).toHaveBeenNthCalledWith(1, snapshot);
    expect(save).toHaveBeenNthCalledWith(2, snapshot);
  });

  it("retries the newer scheduled snapshot instead of overwriting it with an older failure", async () => {
    let rejectFirst!: (error: Error) => void;
    const save = vi
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise<void>((_resolve, reject) => {
            rejectFirst = reject;
          }),
      )
      .mockResolvedValueOnce(undefined);
    const controller = createNoteAutosaveController(save, 1000);
    controller.schedule({ noteId: 1, title: "Old", content: "a" });
    const first = controller.flush();
    await Promise.resolve();
    controller.schedule({ noteId: 1, title: "New", content: "b" });
    rejectFirst(new Error("offline"));
    await expect(first).rejects.toThrow("offline");

    await controller.retry();

    expect(save).toHaveBeenLastCalledWith({
      noteId: 1,
      title: "New",
      content: "b",
    });
  });
});
