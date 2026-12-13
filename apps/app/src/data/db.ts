import Dexie, { type EntityTable, type Table } from "dexie";
import { rekeyBooks } from "./book-id";
import type { Reflection } from "./reflections";
import type { Annotation, Book, EventRow, FileRow, MetaRow, Position, SettingRow } from "./types";

export class GeodoDb extends Dexie {
  books!: EntityTable<Book, "id">;
  files!: EntityTable<FileRow, "sha256">;
  positions!: Table<Position, [string, string]>;
  annotations!: EntityTable<Annotation, "id">;
  events!: EntityTable<EventRow, "id">;
  settings!: EntityTable<SettingRow, "key">;
  meta!: EntityTable<MetaRow, "key">;
  reflections!: EntityTable<Reflection, "id">;

  constructor(name = "geodo") {
    super(name);
    this.version(1).stores({
      books: "id, sha256, lastOpenedAt, updatedAt, deletedAt",
      files: "sha256",
      positions: "[bookId+deviceId], bookId",
      annotations: "id, bookId, updatedAt, deletedAt",
      events: "id, type, at",
    });
    this.version(2)
      .stores({
        books: "id, sha256, lastOpenedAt, updatedAt, deletedAt, dirty",
        positions: "[bookId+deviceId], bookId, dirty",
        annotations: "id, bookId, updatedAt, deletedAt, dirty",
        events: "id, type, at, dirty",
        settings: "key, dirty",
        meta: "key",
      })
      .upgrade(async (tx) => {
        for (const name of ["books", "positions", "annotations", "events"] as const) {
          await tx.table(name).toCollection().modify({ dirty: 1 });
        }
      });
    this.version(3).upgrade(async (tx) => {
      await rekeyBooks({ books: tx.table("books"), positions: tx.table("positions"), annotations: tx.table("annotations"), events: tx.table("events") });
    });
    this.version(4).stores({
      reflections: "id, status, createdAt, deletedAt, dirty",
    });
  }
}

export const db = new GeodoDb();
