import { BUSINESS_TIME_ZONE } from "./index.ts";

const dayMilliseconds = 86_400_000;
const isoDate = /^\d{4}-\d{2}-\d{2}$/;
const bangkokFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: BUSINESS_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

export function dateOnly(value: string): Date {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!isoDate.test(value) || !Number.isFinite(date.getTime()) || date.getUTCFullYear() < 1 || date.toISOString().slice(0, 10) !== value) {
    throw new RangeError("Invalid calendar date");
  }
  return date;
}

export function dateString(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addCalendarDays(value: string, days: number): string {
  const result = new Date(dateOnly(value).getTime() + days * dayMilliseconds);
  if (!Number.isSafeInteger(days) || !Number.isFinite(result.getTime()) || result.getUTCFullYear() < 1 || result.getUTCFullYear() > 9999) {
    throw new RangeError("Calendar date out of range");
  }
  return dateString(result);
}

export function calendarDaysBetween(from: string, to: string): number {
  return (dateOnly(to).getTime() - dateOnly(from).getTime()) / dayMilliseconds;
}

export function bangkokDateTimeLocal(now = new Date()): string {
  const parts = Object.fromEntries(bangkokFormatter.formatToParts(now).map(part => [part.type, part.value]));
  return `${parts.year.padStart(4, "0")}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function bangkokDate(now = new Date()): string {
  return bangkokDateTimeLocal(now).slice(0, 10);
}

export function formatThaiDate(value: string): string {
  return new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeZone: "UTC" }).format(dateOnly(value));
}

export function formatThaiDateTime(value: string): string {
  return new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: BUSINESS_TIME_ZONE }).format(new Date(value));
}
