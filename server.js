const express = require('express');
const path = require('node:path');
const { initializeDatabase, saveDatabase } = require('./database');
const {
    validateBooking,
    hasOverlap,
    dateIsValid,
    getFreeSlots
} = require('./booking-logic');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const PAGE_SIZE = 10;

app.use(express.json({ limit: '20kb' }));
app.use(express.static(path.join(__dirname, 'public')));

let db;

function getRows(sql, params = []) {
    const statement = db.prepare(sql);
    const rows = [];

    try {
        statement.bind(params);
        while (statement.step()) {
            rows.push(statement.getAsObject());
        }
        return rows;
    } finally {
        // Always release the SQL.js statement, even if binding or reading fails.
        statement.free();
    }
}

function getOne(sql, params = []) {
    return getRows(sql, params)[0] || null;
}

function getPaginationNumber(value, fallback) {
    if (value === undefined) return fallback;
    if (!/^\d+$/.test(String(value))) return null;

    const number = Number(value);
    return Number.isSafeInteger(number) && number >= 1 ? number : null;
}

app.get('/rooms', (req, res) => {
    res.json(getRows('SELECT id, name, capacity FROM rooms ORDER BY id'));
});

app.get('/bookings', (req, res) => {
    const page = getPaginationNumber(req.query.page, 1);
    if (!page) {
        return res.status(400).json({ error: 'Page must be a positive whole number.' });
    }

    const conditions = [];
    const params = [];

    if (req.query.roomId !== undefined && req.query.roomId !== '') {
        const roomId = getPaginationNumber(req.query.roomId, null);
        if (!roomId) {
            return res.status(400).json({ error: 'roomId must be a positive whole number.' });
        }
        conditions.push('bookings.room_id = ?');
        params.push(roomId);
    }

    if (req.query.date !== undefined && req.query.date !== '') {
        if (!dateIsValid(String(req.query.date))) {
            return res.status(400).json({ error: 'date must use the YYYY-MM-DD format.' });
        }
        conditions.push('substr(bookings.start_time, 1, 10) = ?');
        params.push(String(req.query.date));
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const count = getOne(`
        SELECT COUNT(*) AS total
        FROM bookings
        ${whereClause}
    `, params).total;

    const bookings = getRows(`
        SELECT bookings.*, rooms.name AS room_name, rooms.capacity AS room_capacity
        FROM bookings
        JOIN rooms ON rooms.id = bookings.room_id
        ${whereClause}
        ORDER BY bookings.start_time ASC, bookings.id ASC
        LIMIT ? OFFSET ?
    `, [...params, PAGE_SIZE, (page - 1) * PAGE_SIZE]);

    res.json({
        bookings,
        page,
        pageSize: PAGE_SIZE,
        total: count,
        totalPages: Math.ceil(count / PAGE_SIZE)
    });
});

app.post('/bookings', (req, res) => {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
        return res.status(400).json({ error: 'Request body must be a JSON object.' });
    }

    const roomId = Number(req.body.room_id);
    if (!Number.isSafeInteger(roomId) || roomId < 1) {
        return res.status(404).json({ error: 'Meeting room not found.' });
    }

    const room = getOne('SELECT id, name, capacity FROM rooms WHERE id = ?', [roomId]);
    if (!room) {
        return res.status(404).json({ error: 'Meeting room not found.' });
    }

    const validationError = validateBooking(req.body, room);
    if (validationError) {
        return res.status(400).json({ error: validationError });
    }

    const startTime = new Date(req.body.start_time).toISOString();
    const endTime = new Date(req.body.end_time).toISOString();

    // This check and insert run synchronously in one event-loop turn.
    // BEGIN IMMEDIATE also makes the intent explicit for SQLite.
    db.run('BEGIN IMMEDIATE TRANSACTION');

    try {
        const existing = getRows(`
            SELECT start_time, end_time
            FROM bookings
            WHERE room_id = ?
              AND start_time < ?
              AND end_time > ?
        `, [roomId, endTime, startTime]);

        if (hasOverlap(existing, startTime, endTime)) {
            db.run('ROLLBACK');
            return res.status(409).json({
                error: 'This room is already booked during the selected time.'
            });
        }

        const insert = db.prepare(`
            INSERT INTO bookings
            (room_id, booked_by, title, attendees, start_time, end_time, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `);

        insert.run([
            roomId,
            req.body.booked_by.trim(),
            req.body.title.trim(),
            Number(req.body.attendees),
            startTime,
            endTime,
            new Date().toISOString()
        ]);
        insert.free();

        const insertedId = getOne('SELECT last_insert_rowid() AS id').id;
        db.run('COMMIT');
        saveDatabase(db);

        const booking = getOne(`
            SELECT bookings.*, rooms.name AS room_name, rooms.capacity AS room_capacity
            FROM bookings
            JOIN rooms ON rooms.id = bookings.room_id
            WHERE bookings.id = ?
        `, [insertedId]);

        return res.status(201).json(booking);
    } catch (error) {
        db.run('ROLLBACK');
        console.error('Booking transaction failed:', error);
        return res.status(500).json({ error: 'The booking could not be saved.' });
    }
});

app.delete('/bookings/:id', (req, res) => {
    const id = getPaginationNumber(req.params.id, null);
    if (!id) {
        return res.status(404).json({ error: 'Booking not found.' });
    }

    const existing = getOne('SELECT id FROM bookings WHERE id = ?', [id]);
    if (!existing) {
        return res.status(404).json({ error: 'Booking not found.' });
    }

    db.run('DELETE FROM bookings WHERE id = ?', [id]);
    saveDatabase(db);
    return res.status(204).end();
});

app.get('/rooms/:id/free-slots', (req, res) => {
    const roomId = getPaginationNumber(req.params.id, null);
    if (!roomId) {
        return res.status(400).json({ error: 'Room ID must be a positive whole number.' });
    }

    const room = getOne('SELECT id FROM rooms WHERE id = ?', [roomId]);
    if (!room) {
        return res.status(404).json({ error: 'Meeting room not found.' });
    }

    const date = String(req.query.date || '');
    if (!dateIsValid(date)) {
        return res.status(400).json({ error: 'date is required and must use YYYY-MM-DD.' });
    }

    const dayStart = `${date}T09:00:00.000Z`;
    const dayEnd = `${date}T18:00:00.000Z`;
    const bookings = getRows(`
        SELECT start_time, end_time
        FROM bookings
        WHERE room_id = ?
          AND start_time < ?
          AND end_time > ?
        ORDER BY start_time ASC
    `, [roomId, dayEnd, dayStart]);

    return res.json({
        roomId,
        date,
        timezone: 'UTC',
        freeSlots: getFreeSlots(bookings, date)
    });
});

app.use((error, req, res, next) => {
    if (error instanceof SyntaxError && error.status === 400 && 'body' in error) {
        return res.status(400).json({ error: 'Request body must contain valid JSON.' });
    }
    console.error(error);
    return res.status(500).json({ error: 'An unexpected server error occurred.' });
});

app.use((req, res) => {
    res.status(404).json({ error: 'Endpoint not found.' });
});

async function startServer() {
    try {
        db = await initializeDatabase();
        app.listen(PORT, () => {
            console.log(`Server is running at http://localhost:${PORT}`);
        });
    } catch (error) {
        console.error('Could not start the server:', error);
        process.exit(1);
    }
}

if (require.main === module) {
    startServer();
}

module.exports = { app, startServer };