import { formatDate, getGreeting } from "../lib/utils";
import { Card, CardTitle } from "../components/ui/Card";
import { CheckSquare, Calendar, Sparkles } from "lucide-react";

export function HomeView() {
  const now = new Date();
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-sm text-text-tertiary">{formatDate(now)}</p>
        <h2 className="font-serif text-3xl text-text">{getGreeting(now)}</h2>
      </div>
      <div className="rounded-card border border-border bg-surface px-6 py-4">
        <div className="flex items-center gap-2">
          <Sparkles size={16} strokeWidth={1.5} className="text-accent" />
          <input type="text" placeholder="What matters today?"
            className="w-full bg-transparent font-serif text-lg text-text placeholder:text-text-tertiary focus:outline-none" />
        </div>
      </div>
      <Card>
        <CardTitle><div className="flex items-center gap-2"><CheckSquare size={18} strokeWidth={1.5} />Today's Tasks</div></CardTitle>
        <p className="text-sm text-text-tertiary">No tasks for today. Add one to get started.</p>
      </Card>
      <Card>
        <CardTitle><div className="flex items-center gap-2"><Calendar size={18} strokeWidth={1.5} />Today's Schedule</div></CardTitle>
        <p className="text-sm text-text-tertiary">No events today. Connect your calendar in Settings.</p>
      </Card>
    </div>
  );
}
