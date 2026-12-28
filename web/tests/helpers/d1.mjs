import { DatabaseSync } from 'node:sqlite';

// Minimal D1Database stand-in over node:sqlite. Covers exactly the surface the
// server code uses: prepare().bind().first()/.all()/.run() and batch().
export function createD1() {
  const db = new DatabaseSync(':memory:');

  function prepare(sql) {
    let params = [];
    const statement = {
      bind(...values) {
        params = values;
        return statement;
      },
      async first() {
        const row = db.prepare(sql).get(...params);
        return row === undefined ? null : row;
      },
      async all() {
        return { success: true, results: db.prepare(sql).all(...params) };
      },
      async run() {
        const info = db.prepare(sql).run(...params);
        return {
          success: true,
          meta: {
            changes: Number(info.changes ?? 0),
            last_row_id: Number(info.lastInsertRowid ?? 0)
          }
        };
      }
    };
    return statement;
  }

  return {
    prepare,
    async batch(statements) {
      const results = [];
      for (const statement of statements) results.push(await statement.run());
      return results;
    },
    exec(sql) {
      db.exec(sql);
      return { count: 0, duration: 0 };
    },
    sqlite: db
  };
}
