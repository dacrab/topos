export const PAGE_SIZE = 20;

export function pageParams(page: string | undefined): { currentPage: number; offset: number } {
  const parsed = Number(page);
  const currentPage =
    Number.isSafeInteger(parsed) && parsed > 0 && parsed <= Number.MAX_SAFE_INTEGER / PAGE_SIZE
      ? parsed
      : 1;
  return { currentPage, offset: (currentPage - 1) * PAGE_SIZE };
}

export function parseBoundedInt(
  raw: string | null | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  if (!raw?.trim()) return fallback;
  const parsed = Number(raw);
  if (!Number.isSafeInteger(parsed)) return fallback;
  return Math.min(Math.max(parsed, min), max);
}
