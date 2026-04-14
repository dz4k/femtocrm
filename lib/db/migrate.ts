/// <reference lib="esnext" />

import { readFileSync } from "node:fs"
import { join } from "node:path"

import { Database } from "./db.ts";
import { transact } from "./transact.ts";

export const migrate = (db: Database) => migrateTo(
  db,
  readFileSync(join(import.meta.dirname, "schema.sql"), { encoding: 'utf-8' })
)

export const migrateTo = (realDB: Database, schema: string) => {
  const pristineDB = new Database(":memory:")
  pristineDB.exec(schema)

  try {
    realDB.exec(/* sql */ `PRAGMA foreign_keys = 0`)
    transact(realDB, () => {

      // DROP VIEWS

      realDB.prepare(/* sql */ `
        SELECT name FROM sqlite_master WHERE type = 'view'
      `).all().forEach(({ name }) => realDB.exec(/* sql */ `DROP VIEW ${name}`))

      // MIGRATE TABLES
      
      const pristineTables = namedRowsToObject(
        pristineDB.prepare(/* sql */ `
          SELECT name, sql FROM sqlite_master
          WHERE type = 'table' AND name != 'sqlite_sequence'
        `).all() as SqliteMaster[])
      const realTables = namedRowsToObject(
        realDB.prepare(/* sql */ `
          SELECT name, sql FROM sqlite_master
          WHERE type = 'table' AND name != 'sqlite_sequence'
        `).all() as SqliteMaster[])
      const tables = keysDiff(realTables, pristineTables)
      console.log("Migrating tables: ", tables)

      tables.added.forEach(table => realDB.exec(pristineTables[table].sql))
      tables.removed.forEach(table => realDB.exec(/* sql */ `DROP TABLE ${table}`))
      tables.kept.forEach(table => migrateTable(
        table,
        realTables[table].sql, pristineTables[table].sql,
        realDB, pristineDB
      ))
      
      // MIGRATE INDEXES (not indices)
      
      const pristineIndexes = namedRowsToObject(
        pristineDB.prepare(/* sql */ `
          SELECT name, sql FROM sqlite_master WHERE type = 'index'
        `).all() as SqliteMaster[])
      const realIndexes = namedRowsToObject(
        realDB.prepare(/* sql */ `
          SELECT name, sql FROM sqlite_master WHERE type = 'index'
        `).all() as SqliteMaster[])

      const indexes = keysDiff(realIndexes, pristineIndexes)

      for (const indexName of indexes.removed)
        realDB.exec(/* sql */ `DROP INDEX ${indexName}`)
      for (const indexName of indexes.added)
        realDB.exec(pristineIndexes[indexName].sql)
      for (const indexName of indexes.kept) {
        if (realIndexes[indexName].sql !== pristineIndexes[indexName].sql) {
          realDB.exec(/* sql */ `DROP INDEX ${indexName}`)
          realDB.exec(pristineIndexes[indexName].sql)
        }
      }
      
      // RECREATE VIEWS

      (pristineDB.prepare(/* sql */ `
        SELECT name, sql FROM sqlite_master WHERE type = 'view'
      `).all() as SqliteMaster[]).forEach(({ sql }) => realDB.exec(sql))
      
      // VALIDATE
      
      if (realDB.prepare("PRAGMA foreign_key_check").all().length) {
        throw new Error("Migrated DB fails foreign key check")
      }
    })()

  } catch (e) {
    console.error("Migration failed:", e)
  } finally {
    realDB.exec("PRAGMA foreign_keys = 1")
  }
}

const migrateTable = (
  tableName: string,
  realSchema: string,
  pristineSchema: string,
  realDB: Database,
  pristineDB: Database,
) => {
  if (sqlNormalize(realSchema) === sqlNormalize(pristineSchema)) return
  
  const pristineColumns = (pristineDB.prepare(`PRAGMA table_info(${tableName})`).all() as ColumnInfo[]).map(c => c.name)
  const realColumns = (realDB.prepare(`PRAGMA table_info(${tableName})`).all() as ColumnInfo[]).map(c => c.name)
  const keptColumns = new Set(pristineColumns).intersection(new Set(realColumns))
  
  console.log(`Migrating ${tableName}:`, { schema: pristineSchema, pristineColumns, realColumns, keptColumns })
  
  const tempTableName = `${tableName}__migration_tmp`
  const tempSchema = replaceWord(pristineSchema, tableName, tempTableName)
  console.log("Creating temp table:", { tempTableName, tempSchema })
  realDB.exec(tempSchema)
  
  // Move data
  const moveCols = keptColumns.keys().toArray().join(", ")
  realDB.exec(/* sql */ `
    INSERT INTO ${tempTableName} (${moveCols})
    SELECT ${moveCols} FROM ${tableName};
  `)
  
  realDB.exec(/* sql */ `DROP TABLE ${tableName}`)
  realDB.exec(/* sql */ `ALTER TABLE ${tempTableName} RENAME TO ${tableName}`)
}

type SqliteMaster = {
  name: string
  sql: string
}

type ColumnInfo = {
  cid: number
  name: string
  type: string
  notnull: 0 | 1
  dflt_value: string | null
}

const sqlNormalize = (sql: string) => sql
  .replace(/--[^\n]*\n/g, '')
  .replace(/\s+/g, ' ')
  .replace(/\s*([(),])\s*/g, '$1')
  .replace(/"(\w+)"/g, '$1')

const namedRowsToObject = <T extends { name: string }>(rows: T[]) => {
  const result = {} as Record<string, T>
  rows.forEach((row) => result[row.name] = row)
  return result
}

const keysDiff = (
  x0: Record<string, unknown>,
  x1: Record<string, unknown>,
) => {
  const added = new Set<string>(), removed = new Set<string>(), kept = new Set<string>()
  for (const key in x1) (key in x0 ? kept : added).add(key)
  for (const key in x0) if (!(key in x1)) removed.add(key)
  return { added, kept, removed }
}

const replaceWord = (
  s: string,
  word: string,
  replacer: string,
) => s.replaceAll(
  // @ts-expect-error RegExp.escape absolutely exists you buffoon
  new RegExp(String.raw`\b${RegExp.escape(word)}\b`, "g"),
  replacer
)
