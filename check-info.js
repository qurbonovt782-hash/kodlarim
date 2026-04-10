const Database = require('better-sqlite3');
const db = new Database('./dev.db');
console.log(db.prepare('PRAGMA table_info(User)').all());
