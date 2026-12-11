# Part B — Written Questions

These are study drafts to help me prepare for the live review. I will read each explanation, check it against my own understanding and rewrite it in my own words before submission, as the assessment requires.

## 1. What is printed, in what order, and why?

**Predicted output:**

```text
A
D
F
C
E
B
```

`A` runs first because it is synchronous. The timer schedules `B` as a task. The promise callback schedules `C` as a microtask. The async function immediately prints `D`; `await null` pauses the rest of that function and schedules `E` as a microtask. Then synchronous code prints `F`. After the current call stack finishes, microtasks run before timer tasks, so `C` and then `E` print. Finally, the timer callback prints `B`.

## 2. What is printed? Give two different fixes so it prints 0, 1, 2.

The original code prints `3` three times. `var` has function scope, so all callbacks refer to the same `i`. The loop finishes and changes `i` to 3 before the timer callbacks run.

**Fix 1 — use `let`:**

```js
for (let i = 0; i < 3; i++) {
  setTimeout(() => console.log(i), 100);
}
```

`let` creates a separate loop binding for each iteration.

**Fix 2 — use an IIFE to capture the value:**

```js
for (var i = 0; i < 3; i++) {
  ((value) => {
    setTimeout(() => console.log(value), 100);
  })(i);
}
```

Each IIFE call receives the current value and stores it in its own parameter.

## 3. Find the problems in the route and rewrite it.

Problems:
- `db.query` is asynchronous, but the code does not use `await`.
- The SQL query concatenates user input, allowing SQL injection.
- It does not validate the supplied name.
- It returns the wrong value if `rows` is still a Promise.
- It has no error handling.

A safer version, assuming the database library supports parameter placeholders and returns a Promise:

```js
app.get('/bookings', async (req, res) => {
  try {
    const name = String(req.query.name || '').trim();

    if (!name || name.length > 100) {
      return res.status(400).json({ error: 'A valid name is required.' });
    }

    const rows = await db.query(
      'SELECT * FROM bookings WHERE booked_by = ?',
      [name]
    );

    return res.json(rows);
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Could not load bookings.' });
  }
});
```

The `?` placeholder keeps the value separate from SQL code. The `await` waits for the database result.

## 4. What is the difference between PUT and PATCH? Which methods are idempotent?

`PUT` replaces the target resource with the representation sent by the client. `PATCH` changes only the fields included in the request. For example, PUT may send the full booking record, while PATCH may only change its title.

An operation is idempotent when repeating the same request has the same intended effect as making it once. GET, PUT and DELETE are defined as idempotent. PATCH can be idempotent depending on the patch operation. POST is not generally idempotent because repeating it may create another booking.

## 5. Explain status codes 400, 401, 403, 404 and 409.

- **400 Bad Request:** The request is invalid, such as missing required input or an invalid date.
- **401 Unauthorized:** Authentication is missing or invalid; the user needs to prove their identity.
- **403 Forbidden:** The server understands the request, but the authenticated user is not allowed to perform it.
- **404 Not Found:** The requested resource does not exist, such as an unknown room or booking.
- **409 Conflict:** The request conflicts with the current state of the resource, such as booking a room during an already reserved interval.

These codes help the client understand what went wrong and respond appropriately.

## 6. How do XSS and SQL injection differ? How does your code prevent each?

SQL injection happens when untrusted input is treated as part of an SQL command. This project uses prepared SQL statements with placeholders and parameters, so input values are not joined into the SQL text.

Cross-site scripting (XSS) happens when untrusted content is interpreted as executable browser code. The frontend creates elements and assigns user-provided titles and names using `textContent`, rather than inserting them as HTML. Server-side validation also checks values, but validation alone is not a replacement for safe SQL parameters or safe output handling.

## 7. What is a database index? Which one would you add to your bookings table, and what does it cost?

An index is an additional data structure that helps the database find rows without scanning the whole table. For this application, an index on `(room_id, start_time, end_time)` can help searches for bookings in a particular room and time range. An index on `start_time` can help ordering and date-related queries.

Indexes use extra disk and memory space. They also make inserts, updates and deletes a little slower because the database must maintain the index. I would measure query performance before adding more indexes.

## 8. When would you choose a hash map over an array? Give the time complexity of lookup in each.

I would use an array when order matters or I need to process items one by one. Searching an unsorted array by value takes O(n) time because I may inspect every item.

I would use a hash map when I frequently need to find a value by a unique key, such as booking ID. Average lookup is O(1), although collisions can make it slower in some cases. A hash map uses extra memory for its key-value structure.

## 9. Two users book the same room and slot within a millisecond. Trace what your code does. Can both succeed?

In this project, the server handles the overlap check and insert synchronously inside one SQLite transaction. The first request checks the existing bookings and inserts its row before the next request can run this synchronous section in the same Node.js process. The second request then sees the first row and receives HTTP 409. Therefore, both should not succeed in this single-process setup.

This is not a complete multi-server guarantee. With multiple independent server processes, the database must enforce concurrency using a shared database and an appropriate transaction/locking strategy.

## 10. The bookings table grows to 5 million rows and the list takes 8 seconds to load. How do you find the cause, and what do you change?

First, I would measure the time spent in the API, SQL query and browser rendering separately. I would inspect the query plan with SQLite `EXPLAIN QUERY PLAN`, check whether indexes are used and look for unnecessary full-table scans. I would keep pagination, select only required columns, add indexes that match common filters and sorting, and avoid loading every booking at once. I would also check network payload size and browser rendering. I would compare timings before and after each change instead of guessing.

## 11. A user changes the date filter quickly and an older response arrives last. What goes wrong, and how do you fix it?

The older response may overwrite the newer results, so the page can show bookings for the wrong date. One fix is to cancel the previous fetch using `AbortController` whenever a new filter request starts. Another is to give each request an increasing sequence number and only render a response if its number is still the latest. This project uses the request-number approach.

## 12. Your app now runs on 3 servers behind a load balancer. Which parts of your design could break?

If each server keeps its own local SQLite file, bookings can differ between servers. Two servers could also check for conflicts at nearly the same time and both insert a booking. Local in-memory state and local files are not shared. I would use one shared database service, enforce conflict prevention with database transactions or constraints/locking, and avoid relying on process memory for shared state. I would also add health checks and central logging.

## 13. Users in Karachi and London book the same room. How should times be stored and displayed?

I would store timestamps in UTC in the database so the same instant has one consistent representation. The user interface would convert UTC to the user's selected or detected time zone for display and convert the user's input back to UTC before sending it to the server. I would use a time-zone-aware library or the platform's `Intl` APIs to handle daylight-saving changes. The room's business-hours time zone should also be stored as configuration.

## 14. The server saves a booking, but the network drops before the response arrives and the user retries. What happens, and how would you improve it?

The first request may have succeeded even though the client did not receive its response. Retrying a normal POST could create a second booking if the new request does not conflict. I would add an idempotency key generated by the client and store it with the result under a unique database constraint. If the same key is received again, the server returns the original result instead of creating another booking. The client can also show a pending state and refresh the booking list after an uncertain response.
