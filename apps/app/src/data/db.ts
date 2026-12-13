import Dexie, { type EntityTable, type Table } from "dexie";
import type { Annotation, Book, EventRow, FileRow, Position } from "./types";

export class GeodoDb extends Dexie {
  books!: EntityTable<Book, "id">;
  files!: EntityTable<FileRow, "sha256">;
  positions!: Table<Position, [string, string]>;
  annotations!: EntityTable<Annotation, "id">;
  events!: EntityTable<EventRow, "id">;

  constructor(name = "geodo") {
    super(name);
    this.version(1).stores({
      books: "id, sha256, lastOpenedAt, updatedAt, deletedAt",
      files: "sha256",
      positions: "[bookId+deviceId], bookId",
      annotations: "id, bookId, updatedAt, deletedAt",
      events: "id, type, at",
    });
  }
}

export const db = new GeodoDb();
