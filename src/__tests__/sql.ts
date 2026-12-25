import { PgDialect } from "drizzle-orm/pg-core";

const dialect = new PgDialect();

export function compileSql(condition: unknown): { sql: string; params: unknown[] } {
  const compiled = dialect.sqlToQuery(condition as never);
  return { sql: compiled.sql, params: compiled.params as unknown[] };
}
