import { useState, useEffect } from "react";
import { Calendar, BookOpen, Heart, Bell } from "lucide-react";
import { Button } from "../../ui/Button";
import { MonthlyCheckIn } from "./MonthlyCheckIn";
import { AnnualReview } from "./AnnualReview";
import { WantsReview } from "./WantsReview";
import { shouldPromptMonthlyCheckIn, getMonthKey, formatDateISO } from "../../../lib/rituals";
import * as checkInsRepo from "../../../db/repositories/check_ins";
import { CheckInHistory } from "./CheckInHistory";

type RitualType = "monthly" | "annual" | "wants" | null;

export function RitualLauncher() {
  const [activeRitual, setActiveRitual] = useState<RitualType>(null);
  const [showMonthlyPrompt, setShowMonthlyPrompt] = useState(false);

  useEffect(() => {
    const checkPrompt = async () => {
      if (shouldPromptMonthlyCheckIn()) {
        const monthKey = getMonthKey();
        const monthlyCheckIns = await checkInsRepo.getCheckInsByType("monthly");
        const doneThisMonth = monthlyCheckIns.some(ci => ci.date.startsWith(monthKey));
        if (!doneThisMonth) setShowMonthlyPrompt(true);
      }
    };
    checkPrompt();
  }, []);

  if (activeRitual === "monthly") {
    return <MonthlyCheckIn onComplete={() => setActiveRitual(null)} onCancel={() => setActiveRitual(null)} />;
  }
  if (activeRitual === "annual") {
    return <AnnualReview onComplete={() => setActiveRitual(null)} onCancel={() => setActiveRitual(null)} />;
  }
  if (activeRitual === "wants") {
    return <WantsReview onComplete={() => setActiveRitual(null)} onCancel={() => setActiveRitual(null)} />;
  }

  return (
    <div className="space-y-3">
      {showMonthlyPrompt && (
        <div className="rounded-card border border-accent/30 bg-accent/10 p-4">
          <div className="flex items-center gap-2">
            <Bell size={16} strokeWidth={1.5} className="text-accent" />
            <span className="text-sm text-text">It's the last Friday of the month — time for a check-in.</span>
          </div>
          <Button className="mt-2" onClick={() => { setActiveRitual("monthly"); setShowMonthlyPrompt(false); }}>Start Check-in</Button>
        </div>
      )}

      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => setActiveRitual("monthly")}>
          <Calendar size={14} strokeWidth={1.5} /> Monthly Check-in
        </Button>
        <Button variant="secondary" onClick={() => setActiveRitual("wants")}>
          <Heart size={14} strokeWidth={1.5} /> Wants Review
        </Button>
        <Button variant="secondary" onClick={() => setActiveRitual("annual")}>
          <BookOpen size={14} strokeWidth={1.5} /> Annual Review
        </Button>
      </div>
      <CheckInHistory />
    </div>
  );
}
