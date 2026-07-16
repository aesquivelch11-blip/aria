/**
 * Check if a given date is the last Friday of its month.
 */
export function isLastFridayOfMonth(date: Date = new Date()): boolean {
  if (date.getDay() !== 5) return false; // Not Friday (0=Sunday, 5=Friday)
  // Check if there's another Friday after this one in the same month
  const nextWeek = new Date(date);
  nextWeek.setDate(date.getDate() + 7);
  return nextWeek.getMonth() !== date.getMonth();
}

/**
 * Check if the monthly check-in should be prompted today.
 * Returns true if it's the last Friday of the month and the user hasn't done a check-in this month.
 * (The "hasn't done" check is done by the caller using the check_ins repo.)
 */
export function shouldPromptMonthlyCheckIn(date: Date = new Date()): boolean {
  return isLastFridayOfMonth(date);
}

import { formatLocalDateKey } from "./dateTime";

/**
 * Format a date as YYYY-MM-DD.
 */
export function formatDateISO(date: Date = new Date()): string {
  return formatLocalDateKey(date);
}

/**
 * Get the current month key (YYYY-MM) for checking if a monthly check-in exists.
 */
export function getMonthKey(date: Date = new Date()): string {
  return date.toISOString().slice(0, 7);
}

export const MONTHLY_CHECKIN_QUESTIONS = [
  "What really matters right now? Are my Big Goals still aligned with this?",
  "Are my Daily Systems aligned with my Big Goals?",
  "Am I in danger of running afoul of my Anti-Goals?",
  "Am I attached to the outcome of my goals, or holding the intention while letting go of the outcome?",
];

export const ANNUAL_REVIEW_QUESTIONS = [
  "What did I change my mind on this year?",
  "What created energy this year?",
  "What drained energy this year?",
  "What were the Boat Anchors in my life?",
  "What did I not do because of fear?",
  "What were my greatest hits and worst misses?",
  "What did I learn this year?",
];
