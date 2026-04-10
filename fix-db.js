const Database = require('better-sqlite3');
const db = new Database('./dev.db');
db.exec('UPDATE User SET telegramId = CAST(telegramId AS INTEGER)');
console.log('Database telegramId converted to integers successfully.');
