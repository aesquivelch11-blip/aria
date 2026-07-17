import { useState } from "react";
import { Button } from "../ui/Button";
import { Download, Upload } from "lucide-react";
import { exportNotesToFolder, importNotesFromFolder } from "../../lib/notesPort";

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return String(error);
}

export function ImportExportButtons({ onImportComplete }: { onImportComplete?: () => void }) {
  const [status, setStatus] = useState<string | null>(null);

  const handleExport = async () => {
    setStatus("Exporting...");
    try {
      const count = await exportNotesToFolder();
      setStatus(count > 0 ? `Exported ${count} notes.` : "Export cancelled.");
    } catch (e) {
      setStatus(`Export failed: ${errorMessage(e)}`);
    }
    setTimeout(() => setStatus(null), 3000);
  };

  const handleImport = async () => {
    setStatus("Importing...");
    try {
      const count = await importNotesFromFolder();
      setStatus(count > 0 ? `Imported ${count} notes.` : "Import cancelled.");
      if (count > 0) onImportComplete?.();
    } catch (e) {
      setStatus(`Import failed: ${errorMessage(e)}`);
    }
    setTimeout(() => setStatus(null), 3000);
  };

  return (
    <div className="flex items-center gap-2">
      <Button variant="ghost" onClick={handleExport} title="Export all notes as .md files (Obsidian-compatible)">
        <Download size={14} strokeWidth={1.5} /> Export
      </Button>
      <Button variant="ghost" onClick={handleImport} title="Import .md files from a folder">
        <Upload size={14} strokeWidth={1.5} /> Import
      </Button>
      {status && (
        <span
          className={
            "text-xs " +
            // ponytail: status.startsWith("Export failed"/"Import failed") is the contract
            // for distinguishing error vs info — keep in sync with both catch blocks
            (status.startsWith("Export failed") || status.startsWith("Import failed")
              ? "text-danger"
              : "text-text-tertiary")
          }
        >
          {status}
        </span>
      )}
    </div>
  );
}
