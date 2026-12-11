PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS rooms (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    capacity INTEGER NOT NULL CHECK (capacity > 0)
);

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
);

CREATE INDEX IF NOT EXISTS idx_bookings_room_start_end
ON bookings(room_id, start_time, end_time);

CREATE INDEX IF NOT EXISTS idx_bookings_start_time
ON bookings(start_time);
