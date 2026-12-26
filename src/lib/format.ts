import { CURRENCY } from "./config";

const DEFAULT_LOCALE = "en-US";

export function formatCurrency(value: number, locale: string = DEFAULT_LOCALE): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: CURRENCY.code,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

function toDate(date: Date | string): Date | null {
  const d = new Date(date);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatDate(date: Date | string, locale?: string): string {
  const d = toDate(date);
  return d ? d.toLocaleDateString(locale) : "—";
}

export function formatTime(date: Date | string, locale?: string): string {
  const d = toDate(date);
  return d ? d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }) : "—";
}

export function formatDateTime(date: Date | string, locale?: string): string {
  const d = toDate(date);
  return d ? d.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" }) : "—";
}
