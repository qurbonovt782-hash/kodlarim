const Database = require('better-sqlite3');
const db = new Database('./dev.db');

const rows = db.prepare('SELECT id, telegramId, typeof(telegramId) as type from User').all();
console.log('Before update:', rows);

const stmt = db.prepare('UPDATE User SET telegramId = ? WHERE id = ?');
const trx = db.transaction(() => {
    for (const row of rows) {
        if (typeof row.telegramId === 'number') {
           stmt.run(Math.floor(row.telegramId), row.id);
        } else if (typeof row.telegramId === 'string' || row.type === 'real') {
           stmt.run(parseInt(row.telegramId, 10), row.id);
        }
    }
});
trx();

const after = db.prepare('SELECT id, telegramId, typeof(telegramId) as type from User').all();
console.log('After update:', after);
