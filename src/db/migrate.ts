/// <reference lib="esnext" />

import { readFileSync } from "node:fs"
import { join } from "node:path"

import Database_, { type Database } from "better-sqlite3";
import { db } from "./db.ts";

export const migrate = () => migrateTo(db,
  readFileSync(join(import.meta.dirname, "schema.sql"), { encoding: 'utf-8' }))

export const migrateTo = (realDB: Database, schema: string) => {
  const pristineDB = new Database_(":memory:")
  pristineDB.exec(schema)

  try {
    realDB.pragma("foreign_keys = 0")
    
    // DROP VIEWS
    realDB.transaction(() => {
      const realViews =
        realDB.prepare<unknown[], { name: string }>(/* sql */ `
          SELECT name FROM sqlite_master WHERE type = 'view'
        `).all()
      
      for (const {name} of realViews) {
        realDB.exec(/* sql */ `DROP VIEW ${name}`)
      }

      // TABLES
      
      const pristineTables = Object.fromEntries(
        pristineDB.prepare<unknown[], { name: string, sql: string }>(/* sql */ `
          SELECT name, sql FROM sqlite_master
          WHERE type = 'table' AND name != 'sqlite_sequence'
        `).all().map(({ name, sql }) => [name, sql])
      )
      const realTables = Object.fromEntries(
        realDB.prepare<unknown[], { name: string, sql: string }>(/* sql */ `
          SELECT name, sql FROM sqlite_master
          WHERE type = 'table' AND name != 'sqlite_sequence'
        `).all().map(({ name, sql }) => [name, sql])
      )
      
      const addedTables = keyset(pristineTables).difference(keyset(realTables))
      const removedTables = keyset(realTables).difference(keyset(pristineTables))
      const keptTables = keyset(pristineTables).difference(addedTables)
      
      console.log("Migrating tables: ", { addedTables, removedTables, keptTables })

      for (const tableName of addedTables) {
        realDB.exec(pristineTables[tableName])
      }
      
      for (const tableName of removedTables) {
        realDB.exec(/* sql */ `DROP TABLE ${tableName}`)
      }
      
      for (const tableName of keptTables) {
        migrateTable(tableName, pristineTables[tableName], realDB, pristineDB)
      }
      
      // INDEXES (not indices)
      
      const pristineIndexes = Object.fromEntries(
        pristineDB.prepare<unknown[], { name: string, sql: string }>(/* sql */ `
          SELECT name, sql FROM sqlite_master
          WHERE type = 'index'
        `).all().map(({ name, sql }) => [name, sql])
      )
      const realIndexes = Object.fromEntries(
        realDB.prepare<unknown[], { name: string, sql: string }>(/* sql */ `
          SELECT name, sql FROM sqlite_master
          WHERE type = 'index'
        `).all().map(({ name, sql }) => [name, sql])
      )
      const addedIndexes = keyset(pristineIndexes).difference(keyset(realIndexes))
      const removedIndexes = keyset(realIndexes).difference(keyset(pristineIndexes))
      const keptIndexes = keyset(pristineIndexes).difference(addedIndexes)
      
      for (const indexName of removedIndexes) {
        realDB.exec(/* sql */ `DROP INDEX ${indexName}`)
      }

      for (const indexName of addedIndexes) {
        realDB.exec(pristineIndexes[indexName])
      }
      
      for (const indexName of keptIndexes) {
        if (realIndexes[indexName] !== pristineIndexes[indexName]) {
          realDB.exec(/* sql */ `DROP INDEX ${indexName}`)
          realDB.exec(pristineIndexes[indexName])
        }
      }
      
      // VIEWS

      const pristineViews =
        pristineDB.prepare<unknown[], { name: string, sql: string }>(/* sql */ `
          SELECT name, sql FROM sqlite_master
          WHERE type = 'view'
        `).all()
      
      for (const { name, sql } of pristineViews) {
        realDB.exec(sql)
      }
      
      // VALIDATE
      
      if ((realDB.pragma("foreign_key_check") as any[]).length) {
        throw new Error("Migrated DB fails foreign key check")
      }
    })()

  } finally {
    realDB.pragma("foreign_keys = 1")
  }
}

const migrateTable = (tableName: string, schema: string, realDB: Database, pristineDB: Database) => {
  const realSchema = realDB.prepare<string, { sql: string }>(/* sql */`
    SELECT sql FROM sqlite_master
    WHERE type = 'table' AND name = ?;
  `).get(tableName)!.sql
  console.log({ realSchema: sqlNormalize(realSchema), schema: sqlNormalize(schema) })
  if (sqlNormalize(realSchema) === sqlNormalize(schema)) return
  
  const pristineColumns = pristineDB.pragma(`table_info(${tableName})`) as ColumnInfo[]
  const realColumns = realDB.pragma(`table_info(${tableName})`) as ColumnInfo[]
  const keptColumns = new Set(pristineColumns.map(it => it.name))
    .intersection(new Set(realColumns.map(it => it.name)))
  
  console.log(`Migrating ${tableName}:`, { schema, pristineColumns, realColumns, keptColumns })
  
  const tempTableName = `${tableName}__migration_tmp`
  const tempSchema = replaceWord(schema, tableName, tempTableName)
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

const keyset = <T extends keyof any>(obj: Record<T, unknown>) => new Set(Object.keys(obj))

const replaceWord = (
  s: string,
  word: string,
  replacer: string,
) => s.replaceAll(
  new RegExp(String.raw`\b${RegExp.escape(word)}\b`, "g"),
  replacer
)
