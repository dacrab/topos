type PgConstraintCode = "23505" | "23503" | "23514";

export function isConstraintViolation(
  error: unknown,
  constraint: string,
  code: PgConstraintCode = "23505",
): boolean {
  if (!(typeof error === "object" && error !== null)) return false;
  if (!("code" in error) || error.code !== code) return false;
  if ("constraint" in error && error.constraint === constraint) return true;
  return error instanceof Error && error.message.includes(constraint);
}
