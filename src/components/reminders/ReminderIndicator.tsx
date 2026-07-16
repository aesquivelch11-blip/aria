import { useState, useEffect } from "react";
import { Bell } from "lucide-react";
import { Card, CardTitle } from "../ui/Card";
import { formatLocalDateKey } from "../../lib/dateTime";
import type { Task } from "../../db/types";
import * as tasksRepo from "../../db/repositories/tasks";

export function ReminderIndicator() {
  const [reminders, setReminders] = useState<Task[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        const allTasks = await tasksRepo.getAllTasks();
        const now = new Date();
        const upcoming = allTasks
          .filter(t => t.completed === 0 && t.reminder_at && t.reminder_at > now.toISOString())
          .sort((a, b) => (a.reminder_at! < b.reminder_at! ? -1 : 1))
          .slice(0, 3);
        setReminders(upcoming);
      } catch (loadError) {
        // ponytail: aside widget stays hidden on failure; polls again in 60s anyway
        console.error("ReminderIndicator failed to load", loadError);
      }
    };
    load();
    const id = setInterval(load, 60_000);
    return () => clearInterval(id);
  }, []);

  if (reminders.length === 0) return null;

  const formatTime = (iso: string) => {
    const d = new Date(iso);
    const today = formatLocalDateKey();
    const dDate = formatLocalDateKey(d);
    if (dDate === today) return `Today ${d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  };

  return (
    <Card>
      <CardTitle>
        <div className="flex items-center gap-2">
          <Bell size={18} strokeWidth={1.5} className="text-accent" />
          Upcoming Reminders
        </div>
      </CardTitle>
      <div className="space-y-2">
        {reminders.map((t) => (
          <div key={t.id} className="flex items-center justify-between">
            <span className="text-sm text-text">{t.title}</span>
            <span className="text-xs text-text-tertiary">{formatTime(t.reminder_at!)}</span>
          </div>
        ))}
      </div>
    </Card>
  );
}
