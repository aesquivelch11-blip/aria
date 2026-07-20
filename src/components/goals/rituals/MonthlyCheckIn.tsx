import { ChevronRight, X } from "lucide-react";
import { useState } from "react";
import * as checkInsRepo from "../../../db/repositories/check_ins";
import {
  MONTHLY_CHECKIN_QUESTIONS,
  formatDateISO,
  getMonthKey,
} from "../../../lib/rituals";
import { useDiscardConfirmation } from "../../../lib/useDiscardConfirmation";
import { PageContainer } from "../../layout/PageContainer";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { IconButton } from "../../ui/IconButton";
import { TextArea } from "../../ui/InputField";

interface MonthlyCheckInProps {
  onComplete: () => void;
  onCancel: () => void;
}

export function MonthlyCheckIn({ onComplete, onCancel }: MonthlyCheckInProps) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<string[]>(
    Array(MONTHLY_CHECKIN_QUESTIONS.length).fill(""),
  );

  const initialAnswers = Array(MONTHLY_CHECKIN_QUESTIONS.length).fill("");
  const dirty = JSON.stringify(answers) !== JSON.stringify(initialAnswers);
  const { requestDiscard, discardDialog } = useDiscardConfirmation({
    dirty,
    onDiscard: onCancel,
  });

  const handleNext = () => {
    if (step < MONTHLY_CHECKIN_QUESTIONS.length - 1) {
      setStep(step + 1);
    } else {
      handleSave();
    }
  };

  const handleSave = async () => {
    const content = MONTHLY_CHECKIN_QUESTIONS.map(
      (q, i) => `## ${q}\n\n${answers[i] || "_(no answer)_"}\n`,
    ).join("\n");
    await checkInsRepo.createCheckIn({
      type: "monthly",
      date: formatDateISO(),
      content_markdown: content,
    });
    onComplete();
  };

  const progress = `${step + 1} / ${MONTHLY_CHECKIN_QUESTIONS.length}`;

  return (
    <PageContainer>
      {discardDialog}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-serif text-2xl text-text">Monthly Check-in</h2>
          <p className="text-xs text-text-tertiary">{progress}</p>
        </div>
        <IconButton
          label="Close"
          onClick={requestDiscard}
          icon={<X size={18} />}
        />
      </div>

      <Card variant="elevated">
        <p className="mb-4 font-serif text-lg text-text">
          {MONTHLY_CHECKIN_QUESTIONS[step]}
        </p>
        <TextArea
          value={answers[step]}
          onChange={(e) => {
            const next = [...answers];
            next[step] = e.target.value;
            setAnswers(next);
          }}
          placeholder="Take a moment to reflect..."
          autoFocus
          rows={6}
          density="roomy"
          className="placeholder:text-text-tertiary focus:border-accent focus:outline-none"
        />
        <div className="mt-4 flex justify-end gap-2">
          {step > 0 && (
            <Button variant="ghost" onClick={() => setStep(step - 1)}>
              Back
            </Button>
          )}
          <Button onClick={handleNext}>
            {step < MONTHLY_CHECKIN_QUESTIONS.length - 1 ? (
              <>
                Next <ChevronRight size={14} strokeWidth={1.5} />
              </>
            ) : (
              "Complete"
            )}
          </Button>
        </div>
      </Card>
    </PageContainer>
  );
}
