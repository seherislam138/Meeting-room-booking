const initSqlJs = require('sql.js');
const fs = require('node:fs');
const path = require('node:path');

const databasePath = path.join(__dirname, 'meeting_rooms.sqlite');

async function initializeDatabase() {
    const SQL = await initSqlJs();
    let db;

    if (fs.existsSync(databasePath)) {
        const savedFile = fs.readFileSync(databasePath);
        db = new SQL.Database(new Uint8Array(savedFile));
    } else {
        db = new SQL.Database();
    }

    db.run('PRAGMA foreign_keys = ON');

    db.run(`
        CREATE TABLE IF NOT EXISTS rooms (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            capacity INTEGER NOT NULL CHECK (capacity > 0)
        )
    `);

    db.run(`
        CREATE TABLE IF NOT EXISTS bookings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            room_id INTEGER NOT NULL,
            booked_by TEXT NOT NULL,
            title TEXT NOT NULL,
            attendees INTEGER NOT NULL CHECK (attendees > 0),
            start_time TEXT NOT NULL,
            end_time TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (room_id) REFERENCES rooms(id)
        )
    `);

    const countResult = db.exec('SELECT COUNT(*) AS total FROM rooms');
    const roomCount = countResult[0].values[0][0];

    if (roomCount === 0) {
        const insertRoom = db.prepare(
            'INSERT INTO rooms (name, capacity) VALUES (?, ?)'
        );
        insertRoom.run(['Conference Room A', 10]);
        insertRoom.run(['Conference Room B', 15]);
        insertRoom.run(['Meeting Room C', 6]);
        insertRoom.free();
    }

    db.run(`
        CREATE INDEX IF NOT EXISTS idx_bookings_room_start_end
        ON bookings(room_id, start_time, end_time)
    `);
    db.run(`
        CREATE INDEX IF NOT EXISTS idx_bookings_start_time
        ON bookings(start_time)
    `);

    saveDatabase(db);
    return db;
}

function saveDatabase(db) {
    const exported = db.export();
    fs.writeFileSync(databasePath, Buffer.from(exported));
}

module.exports = { initializeDatabase, saveDatabase };