/** Postgres surfaces unique violations as SQLSTATE 23505 plus the constraint name. */
export function isUniqueViolation(error: unknown, constraint: string): boolean {
  if (!(typeof error === "object" && error !== null)) return false;
  const { code, constraint: violated } = error as { code?: unknown; constraint?: unknown };
  return code === "23505" && violated === constraint;
}
