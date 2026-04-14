import { DatabaseSync } from "node:sqlite"

export const transact = <TArgs extends unknown[], TReturn>(
  db: DatabaseSync,
  f: (...args: TArgs) => TReturn,
) => (...args: TArgs): TReturn => {
  db.exec(/* sql */ `BEGIN`)
  try {
    const result = f(...args)
   	if (result && typeof result === 'object' && 'then' in result && typeof result.then === 'function') {
			throw new TypeError('Transaction function cannot return a promise');
		}
    db.exec(/* sql */ `COMMIT`)
    return result
  } catch (e) {
    if (db.isTransaction)
      db.exec(/* sql */ `ROLLBACK`)
    throw e
  }
}
