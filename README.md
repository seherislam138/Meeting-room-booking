# Meeting Room Booking System

A small full-stack meeting-room booking application for the BVC Digital Web Developer Intern Technical Assessment.

**GitHub repository:** https://github.com/seherislam138/Meeting-room-booking

## Features

- Lists three preloaded meeting rooms and their capacities.
- Creates and cancels bookings without a full page reload.
- Filters bookings by room and UTC start date, with 10 records per page sorted by start time.
- Enforces booking rules on the server: required trimmed name/title (maximum 100 characters), attendee count within room capacity, future start time, and duration from 15 minutes through 4 hours.
- Prevents overlapping bookings in the same room while allowing back-to-back bookings.
- Provides `GET /rooms/:id/free-slots?date=YYYY-MM-DD` for free intervals from 09:00 to 18:00 UTC.
- Shows loading, empty, success and error states.
- Disables the submit button while a booking request is in progress.
- Renders user-provided text with DOM `textContent`, not as HTML.

## Technology stack and development tools

| Area | Tool / technology | Purpose |
|---|---|---|
| Code editor | Visual Studio Code (or another editor) | Editing and managing project files |
| Version control | Git | Tracking changes in incremental commits |
| Repository hosting | GitHub | Hosting and sharing the source repository |
| Runtime | Node.js 20+ | Running the server and tests |
| Package manager | npm | Installing project dependencies and running scripts |
| Backend framework | Express 5 | HTTP routes and static-file serving |
| Database | SQLite through SQL.js | Persistent local relational data; SQL is written directly, with no ORM |
| Automated tests | Node.js built-in test runner (`node:test`) | Running the booking-logic tests |
| Front end | HTML5, CSS3 and vanilla JavaScript | Browser interface and API requests |

### Official documentation references

These are relevant primary references for the technologies used in this project:

- [Node.js documentation](https://nodejs.org/docs/latest/api/)
- [npm documentation](https://docs.npmjs.com/)
- [Express documentation](https://expressjs.com/en/5x/api.html)
- [SQL.js project documentation](https://github.com/sql-js/sql.js)
- [SQLite documentation](https://www.sqlite.org/docs.html)
- [MDN JavaScript documentation](https://developer.mozilla.org/en-US/docs/Web/JavaScript)
- [Git documentation](https://git-scm.com/doc)
- [GitHub Docs](https://docs.github.com/)

## Project structure

```text
Meeting-Room-Booking-Complete/
├── public/
│   ├── index.html
│   ├── app.js
│   └── style.css
├── tests/
│   └── booking-logic.test.js
├── .gitignore
├── .nvmrc
├── ANSWERS.md
├── booking-logic.js
├── database.js
├── package-lock.json
├── package.json
├── README.md
├── schema.sql
└── server.js
```

The local `meeting_rooms.sqlite` database is generated when the application first starts and is intentionally excluded from Git. `node_modules` is also excluded; dependencies are restored with npm.

## Requirements

- Node.js 20 or newer.
- npm (installed with Node.js).
- No separate database server is required. SQL.js uses SQLite in WebAssembly.

## Setup and run

1. Clone the repository or download the source files.
2. Open the project folder (the folder containing `package.json`) in Visual Studio Code or a terminal.
3. Install the exact dependency versions from the lock file:

   ```bash
   npm ci
   ```

4. Start the application:

   ```bash
   npm start
   ```

5. Open [http://localhost:3000](http://localhost:3000) in a browser.

For automatic server restart during development, run `npm run dev`. Stop the server with `Ctrl+C`.

## Run automated tests

```bash
npm test
```

The test suite uses Node.js's built-in test runner and covers booking validation, overlap boundaries, valid calendar dates, and free-slot calculations. No separate test framework is required.

## API endpoints

| Method | Endpoint | Purpose | Success | Main errors |
|---|---|---|---:|---|
| GET | `/rooms` | List rooms | 200 | — |
| GET | `/bookings?roomId=&date=&page=` | Filtered booking list; 10 per page | 200 | 400 |
| POST | `/bookings` | Create a booking | 201 | 400, 404, 409 |
| DELETE | `/bookings/:id` | Cancel a booking | 204 | 404 |
| GET | `/rooms/:id/free-slots?date=YYYY-MM-DD` | Return free intervals from 09:00–18:00 UTC | 200 | 400, 404 |

### Example booking request

```json
{
  "room_id": 1,
  "booked_by": "Ayesha Khan",
  "title": "Project discussion",
  "attendees": 5,
  "start_time": "2030-01-01T10:00:00.000Z",
  "end_time": "2030-01-01T11:00:00.000Z"
}
```

A successful creation returns HTTP 201 and the created booking. Invalid input returns 400 with a JSON error, an unknown room returns 404, and an overlapping booking returns 409. A successful cancellation returns 204 with no response body.

## Business rules and assumptions

- At least three rooms are inserted automatically when the database is first created.
- Timestamps are accepted and stored as ISO 8601 UTC strings. The browser converts local `datetime-local` values to UTC before sending them.
- The free-slots endpoint treats `date` as a UTC calendar date and the working day as 09:00–18:00 UTC. A production system should configure the room's actual time zone.
- The booking-list date filter matches the UTC date on which a booking starts.
- Login is not implemented because the assessment says it is not required.
- A booking overlaps another when `existing.start < new.end AND existing.end > new.start`. Equal end/start boundaries are allowed.
- The app is a single-process assessment demonstration. The overlap check and insert run synchronously in one event-loop turn and inside a SQLite transaction. This does not provide a distributed concurrency guarantee across multiple independent server processes.

## Free-slot algorithm and complexity

1. The API selects bookings for the requested room that intersect the 09:00–18:00 UTC working window.
2. `getFreeSlots` clips each booking to that window.
3. It sorts the intervals by start time.
4. A cursor scans from 09:00. Any gap before the next booking is added to the free-slot result, then the cursor advances to the later of its current position or that booking's end.
5. A final gap through 18:00 is added if one remains.

For `n` relevant bookings, sorting costs **O(n log n)** time and scanning costs **O(n)**, so total time complexity is **O(n log n)**. The mapped/sorted intervals and result use **O(n)** additional space. If the input is already sorted and the sort is removed, the scan itself is O(n).

## Security and error handling

- User-supplied SQL values are passed through prepared-statement parameters rather than concatenated into SQL strings.
- Server-side validation enforces the booking rules; browser validation is only a convenience.
- User-controlled text is rendered using `textContent`.
- JSON request bodies have a 20 KB limit, and malformed JSON receives a 400 response.
- SQL.js statements are released after use, including when row processing throws an error.
- Authentication, authorization and production rate limiting are outside this assessment's scope.

## Known limitations

- SQL.js loads the SQLite database into memory and writes the database file after changes. It is suitable for this small assessment, not a high-volume production service.
- The app assumes one running Node.js process. A multi-server deployment needs a shared database and database-level concurrency control.
- Working hours are fixed to UTC rather than configured per room.
- The app does not implement idempotency keys for network retries.
- The assessment asks for at least six automated tests; this project currently includes 18 booking-logic tests. API-level integration tests would be a useful next extension.

## AI assistance disclosure

OpenAI ChatGPT was used to assist with reviewing the supplied assessment requirements, identifying possible improvements, explaining code, and helping refine documentation and test coverage. The candidate remains responsible for reviewing every change, running the application and tests, and being able to explain the submitted code during the live review. This statement should be edited if it does not accurately describe the assistance actually used.

## Manual test checklist

1. Start the server and confirm that three rooms appear.
2. Submit the form with missing values and confirm that server validation rejects it.
3. Select a room and try to book more attendees than its capacity; expect a validation error.
4. Create a future booking lasting at least 15 minutes; confirm it appears in the list.
5. Try an overlapping booking in the same room; expect HTTP 409.
6. Book a different room for the same time; it should be accepted.
7. Book a slot starting exactly when an earlier booking ends; it should be accepted.
8. Filter by room and date, then clear the filters.
9. Cancel a booking and confirm the list updates without a page reload.
10. Stop and restart the server; confirm bookings remain saved locally.
11. Run `npm test` and confirm that all tests pass.
