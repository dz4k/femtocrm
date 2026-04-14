import { DatabaseSync as Database } from "node:sqlite"

const db = new Database(process.env.DATABASE ?? ':memory:', {
  enableForeignKeyConstraints: true,
  allowUnknownNamedParameters: true,
})

db.exec('PRAGMA journal_mode = WAL')

db.function("uuid4", () => crypto.randomUUID())

export { db, Database }
