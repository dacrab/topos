export const PAGE_SIZE = 20;

export function pageParams(page: string | undefined): { currentPage: number; offset: number } {
  const parsed = Number(page);
  const currentPage = Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, 10_000) : 1;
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

/** Runs a page of rows plus its total count in one round trip. */
export async function paginate<T>(
  page: string | undefined,
  rows: (limit: number, offset: number) => Promise<T[]>,
  total: () => Promise<{ count: number }[]>,
): Promise<{ items: T[]; currentPage: number; totalPages: number; total: number }> {
  const { currentPage, offset } = pageParams(page);
  const [items, [totalRow]] = await Promise.all([rows(PAGE_SIZE, offset), total()]);
  const found = totalRow?.count ?? 0;
  return { items, currentPage, totalPages: Math.ceil(found / PAGE_SIZE), total: found };
}
