import Database from "better-sqlite3"

const db = new Database(
  process.env.DATABASE,
  {},
)

db.pragma('journal_mode = WAL')

export { db }
