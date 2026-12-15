import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "@/db/schema";
import { databaseEnv } from "./env";

let _db: ReturnType<typeof drizzle<typeof schema>> | null = null;

function getDb() {
  if (!_db) {
    const { DATABASE_URL: url } = databaseEnv();
    const sql = neon(url, {
      fetchOptions: { cache: "no-store" },
    });
    _db = drizzle(sql, { schema });
  }
  return _db;
}

const dbMethods: ReturnType<typeof getDb> = {} as ReturnType<typeof getDb>;
export const db = new Proxy<ReturnType<typeof getDb>>(dbMethods, {
  get(_, prop) {
    return getDb()[prop as keyof ReturnType<typeof getDb>];
  },
});
