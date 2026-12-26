import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "@/db/schema";
import { databaseEnv } from "./env";

type Database = ReturnType<typeof drizzle<typeof schema>>;

let instance: Database | null = null;

// Constructed on first access so importing this module never requires DATABASE_URL.
export const db: Database = new Proxy({} as Database, {
  get(_, prop) {
    if (!instance) {
      const sql = neon(databaseEnv().DATABASE_URL, { fetchOptions: { cache: "no-store" } });
      instance = drizzle(sql, { schema });
    }
    return instance[prop as keyof Database];
  },
});
