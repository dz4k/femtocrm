import Database from "better-sqlite3"

const db = new Database(
  process.env.DATABASE,
  {},
)

db.pragma('journal_mode = WAL')
db.function("uuid4", () => crypto.randomUUID())

export { db }
export type { Database } from "better-sqlite3"
