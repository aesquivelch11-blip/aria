import { ChevronRight, X } from "lucide-react";
import { useState } from "react";
import * as checkInsRepo from "../../../db/repositories/check_ins";
import { ANNUAL_REVIEW_QUESTIONS, formatDateISO } from "../../../lib/rituals";
import { useDiscardConfirmation } from "../../../lib/useDiscardConfirmation";
import { PageContainer } from "../../layout/PageContainer";
import { Button } from "../../ui/Button";
import { Card } from "../../ui/Card";
import { IconButton } from "../../ui/IconButton";
import { TextArea } from "../../ui/InputField";

interface AnnualReviewProps {
  onComplete: () => void;
  onCancel: () => void;
}

export function AnnualReview({ onComplete, onCancel }: AnnualReviewProps) {
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<string[]>(
    Array(ANNUAL_REVIEW_QUESTIONS.length).fill(""),
  );

  const initialAnswers = Array(ANNUAL_REVIEW_QUESTIONS.length).fill("");
  const dirty = JSON.stringify(answers) !== JSON.stringify(initialAnswers);
  const { requestDiscard, discardDialog } = useDiscardConfirmation({
    dirty,
    onDiscard: onCancel,
  });

  const handleSave = async () => {
    const content = ANNUAL_REVIEW_QUESTIONS.map(
      (q, i) => `## ${q}\n\n${answers[i] || "_(no answer)_"}\n`,
    ).join("\n");
    await checkInsRepo.createCheckIn({
      type: "annual",
      date: formatDateISO(),
      content_markdown: content,
    });
    onComplete();
  };

  const progress = `${step + 1} / ${ANNUAL_REVIEW_QUESTIONS.length}`;

  return (
    <PageContainer>
      {discardDialog}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-serif text-2xl text-text">Annual Review</h2>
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
          {ANNUAL_REVIEW_QUESTIONS[step]}
        </p>
        <TextArea
          value={answers[step]}
          onChange={(e) => {
            const n = [...answers];
            n[step] = e.target.value;
            setAnswers(n);
          }}
          placeholder="Reflect on your year..."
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
          <Button
            onClick={() =>
              step < ANNUAL_REVIEW_QUESTIONS.length - 1
                ? setStep(step + 1)
                : handleSave()
            }
          >
            {step < ANNUAL_REVIEW_QUESTIONS.length - 1 ? (
              <>
                Next <ChevronRight size={14} />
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
