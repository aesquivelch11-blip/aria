import { describe, it, expect, beforeEach, vi } from "vitest";

import { mockSelect, mockExecute } from "../../test/mocks/tauri-sql";
import "../../test/mocks/tauri-sql";
import { getDb } from "../index";
import {
  getAllDatabases,
  getDatabase,
  createDatabase,
  updateDatabase,
  deleteDatabase,
  duplicateDatabase,
  reorderDatabases,
  getColumns,
  createColumn,
  updateColumn,
  deleteColumn,
  reorderColumns,
  getRows,
  createRow,
  updateRow,
  getRow,
  getDatabaseIdForRow,
  deleteRow,
  duplicateRow,
  reorderRows,
  getCells,
  getCellsForRows,
  upsertCell,
  bulkUpsertCells,
  deleteCellsForColumn,
  getViews,
  deleteView,
  getLastActiveViewId,
  setLastActiveViewId,
} from "./databases";

// Prime getDb
mockSelect.mockResolvedValueOnce([{ foreign_keys: 1 }]);

const sampleDb = {
  id: 1,
  name: "Books",
  icon: "Book",
  sort_order: 0,
  created_at: "2026-07-29T00:00:00",
  updated_at: "2026-07-29T00:00:00",
};

const sampleColumn = {
  id: 1,
  database_id: 1,
  name: "Title",
  column_type: "text" as const,
  config: "{}",
  sort_order: 0,
  created_at: "2026-07-29T00:00:00",
};

const sampleRow = {
  id: 1,
  database_id: 1,
  sort_order: 0,
  created_at: "2026-07-29T00:00:00",
  updated_at: "2026-07-29T00:00:00",
};

const sampleCell = {
  id: 1,
  row_id: 1,
  column_id: 1,
  value: "The Great Gatsby",
};

describe("databases repository", () => {
  beforeEach(async () => {
    const db = await getDb();
    await db.execute("DELETE FROM database_cells");
    await db.execute("DELETE FROM database_rows");
    await db.execute("DELETE FROM database_columns");
    await db.execute("DELETE FROM databases");
    mockSelect.mockClear();
    mockExecute.mockClear();
  });

  describe("database CRUD", () => {
    it("creates and retrieves a database", async () => {
      mockExecute.mockResolvedValue({ lastInsertId: 1 });
      mockSelect.mockResolvedValue([sampleDb]);

      const id = await createDatabase({ name: "Books", icon: "Book" });
      expect(id).toBe(1);

      const db = await getDatabase(1);
      expect(db).toEqual(sampleDb);
    });

    it("lists all databases with counts", async () => {
      mockSelect.mockResolvedValue([
        { ...sampleDb, row_count: 5, column_count: 3 },
      ]);

      const list = await getAllDatabases();
      expect(list).toHaveLength(1);
      expect(list[0].row_count).toBe(5);
      expect(list[0].column_count).toBe(3);
    });

    it("updates a database", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await updateDatabase(1, { name: "Reading List" });
      expect(mockExecute).toHaveBeenCalledWith(
        expect.stringContaining("UPDATE databases"),
        expect.arrayContaining([1, "Reading List"]),
      );
    });

    it("deletes a database", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await deleteDatabase(1);
      expect(mockExecute).toHaveBeenCalledWith(
        "DELETE FROM databases WHERE id = $1",
        [1],
      );
    });

    it("duplicates a database with its columns, rows, cells, and views", async () => {
      const srcDb = {
        id: 1,
        name: "Books",
        icon: "Book",
        sort_order: 0,
        created_at: "2026-08-06T00:00:00Z",
        updated_at: "2026-08-06T00:00:00Z",
      };
      const srcColumn = {
        id: 10,
        database_id: 1,
        name: "Status",
        column_type: "select",
        config: "{}",
        sort_order: 0,
        created_at: "2026-08-06T00:00:00Z",
      };
      const srcRow = {
        id: 20,
        database_id: 1,
        title: "Dune",
        body: "notes",
        sort_order: 0,
        created_at: "2026-08-06T00:00:00Z",
        updated_at: "2026-08-06T00:00:00Z",
      };
      const srcCell = { id: 30, row_id: 20, column_id: 10, value: "reading" };
      const srcView = {
        id: 40,
        database_id: 1,
        name: "All items",
        view_type: "table",
        config: JSON.stringify({ visibleColumnIds: [10], sort: [], filters: [], groupByColumnId: null }),
        is_system: 1,
        is_default: 1,
        sort_order: 0,
        created_at: "2026-08-06T00:00:00Z",
        updated_at: "2026-08-06T00:00:00Z",
      };

      mockSelect.mockImplementation((sql: string) => {
        if (sql.includes("FROM databases WHERE id")) return Promise.resolve([srcDb]);
        if (sql.includes("FROM database_columns")) return Promise.resolve([srcColumn]);
        if (sql.includes("FROM database_rows WHERE database_id")) return Promise.resolve([srcRow]);
        if (sql.includes("FROM database_cells WHERE row_id IN")) return Promise.resolve([srcCell]);
        if (sql.includes("FROM database_views")) return Promise.resolve([srcView]);
        return Promise.resolve([]);
      });
      mockExecute.mockResolvedValue({ lastInsertId: 2 });

      const newId = await duplicateDatabase(1);
      expect(newId).toBe(2);

      const executedSql = mockExecute.mock.calls.map((call) => call[0] as string);
      expect(executedSql.some((s) => s.includes("INSERT INTO database_rows"))).toBe(true);
      expect(executedSql.some((s) => s.includes("INSERT INTO database_cells"))).toBe(true);
      // The whole copy runs in ONE transaction (BEGIN + statements + COMMIT),
      // so the auto "All items" view is never created for a source that has
      // views — exactly one INSERT per source view.
      expect(executedSql.some((s) => s.includes("DELETE FROM database_views WHERE database_id"))).toBe(true);
      expect(
        executedSql.filter((s) => s.includes("INSERT INTO database_views")).length,
      ).toBe(1);
      // BEGIN ... COMMIT wraps everything, so a failure mid-copy rolls back.
      expect(executedSql[0]).toBe("BEGIN IMMEDIATE");
      expect(executedSql[executedSql.length - 1]).toBe("COMMIT");
    });

    it("reorders databases in one transaction", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await reorderDatabases([3, 1, 2]);

      // BEGIN + 3 UPDATEs + COMMIT = 5
      expect(mockExecute).toHaveBeenCalledTimes(5);
      expect(mockExecute).toHaveBeenCalledWith(
        "UPDATE databases SET sort_order = $1 WHERE id = $2",
        [0, 3],
      );
      expect(mockExecute).toHaveBeenCalledWith(
        "UPDATE databases SET sort_order = $1 WHERE id = $2",
        [2, 2],
      );
    });
  });

  describe("column CRUD", () => {
    it("creates and retrieves columns", async () => {
      mockExecute.mockResolvedValue({ lastInsertId: 1 });
      mockSelect.mockResolvedValue([sampleColumn]);

      const id = await createColumn({
        database_id: 1,
        name: "Title",
        column_type: "text",
        config: "{}",
      });
      expect(id).toBe(1);

      const cols = await getColumns(1);
      expect(cols).toHaveLength(1);
      expect(cols[0].name).toBe("Title");
    });

    it("updates a column", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await updateColumn(1, { name: "Book Title" });
      expect(mockExecute).toHaveBeenCalledWith(
        expect.stringContaining("UPDATE database_columns"),
        expect.arrayContaining([1, "Book Title"]),
      );
    });

    it("deletes a column", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await deleteColumn(1);
      expect(mockExecute).toHaveBeenCalledWith(
        "DELETE FROM database_columns WHERE id = $1",
        [1],
      );
    });

    it("reorders columns", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await reorderColumns(1, [3, 1, 2]);
      // BEGIN + 3 UPDATES + COMMIT = 5
      expect(mockExecute).toHaveBeenCalledTimes(5);
    });
  });

  describe("row loading", () => {
    it("loads every row (no LIMIT) when no limit option is given", async () => {
      mockSelect.mockResolvedValue([]);

      await getRows(1);

      expect(mockSelect).toHaveBeenCalledWith(
        "SELECT * FROM database_rows WHERE database_id = $1 ORDER BY sort_order ASC",
        [1],
      );
    });

    it("applies LIMIT/OFFSET only when a limit option is given", async () => {
      mockSelect.mockResolvedValue([]);

      await getRows(1, { limit: 10, offset: 5 });

      expect(mockSelect).toHaveBeenCalledWith(
        "SELECT * FROM database_rows WHERE database_id = $1 ORDER BY sort_order ASC LIMIT $2 OFFSET $3",
        [1, 10, 5],
      );
    });
  });

  describe("row CRUD", () => {
    it("creates and retrieves rows", async () => {
      mockExecute.mockResolvedValue({ lastInsertId: 1 });
      mockSelect.mockResolvedValue([sampleRow]);

      const id = await createRow(1);
      expect(id).toBe(1);

      const rows = await getRows(1);
      expect(rows).toHaveLength(1);
    });

    it("deletes a row", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await deleteRow(1);
      expect(mockExecute).toHaveBeenCalledWith(
        "DELETE FROM database_rows WHERE id = $1",
        [1],
      );
    });

    it("duplicates a row with cells", async () => {
      mockExecute.mockResolvedValue({ lastInsertId: 2 });
      mockSelect
        .mockResolvedValueOnce([sampleRow]) // getRow
        .mockResolvedValueOnce([sampleCell]); // getCells

      const newId = await duplicateRow(1);
      expect(newId).toBe(2);
    });

    it("updates a row title and body", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });
      await updateRow(1, { title: "New title", body: "New body" });
      expect(mockExecute).toHaveBeenCalledWith(
        expect.stringContaining("UPDATE database_rows"),
        expect.arrayContaining([1, "New title", "New body"]),
      );
    });

    it("resolves a database id from a row id", async () => {
      mockSelect.mockResolvedValue([{ database_id: 42 }]);
      await expect(getDatabaseIdForRow(7)).resolves.toBe(42);
      expect(mockSelect).toHaveBeenCalledWith(
        "SELECT database_id FROM database_rows WHERE id = $1",
        [7],
      );
    });

    it("gets a row by id for deep-link opening", async () => {
      mockSelect.mockResolvedValue([
        {
          id: 8,
          database_id: 3,
          title: "Deep linked row",
          body: "Body",
          sort_order: 0,
          created_at: "2026-07-30T00:00:00Z",
          updated_at: "2026-07-30T00:00:00Z",
        },
      ]);
      await expect(getRow(8)).resolves.toMatchObject({
        id: 8,
        database_id: 3,
      });
    });

    it("reorders rows", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await reorderRows(1, [2, 1, 3]);
      // BEGIN + 3 UPDATES + COMMIT = 5
      expect(mockExecute).toHaveBeenCalledTimes(5);
    });
  });

  describe("cell CRUD", () => {
    it("upserts a cell", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await upsertCell(1, 1, "The Great Gatsby");
      expect(mockExecute).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO database_cells"),
        [1, 1, "The Great Gatsby"],
      );
    });

    it("bulk upserts cells", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await bulkUpsertCells(1, [
        { columnId: 1, value: "Title" },
        { columnId: 2, value: "42" },
      ]);
      expect(mockExecute).toHaveBeenCalledTimes(2);
    });

    it("gets cells for a row", async () => {
      mockSelect.mockResolvedValue([sampleCell]);

      const cells = await getCells(1);
      expect(cells).toHaveLength(1);
      expect(cells[0].value).toBe("The Great Gatsby");
    });

    it("gets cells for multiple rows", async () => {
      mockSelect.mockResolvedValue([
        { ...sampleCell, row_id: 1 },
        { ...sampleCell, id: 2, row_id: 2, value: "1984" },
      ]);

      const map = await getCellsForRows([1, 2]);
      expect(map.size).toBe(2);
      expect(map.get(1)).toHaveLength(1);
      expect(map.get(2)).toHaveLength(1);
    });

    it("deletes cells for a column", async () => {
      mockExecute.mockResolvedValue({ changes: 1 });

      await deleteCellsForColumn(1);
      expect(mockExecute).toHaveBeenCalledWith(
        "DELETE FROM database_cells WHERE column_id = $1",
        [1],
      );
    });
  });

  describe("saved views", () => {
    it("creates the system All items view when creating a database", async () => {
      mockExecute
        .mockResolvedValueOnce({ changes: 0 }) // BEGIN IMMEDIATE
        .mockResolvedValueOnce({ lastInsertId: 10 }) // INSERT INTO databases
        .mockResolvedValue({ changes: 1 }); // INSERT view + COMMIT
      await createDatabase({ name: "Books", icon: "Book" });
      expect(mockExecute).toHaveBeenCalledWith(
        expect.stringContaining("INSERT INTO database_views"),
        expect.arrayContaining([10, "All items", "table"]),
      );
    });

    it("lists views in sort order", async () => {
      mockSelect.mockResolvedValue([{
        id: 1, database_id: 1, name: "All items", view_type: "table",
        config: "{}", is_system: 1, is_default: 1, sort_order: 0,
        created_at: "2026-07-30T00:00:00Z", updated_at: "2026-07-30T00:00:00Z",
      }]);
      await expect(getViews(1)).resolves.toHaveLength(1);
      expect(mockSelect).toHaveBeenCalledWith(
        expect.stringContaining("FROM database_views"),
        [1],
      );
    });

    it("does not delete the system view", async () => {
      mockSelect.mockResolvedValue([{ is_system: 1 }]);
      await expect(deleteView(1)).rejects.toThrow("system view");
      expect(mockExecute).not.toHaveBeenCalled();
    });
  });

  describe("last active view memory", () => {
    it("returns the stored view id as a number", async () => {
      mockSelect.mockResolvedValue([{ value: "5" }]);
      expect(await getLastActiveViewId(1)).toBe(5);
    });

    it("returns null when no view is remembered", async () => {
      mockSelect.mockResolvedValue([]);
      expect(await getLastActiveViewId(1)).toBeNull();
    });

    it("returns null when the stored value is not an integer", async () => {
      mockSelect.mockResolvedValue([{ value: "abc" }]);
      expect(await getLastActiveViewId(1)).toBeNull();
    });

    it("returns null when the stored value is an empty string", async () => {
      mockSelect.mockResolvedValue([{ value: "" }]);
      expect(await getLastActiveViewId(1)).toBeNull();
    });

    it("writes the view id under the per-database meta key", async () => {
      mockExecute.mockResolvedValue({});
      await setLastActiveViewId(3, 9);
      expect(mockExecute).toHaveBeenCalledWith(
        expect.stringContaining("INTO _meta"),
        ["db:3:lastView", "9"],
      );
    });
  });
});
