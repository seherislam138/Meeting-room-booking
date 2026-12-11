const DAY_START_MINUTES = 9 * 60;
const DAY_END_MINUTES = 18 * 60;
const MIN_DURATION_MINUTES = 15;
const MAX_DURATION_MINUTES = 4 * 60;

function parseDateTime(value) {
    if (typeof value !== 'string' || value.trim() === '') return null;

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return null;

    return date;
}

function validateBooking(data, room, now = new Date()) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        return 'Please provide booking details.';
    }

    if (!room) return 'Please select a valid meeting room.';

    const bookedBy = typeof data.booked_by === 'string' ? data.booked_by.trim() : '';
    const title = typeof data.title === 'string' ? data.title.trim() : '';
    const attendees = Number(data.attendees);
    const start = parseDateTime(data.start_time);
    const end = parseDateTime(data.end_time);

    if (!bookedBy) return 'Please enter your name.';
    if (bookedBy.length > 100) return 'Name must be 100 characters or fewer.';
    if (!title) return 'Please enter a meeting title.';
    if (title.length > 100) return 'Meeting title must be 100 characters or fewer.';
    if (!Number.isInteger(attendees) || attendees < 1) {
        return 'Attendees must be a whole number from 1 to the room capacity.';
    }
    if (attendees > room.capacity) {
        return `This room can hold a maximum of ${room.capacity} people.`;
    }
    if (!start) return 'Please enter a valid start time.';
    if (!end) return 'Please enter a valid end time.';
    if (start.getTime() <= now.getTime()) return 'Start time must be in the future.';
    if (end.getTime() <= start.getTime()) return 'End time must be after the start time.';

    const durationMinutes = (end.getTime() - start.getTime()) / 60000;
    if (durationMinutes < MIN_DURATION_MINUTES) {
        return 'A booking must be at least 15 minutes long.';
    }
    if (durationMinutes > MAX_DURATION_MINUTES) {
        return 'A booking cannot be longer than 4 hours.';
    }

    return null;
}

function hasOverlap(existingBookings, candidateStart, candidateEnd) {
    const start = new Date(candidateStart).getTime();
    const end = new Date(candidateEnd).getTime();

    return existingBookings.some((booking) => {
        const existingStart = new Date(booking.start_time).getTime();
        const existingEnd = new Date(booking.end_time).getTime();
        return existingStart < end && existingEnd > start;
    });
}

function dateIsValid(dateString) {
    if (typeof dateString !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
        return false;
    }

    const date = new Date(`${dateString}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === dateString;
}

function getFreeSlots(bookings, dateString) {
    if (!dateIsValid(dateString)) {
        throw new Error('Date must be a valid YYYY-MM-DD value.');
    }

    const dayStart = Date.parse(`${dateString}T09:00:00.000Z`);
    const dayEnd = Date.parse(`${dateString}T18:00:00.000Z`);

    const intervals = bookings
        .map((booking) => ({
            start: new Date(booking.start_time).getTime(),
            end: new Date(booking.end_time).getTime()
        }))
        .filter((booking) => Number.isFinite(booking.start) &&
            Number.isFinite(booking.end) &&
            booking.end > dayStart &&
            booking.start < dayEnd)
        .map((booking) => ({
            start: Math.max(booking.start, dayStart),
            end: Math.min(booking.end, dayEnd)
        }))
        .sort((a, b) => a.start - b.start);

    const freeSlots = [];
    let cursor = dayStart;

    for (const booking of intervals) {
        if (booking.start > cursor) {
            freeSlots.push({
                start: new Date(cursor).toISOString(),
                end: new Date(booking.start).toISOString()
            });
        }
        cursor = Math.max(cursor, booking.end);
    }

    if (cursor < dayEnd) {
        freeSlots.push({
            start: new Date(cursor).toISOString(),
            end: new Date(dayEnd).toISOString()
        });
    }

    return freeSlots;
}

module.exports = {
    DAY_START_MINUTES,
    DAY_END_MINUTES,
    MIN_DURATION_MINUTES,
    MAX_DURATION_MINUTES,
    parseDateTime,
    validateBooking,
    hasOverlap,
    dateIsValid,
    getFreeSlots
};