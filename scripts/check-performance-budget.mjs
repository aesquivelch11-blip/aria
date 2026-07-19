import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Reads Vite manifest.json and validates chunk sizes against budgets.
 * Export checkBudget() for testability.
 */

const CAPS = { main: 500000, capture: 25000, notes: 350000 };

export function checkBudget(manifest) {
  const entries = Object.entries(manifest);

  // Find entry points
  const mainEntry = entries.find(
    ([key, val]) =>
      val.isEntry && (key.includes("index.html") || key.includes("main")),
  );
  const captureEntry = entries.find(
    ([key, val]) => val.isEntry && key.includes("capture"),
  );

  // Find notes/editor dynamic chunks
  const notesChunks = entries.filter(
    ([key]) => key.includes("NotesView") || key.includes("NoteEditor"),
  );

  const errors = [];

  if (!mainEntry)
    errors.push(
      "Missing main entry — expected an isEntry key matching index.html or main",
    );
  else {
    const size = mainEntry[1].size;
    if (size > CAPS.main)
      errors.push(
        `main entry ${mainEntry[0]}: ${size} bytes exceeds cap of ${CAPS.main}`,
      );
  }

  if (!captureEntry)
    errors.push(
      "Missing capture entry — expected an isEntry key containing 'capture'",
    );
  else {
    const size = captureEntry[1].size;
    if (size > CAPS.capture)
      errors.push(
        `capture entry ${captureEntry[0]}: ${size} bytes exceeds cap of ${CAPS.capture}`,
      );
  }

  if (notesChunks.length === 0)
    errors.push(
      "Missing notes chunk — expected a key containing NotesView or NoteEditor",
    );
  else {
    for (const [key, val] of notesChunks) {
      if (val.size > CAPS.notes)
        errors.push(
          `notes chunk ${key}: ${val.size} bytes exceeds cap of ${CAPS.notes}`,
        );
    }
  }

  if (errors.length > 0) throw new Error(errors.join("\n"));
}

// CLI entry point: reads manifest.json and checks budgets
const __filename = fileURLToPath(import.meta.url);
if (process.argv[1] === __filename) {
  const manifestPath = resolve(process.cwd(), "dist", ".vite", "manifest.json");
  let raw;
  try {
    raw = readFileSync(manifestPath, "utf-8");
  } catch {
    console.error(`Manifest not found at ${manifestPath}. Run a build first.`);
    process.exit(1);
  }
  const manifest = JSON.parse(raw);

  // Augment manifest entries with size from actual file on disk
  const distDir = resolve(process.cwd(), "dist");
  for (const [key, entry] of Object.entries(manifest)) {
    const filePath = resolve(distDir, entry.file);
    try {
      entry.size = statSync(filePath).size;
    } catch {
      // file not on disk yet — skip size check for this entry
    }
  }

  try {
    checkBudget(manifest);
    console.log("Performance budget check passed.");
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}
