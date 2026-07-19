import { describe, expect, it } from "vitest";
import { checkBudget } from "./check-performance-budget.mjs";

const fixtureManifest = {
  "index.html": { file: "assets/index-abc.js", isEntry: true, size: 400000 },
  "capture.html": { file: "assets/capture-def.js", isEntry: true, size: 20000 },
  "src/views/NotesView.tsx": {
    file: "assets/NotesView-ghi.js",
    isDynamicEntry: true,
    size: 300000,
  },
  "src/components/notes/NoteEditor.tsx": {
    file: "assets/NoteEditor-jkl.js",
    isDynamicEntry: true,
    size: 80000,
  },
};

describe("checkPerformanceBudget", () => {
  it("budget checker requires main, capture, and a notes chunk", () => {
    expect(() => checkBudget(fixtureManifest)).not.toThrow();
  });

  it("throws when main exceeds 500KB", () => {
    const big = {
      ...fixtureManifest,
      "index.html": { ...fixtureManifest["index.html"], size: 600000 },
    };
    expect(() => checkBudget(big)).toThrow(/exceeds cap/);
  });

  it("throws when capture exceeds 25KB", () => {
    const big = {
      ...fixtureManifest,
      "capture.html": { ...fixtureManifest["capture.html"], size: 30000 },
    };
    expect(() => checkBudget(big)).toThrow(/exceeds cap/);
  });

  it("throws when a notes chunk exceeds 350KB", () => {
    const big = {
      ...fixtureManifest,
      "src/views/NotesView.tsx": {
        ...fixtureManifest["src/views/NotesView.tsx"],
        size: 400000,
      },
    };
    expect(() => checkBudget(big)).toThrow(/exceeds cap/);
  });

  it("throws when main entry is missing", () => {
    const { "index.html": _, ...rest } = fixtureManifest;
    expect(() => checkBudget(rest)).toThrow(/Missing main entry/);
  });

  it("throws when capture entry is missing", () => {
    const { "capture.html": _, ...rest } = fixtureManifest;
    expect(() => checkBudget(rest)).toThrow(/Missing capture entry/);
  });

  it("throws when no notes chunk is found", () => {
    const filterNotes = Object.fromEntries(
      Object.entries(fixtureManifest).filter(
        ([k]) => !k.includes("NotesView") && !k.includes("NoteEditor"),
      ),
    );
    expect(() => checkBudget(filterNotes)).toThrow(/Missing notes chunk/);
  });
});
