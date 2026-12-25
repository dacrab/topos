export const PAGE_SIZE = 20;

export function pageParams(page: string | undefined): { currentPage: number; offset: number } {
  const currentPage = Math.max(1, Number(page) || 1);
  return { currentPage, offset: (currentPage - 1) * PAGE_SIZE };
}
