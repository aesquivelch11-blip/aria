export interface CalendarEvent {
  id: string;
  title: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
}

export type CalendarSyncSource = "network" | "cache";
export type CalendarSyncIssue = "offline" | "auth-expired" | null;

export interface CalendarDayResult {
  events: CalendarEvent[];
  source: CalendarSyncSource;
  syncedAt: string | null;
  issue: CalendarSyncIssue;
}

export interface CalendarProvider {
  isConfigured(): boolean;
  authenticate(): Promise<boolean>;
  isAuthenticated(): Promise<boolean>;
  getEventsForDate(date: string): Promise<CalendarDayResult>;
  signOut(): Promise<void>;
}
