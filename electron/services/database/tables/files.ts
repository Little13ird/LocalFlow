export const createFilesTable = `CREATE TABLE IF NOT EXISTS files(
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    taskId TEXT,
    name TEXT,
    path TEXT,
    size INTEGER,
    type TEXT,
    modifyTime INTEGER,
    scanTime INTEGER,
    hash TEXT,
    changeState TEXT
    )`
