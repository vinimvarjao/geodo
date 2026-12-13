import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { fileURLToPath } from "node:url";
import pg from "pg";
import * as schema from "./schema.js";

export * from "./schema.js";
export { schema };

export type Database = ReturnType<typeof createDb>["db"];

export const migrationsFolder = fileURLToPath(new URL("../migrations", import.meta.url));

export function createDb(connectionString: string) {
  const pool = new pg.Pool({ connectionString });
  const db = drizzle(pool, { schema });
  return { db, pool };
}

export async function runMigrations(db: Database): Promise<void> {
  await migrate(db, { migrationsFolder });
}

export type User = typeof schema.users.$inferSelect;
export type NewUser = typeof schema.users.$inferInsert;
export type Device = typeof schema.devices.$inferSelect;
export type NewDevice = typeof schema.devices.$inferInsert;
export type Book = typeof schema.books.$inferSelect;
export type NewBook = typeof schema.books.$inferInsert;
export type ReadingPosition = typeof schema.readingPositions.$inferSelect;
export type NewReadingPosition = typeof schema.readingPositions.$inferInsert;
export type Annotation = typeof schema.annotations.$inferSelect;
export type NewAnnotation = typeof schema.annotations.$inferInsert;
export type GeodoEvent = typeof schema.events.$inferSelect;
export type NewGeodoEvent = typeof schema.events.$inferInsert;
export type BookFormat = (typeof schema.bookFormat.enumValues)[number];
export type AnnotationKind = (typeof schema.annotationKind.enumValues)[number];
export type Session = typeof schema.sessions.$inferSelect;
export type Setting = typeof schema.settings.$inferSelect;
export type Reflection = typeof schema.reflections.$inferSelect;
export type NewReflection = typeof schema.reflections.$inferInsert;
export type Card = typeof schema.cards.$inferSelect;
export type NewCard = typeof schema.cards.$inferInsert;
export type OAuthClient = typeof schema.oauthClients.$inferSelect;
export type OAuthToken = typeof schema.oauthTokens.$inferSelect;
