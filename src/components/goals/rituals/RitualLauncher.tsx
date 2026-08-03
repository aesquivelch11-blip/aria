import { Bell, BookOpen, Calendar, ChevronRight, Heart } from "lucide-react";
import { useEffect, useState } from "react";
import * as checkInsRepo from "../../../db/repositories/check_ins";
import { getMonthKey, shouldPromptMonthlyCheckIn } from "../../../lib/rituals";
import { Button } from "../../ui/Button";
import { AnnualReview } from "./AnnualReview";
import { CheckInHistory } from "./CheckInHistory";
import { MonthlyCheckIn } from "./MonthlyCheckIn";
import { WantsReview } from "./WantsReview";

type RitualType = "monthly" | "annual" | "wants" | null;

export function RitualLauncher() {
  const [activeRitual, setActiveRitual] = useState<RitualType>(null);
  const [showMonthlyPrompt, setShowMonthlyPrompt] = useState(false);
  const [reviewsOpen, setReviewsOpen] = useState(false);

  useEffect(() => {
    const checkPrompt = async () => {
      if (!shouldPromptMonthlyCheckIn()) return;
      const monthKey = getMonthKey();
      const monthlyCheckIns = await checkInsRepo.getCheckInsByType("monthly");
      const doneThisMonth = monthlyCheckIns.some((checkIn) =>
        checkIn.date.startsWith(monthKey),
      );
      if (!doneThisMonth) setShowMonthlyPrompt(true);
    };
    void checkPrompt();
  }, []);

  if (activeRitual === "monthly") {
    return (
      <MonthlyCheckIn
        onComplete={() => setActiveRitual(null)}
        onCancel={() => setActiveRitual(null)}
      />
    );
  }
  if (activeRitual === "annual") {
    return (
      <AnnualReview
        onComplete={() => setActiveRitual(null)}
        onCancel={() => setActiveRitual(null)}
      />
    );
  }
  if (activeRitual === "wants") {
    return (
      <WantsReview
        onComplete={() => setActiveRitual(null)}
        onCancel={() => setActiveRitual(null)}
      />
    );
  }

  return (
    <section aria-label="Goal reviews" className="space-y-3">
      {showMonthlyPrompt && (
        <div className="rounded-card border border-accent-border-subtle bg-accent-surface-selected p-4">
          <div className="flex items-center gap-2">
            <Bell
              aria-hidden="true"
              size={16}
              strokeWidth={1.5}
              className="text-accent"
            />
            <span className="text-sm text-text">
              It's the last Friday of the month — time for a check-in.
            </span>
          </div>
          <Button
            className="mt-2"
            onClick={() => {
              setActiveRitual("monthly");
              setShowMonthlyPrompt(false);
            }}
          >
            Start Check-in
          </Button>
        </div>
      )}

      <Button
        variant="ghost"
        className="text-text-tertiary"
        aria-expanded={reviewsOpen}
        aria-controls="goal-reviews-panel"
        onClick={() => setReviewsOpen((open) => !open)}
      >
        <BookOpen aria-hidden="true" size={14} strokeWidth={1.5} />
        Reviews
        <ChevronRight
          aria-hidden="true"
          size={14}
          data-open={reviewsOpen ? "true" : "false"}
          className="motion-disclosure-icon"
        />
      </Button>

      {reviewsOpen && (
        <div
          id="goal-reviews-panel"
          className="motion-disclosure-enter space-y-4"
        >
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() => setActiveRitual("monthly")}
            >
              <Calendar aria-hidden="true" size={14} strokeWidth={1.5} />{" "}
              Monthly Check-in
            </Button>
            <Button
              variant="secondary"
              onClick={() => setActiveRitual("wants")}
            >
              <Heart aria-hidden="true" size={14} strokeWidth={1.5} /> Wants
              Review
            </Button>
            <Button
              variant="secondary"
              onClick={() => setActiveRitual("annual")}
            >
              <BookOpen aria-hidden="true" size={14} strokeWidth={1.5} /> Annual
              Review
            </Button>
          </div>
          <CheckInHistory />
        </div>
      )}
    </section>
  );
}
