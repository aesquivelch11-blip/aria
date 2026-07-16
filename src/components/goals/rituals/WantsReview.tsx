import { useState } from "react";
import { Button } from "../../ui/Button";
import { IconButton } from "../../ui/IconButton";
import { Card } from "../../ui/Card";
import { X, Plus, Check, RotateCcw, Trash2 } from "lucide-react";
import { PageContainer } from "../../layout/PageContainer";
import { formatDateISO } from "../../../lib/rituals";
import { useDiscardConfirmation } from "../../../lib/useDiscardConfirmation";
import * as checkInsRepo from "../../../db/repositories/check_ins";

interface WantEntry {
  text: string;
  category: "money" | "power" | "pleasure" | "honor" | "other";
  decision: "keep" | "release" | "reframe" | "";
}

const IDOLS = ["money", "power", "pleasure", "honor", "other"];

interface WantsReviewProps {
  onComplete: () => void;
  onCancel: () => void;
}

export function WantsReview({ onComplete, onCancel }: WantsReviewProps) {
  const [wants, setWants] = useState<WantEntry[]>([{ text: "", category: "money", decision: "" }]);
  const [reflection, setReflection] = useState("");

  const initialWants = [{ text: "", category: "money" as const, decision: "" as const }];
  const dirty = JSON.stringify(wants) !== JSON.stringify(initialWants) || reflection !== "";
  const { requestDiscard, discardDialog } = useDiscardConfirmation({ dirty, onDiscard: onCancel });

  const handleSave = async () => {
    let content = "## Wants Review — Reverse Bucket List\n\n";
    content += "Listed my current wants and attachments. For each, decided: keep, release, or reframe.\n\n";
    for (const w of wants) {
      if (w.text.trim()) {
        content += `- **${w.text}** (${w.category}) → ${w.decision || "undecided"}\n`;
      }
    }
    content += `\n## Reflection\n\n${reflection || "_(no reflection)_"}\n`;
    await checkInsRepo.createCheckIn({ type: "wants_review", date: formatDateISO(), content_markdown: content });
    onComplete();
  };

  const addWant = () => {
    setWants([...wants, { text: "", category: "other", decision: "" }]);
  };

  return (
    <PageContainer className="motion-view-enter">
      {discardDialog}
      <div className="flex items-center justify-between">
        <h2 className="font-serif text-2xl text-text">Wants Review</h2>
        <IconButton label="Close" onClick={requestDiscard} icon={<X size={18} />} />
      </div>

      <div className="rounded-card border border-accent/20 bg-accent/5 p-4">
        <p className="text-sm text-text-secondary">
          List your current wants and attachments — the things you find yourself craving.
          For each, decide: <strong>keep</strong> (it serves you), <strong>release</strong> (let it go), or <strong>reframe</strong> (shift from extrinsic to intrinsic).
          This is Arthur Brooks' reverse bucket list — manage your wants, not your haves.
        </p>
      </div>

      <Card variant="elevated">
        <div className="space-y-3">
          {wants.map((want, i) => (
            <div key={i} className="flex items-center gap-2">
              <select
                value={want.category}
                onChange={(e) => { setWants(prev => prev.map((w, j) => j === i ? { ...w, category: e.target.value as WantEntry["category"] } : w)); }}
                className="rounded-button border border-border bg-surface px-2 py-1.5 text-xs text-text"
              >
                {IDOLS.map((id) => <option key={id} value={id}>{id}</option>)}
              </select>
              <input
                type="text" value={want.text}
                onChange={(e) => { setWants(prev => prev.map((w, j) => j === i ? { ...w, text: e.target.value } : w)); }}
                placeholder="What do you want?" className="flex-1 rounded-input border border-border bg-surface px-3 py-1.5 text-sm text-text focus:outline-none"
              />
              <div className="flex gap-1" role="group" aria-label={`Decision for want ${i + 1}`}>
                {(["keep", "release", "reframe"] as const).map((d) => (
                  <button key={d} aria-pressed={want.decision === d} onClick={() => { setWants(prev => prev.map((w, j) => j === i ? { ...w, decision: w.decision === d ? "" as const : d } : w)); }}
                    className={`rounded-button px-2 py-1.5 text-xs transition-colors ${
                      want.decision === d ? "bg-accent text-accent-foreground" : "bg-surface text-text-secondary hover:text-text"
                    }`}>{d}</button>
                ))}
              </div>
            </div>
          ))}
          <Button variant="ghost" onClick={addWant}><Plus size={14} strokeWidth={1.5} /> Add Want</Button>
        </div>

        <div className="mt-4">
          <label className="mb-1 block text-xs font-medium text-text-secondary">Reflection</label>
          <textarea value={reflection} onChange={(e) => setReflection(e.target.value)}
            placeholder="What did you notice? What will you release?" rows={3}
            className="w-full rounded-input border border-border bg-surface px-3 py-2 text-sm text-text focus:outline-none" />
        </div>

        <div className="mt-4 flex justify-end">
          <Button onClick={handleSave}>Complete Review</Button>
        </div>
      </Card>
    </PageContainer>
  );
}
