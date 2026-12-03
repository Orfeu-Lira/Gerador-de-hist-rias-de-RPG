// Minimal shared simulation of the SQL operations used by the session store.
module.exports = function database() {
  const rows = new Map();
  return {rows, async query(sql, p) {
    const [sid] = p;
    const row = rows.get(sid);
    if (sql.startsWith('SELECT')) return {rows: row && row.expira > p[1] ? [{sessao: structuredClone(row.sessao)}] : []};
    let rowCount = 0;
    if (sql.startsWith('INSERT')) {
      if (!row) { rows.set(sid, {sessao: JSON.parse(p[1]), expira: p[2]}); rowCount = 1; }
    } else if (sql.startsWith('DELETE')) {
      rowCount = rows.delete(sid) ? 1 : 0;
    } else if (sql.includes('jsonb_set')) {
      if (row && row.expira > p[3]) {
        row.expira = p[1];
        row.sessao.cookie = JSON.parse(p[2]);
        rowCount = 1;
      }
    } else if (sql.startsWith('UPDATE')) {
      if (row && row.expira > p[3]) { rows.set(sid, {sessao: JSON.parse(p[1]), expira: p[2]}); rowCount = 1; }
    } else throw new Error('Unexpected SQL: ' + sql);
    return {rows: [], rowCount};
  }};
};
