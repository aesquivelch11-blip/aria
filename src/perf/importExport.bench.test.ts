import "../test/mocks/tauri-sql";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockExecute, mockSelect } from "../test/mocks/tauri-sql";

const mocks = vi.hoisted(() => ({
  open: vi.fn(),
  save: vi.fn(),
  confirm: vi.fn(),
  readTextFile: vi.fn(),
  writeTextFile: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-dialog", () => ({
  open: mocks.open,
  save: mocks.save,
  confirm: mocks.confirm,
}));
vi.mock("@tauri-apps/plugin-fs", () => ({
  readTextFile: mocks.readTextFile,
  writeTextFile: mocks.writeTextFile,
}));

import { exportAllData, importAllData } from "../lib/dataExport";

function makeTasks(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    title: `Task ${i + 1}`,
    notes: "",
    completed: 0,
    created_at: "2026-07-14T00:00:00Z",
    project_id: null,
    goal_id: null,
    reminder_sent: 0,
    tags: "[]",
    sort_order: i,
    kanban_status: "todo",
  }));
}

function makeNotes(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    title: `Note ${i + 1}`,
    content_markdown: "x".repeat(2048),
    project_id: null,
    created_at: "2026-07-14T00:00:00Z",
    updated_at: "2026-07-14T00:00:00Z",
  }));
}

describe("import/export performance", () => {
  const tasks = makeTasks(10_000);
  const notes = makeNotes(2_000);

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.save.mockResolvedValue("C:/backups/aria-backup.json");
    mocks.open.mockResolvedValue("C:/backups/aria-backup.json");
    mocks.confirm.mockResolvedValue(true);
    mocks.writeTextFile.mockResolvedValue(undefined);
    mockExecute.mockResolvedValue({ rowsAffected: 0 });
    mockSelect.mockImplementation((sql: string) => {
      if (sql.includes("FROM tasks"))
        return Promise.resolve(tasks as unknown[]);
      if (sql.includes("FROM notes"))
        return Promise.resolve(notes as unknown[]);
      return Promise.resolve([{ foreign_keys: 1 }]);
    });
    const backup = JSON.stringify({
      exportedAt: "2026-07-14T00:00:00Z",
      version: 2,
      data: { tasks, notes },
    });
    mocks.readTextFile.mockResolvedValue(backup);
  });

  it("exports and imports 10k tasks and 2k notes within the operational budget", async () => {
    const exportStart = performance.now();
    await exportAllData();
    const exportMs = performance.now() - exportStart;

    const importStart = performance.now();
    await importAllData();
    const importMs = performance.now() - importStart;

    // ponytail: mocked DB, so this measures loop/serialization cost only.
    // Real SQLite I/O is bounded by withRestoreExclusive single-flight.
    expect(exportMs).toBeLessThanOrEqual(3_000);
    expect(importMs).toBeLessThanOrEqual(3_000);
  });
});
