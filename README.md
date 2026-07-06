# College of Nursing Female Nawabshah Exam Portal

Online examination web app for **College of Nursing Female Nawabshah**. It includes a React frontend, protected Netlify Function API routes, server-side role checks, student test submission, automatic scoring, admin test upload, old tests, results, CSV export, and student account management.

## Features

- Original green/teal nursing-college branding and logo mark
- Public portal with Admin Login and Student Login
- Student login, active assigned tests, 30-minute default timer, auto-submit, duplicate-submit protection
- Admin dashboard with Active Test, Upload New Test, Old Tests, Results, and Students tabs
- Manual question entry and JSON test upload
- Automatic old-test movement when a new active test is published
- Server-side admin/student role validation
- Password hashing for student accounts
- Signed session tokens
- Optional result forwarding through `WEB_FORM_ENDPOINT` and `WEB_FORM_ACCESS_KEY`
- Netlify-ready build and API redirects

## Local Setup

Install dependencies:

```bash
npm install
```

Run with Netlify Functions locally:

```bash
npm run netlify:dev
```

Open:

```text
http://localhost:8888
```

Initial student account:

```text
Student ID: CNFN-001
Password: CNFN@2026
```

Local admin fallback:

```text
Username: admin
Password: admin123
```

For production, set your own admin and initial student environment variables before first deploy. After login, admin can add real student accounts from the **Students** tab.

## Netlify Deployment

1. Push this folder to a Git repository.
2. Create a new Netlify site from that repository.
3. Use these build settings:

```text
Build command: npm run build
Publish directory: dist
Functions directory: netlify/functions
```

4. Add the environment variables below in Netlify Site settings.
5. Deploy.

## Required Environment Variables

```text
ADMIN_USERNAME=your-admin-username
ADMIN_PASSWORD=your-strong-admin-password
SESSION_SECRET=your-long-random-session-secret
INITIAL_STUDENT_NAME=College Nursing Student
INITIAL_STUDENT_USERNAME=CNFN-001
INITIAL_STUDENT_PASSWORD=CNFN@2026
INITIAL_STUDENT_BATCH=BSN Batch
```

Optional result webhook integration:

```text
WEB_FORM_ENDPOINT=https://your-form-or-api-endpoint.example
WEB_FORM_ACCESS_KEY=your-private-access-key
```

`WEB_FORM_ACCESS_KEY` is used only inside Netlify Functions. It is never placed in frontend code.

## Data Storage

On Netlify, the API uses Netlify Blobs with this structure:

```json
{
  "students": [],
  "tests": [],
  "results": []
}
```

During local development, the same structure is stored at:

```text
data/local-db.json
```

That local file is ignored by Git.

## Uploading a New Test

1. Login as admin.
2. Open **Upload New Test**.
3. Add title, instructions, duration, start/end date, and questions.
4. Use **25 Question Template** to create 25 blank MCQs quickly.
5. Or import JSON with this shape:

```json
{
  "title": "Nursing Fundamentals Test",
  "instructions": "Attempt all questions.",
  "durationMinutes": 30,
  "startAt": "2026-04-05T09:00",
  "endAt": "2026-04-07T17:00",
  "active": true,
  "questions": [
    {
      "prompt": "What is the correct hand hygiene practice before patient care?",
      "options": ["Skip washing", "Use soap or sanitizer", "Reuse gloves", "Touch sterile tools first"],
      "correctOption": 1,
      "marks": 1
    }
  ]
}
```

When `active` is true and **Allow multiple active tests** is off, the previous active test is archived automatically and appears in **Old Tests**.

## Results

Admin can open **Results** to view every submitted result in one table. The table supports search, test filtering, and CSV export.

Students only see submission confirmation and their own score after submitting. They cannot access admin results, old tests, or correct answers.
