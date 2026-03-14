# A-ERP — Backend REST API Reference

Base URL: `http://localhost:3001/api`

All responses are JSON. Write and delete endpoints require the `x-api-secret` header.

---

## Authentication

Protected endpoints check the `x-api-secret` request header against the `API_SECRET` value in `server/.env`.

```
x-api-secret: your_secret_here
```

If `API_SECRET` is not set in `.env`, all endpoints are open (development mode).

---

## Endpoints

### GET `/api/health`
Health check. Returns DB connection status.

**Response**
```json
{
  "status": "ok",
  "database": "aerp_db",
  "atlas": "connected",
  "time": "2026-03-14T10:00:00.000Z"
}
```

---

### POST `/api/timetables/save`
Save a complete generation result to MongoDB Atlas.
Called automatically by the frontend after every successful optimizer run.

**Headers**
```
Content-Type: application/json
x-api-secret: your_secret_here
```

**Request Body**
```json
{
  "label": "Generation — 14/3/2026 (CSE, ECE, IT)",
  "generatedAt": "2026-03-14T10:00:00.000Z",
  "stats": {
    "sections": 72,
    "sessions": 864,
    "conflicts": 0,
    "elapsed": 12.4,
    "depts": ["Aeronautics", "CSE", "ECE", "EEE", "IT", "Mechanical", "Civil"]
  },
  "timetables": {
    "CSE|2|A": {
      "dept": "CSE", "sem": 2, "sec": "A",
      "grid": {
        "Monday|0": {
          "c": { "id": "2CS2101", "name": "Programming for Problem Solving", "short": "C Prog" },
          "type": "Theory",
          "facId": "FAC-CSE2101",
          "room": "LR-012",
          "day": "Monday", "slot": 0, "slotLabel": "8:00–9:00"
        }
      }
    }
  },
  "datasets": {
    "courses": 795,
    "faculty": 187,
    "rooms": 150,
    "holidays": 21
  }
}
```

**Response 201**
```json
{
  "message": "Timetable saved successfully.",
  "id": "65f1a2b3c4d5e6f7a8b9c0d1",
  "sections": 72,
  "savedAt": "2026-03-14T10:00:05.123Z"
}
```

---

### GET `/api/timetables`
List all saved generations (summary only, no grid data).

**Response**
```json
{
  "count": 3,
  "generations": [
    {
      "_id": "65f1a2b3c4d5e6f7a8b9c0d1",
      "label": "Generation — 14/3/2026 (CSE, ECE, IT)",
      "generatedAt": "2026-03-14T10:00:00.000Z",
      "savedAt": "2026-03-14T10:00:05.123Z",
      "stats": { "sections": 72, "sessions": 864, "conflicts": 0, "elapsed": 12.4 },
      "datasets": { "courses": 795, "faculty": 187, "rooms": 150, "holidays": 21 },
      "sections": [
        { "key": "CSE|2|A", "dept": "CSE", "sem": 2, "sec": "A", "sessionCount": 12 }
      ]
    }
  ]
}
```

---

### GET `/api/timetables/:id`
Fetch a single generation with full grid data.

**Parameters**
- `id` — MongoDB ObjectId string

**Response 200** — Full document including all section grids

**Response 404**
```json
{ "error": "Timetable generation not found." }
```

---

### DELETE `/api/timetables/:id`
Delete a saved generation.

**Headers**
```
x-api-secret: your_secret_here
```

**Response 200**
```json
{ "message": "Timetable deleted.", "id": "65f1a2b3c4d5e6f7a8b9c0d1" }
```

**Response 404**
```json
{ "error": "Timetable not found." }
```

---

### GET `/api/timetables/:id/export`
Export a generation as a CSV file download.

**Response** — `text/csv` file attachment

CSV columns: `Department, Semester, Section, Day, Time, Course, Type, Faculty, Room`

---

## Error Responses

All errors return JSON with an `error` field:

```json
{ "error": "Human-readable error message." }
```

| Status | Meaning |
|---|---|
| 400 | Invalid request (missing fields, bad ObjectId format) |
| 401 | Missing or invalid `x-api-secret` |
| 404 | Resource not found |
| 500 | Server or database error |
| 503 | Database not reachable (health check) |

---

## MongoDB Schema

Collection: `timetables` (in database `aerp_db`)

```json
{
  "_id": "ObjectId",
  "label": "string",
  "generatedAt": "Date",
  "savedAt": "Date",
  "stats": {
    "sections": "number",
    "sessions": "number",
    "conflicts": "number",
    "elapsed": "number",
    "depts": ["string"]
  },
  "sections": [
    {
      "key": "string",
      "dept": "string",
      "sem": "number",
      "sec": "string",
      "grid": "object",
      "sessionCount": "number"
    }
  ],
  "datasets": {
    "courses": "number",
    "faculty": "number",
    "rooms": "number",
    "holidays": "number"
  }
}
```
