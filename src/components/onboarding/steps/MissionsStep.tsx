import { Plus, X } from "lucide-react";
import { useRef, useState } from "react";
import { IconButton } from "../../../components/ui/IconButton";
import * as missionsRepo from "../../../db/repositories/missions";
import { MISSION_CATEGORIES } from "../../../lib/goalGuidance";
import { Button } from "../../ui/Button";
import { SelectInput, TextInput } from "../../ui/InputField";

interface MissionsStepProps {
  onNext: () => void;
}

interface MissionDraft {
  id: number;
  title: string;
  category: string;
}

export function MissionsStep({ onNext }: MissionsStepProps) {
  const nextIdRef = useRef(1);
  const [missions, setMissions] = useState<MissionDraft[]>([
    { id: 0, title: "", category: "Health" },
  ]);

  const handleSave = async () => {
    for (const m of missions) {
      if (m.title.trim()) {
        await missionsRepo.createMission({
          title: m.title.trim(),
          description: "",
          category: m.category,
        });
      }
    }
    onNext();
  };

  const addMission = () =>
    setMissions([
      ...missions,
      { id: nextIdRef.current++, title: "", category: "Personal" },
    ]);
  const removeMission = (i: number) =>
    setMissions(missions.filter((_, idx) => idx !== i));

  return (
    <div>
      <h2 className="mb-2 text-center text-2xl font-semibold text-text">
        What are your life directions?
      </h2>
      <p className="mb-2 text-center text-sm text-text-secondary">
        Missions are infinite — you don't reach them, you live them.
      </p>
      <p className="mb-6 text-center text-xs text-text-tertiary">
        Optional — skip if you want to start with just tasks.
      </p>

      <div className="space-y-3">
        {missions.map((m, i) => (
          <div key={m.id} className="flex items-center gap-2">
            <SelectInput
              value={m.category}
              onChange={(e) => {
                const n = [...missions];
                n[i].category = e.target.value;
                setMissions(n);
              }}
              density="compact"
              className="w-32 focus:outline-none"
            >
              {MISSION_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectInput>
            <TextInput
              type="text"
              value={m.title}
              placeholder="e.g., Build my fitness and vitality"
              onChange={(e) => {
                const n = [...missions];
                n[i].title = e.target.value;
                setMissions(n);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && i === missions.length - 1)
                  addMission();
              }}
              className="flex-1 placeholder:text-text-tertiary focus:border-accent focus:outline-none"
            />
            {missions.length > 1 && (
              <IconButton
                variant="danger"
                label="Remove mission"
                onClick={() => removeMission(i)}
                icon={<X size={14} />}
              />
            )}
          </div>
        ))}
        <Button variant="ghost" onClick={addMission}>
          <Plus size={14} strokeWidth={1.5} /> Add another
        </Button>
      </div>

      <div className="mt-6 flex justify-between">
        <Button variant="ghost" onClick={onNext}>
          Skip for now
        </Button>
        <Button onClick={handleSave}>Continue</Button>
      </div>
    </div>
  );
}
