import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

const DB_FILE = path.join(process.cwd(), "data", "local-db.json");
const STORE_NAME = "exam-portal";
const DB_KEY = "db.json";
const TOKEN_TTL_SECONDS = 8 * 60 * 60;

const json = (statusCode, body, extraHeaders = {}) => ({
  statusCode,
  headers: {
    "content-type": "application/json",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "content-type, authorization",
    "access-control-allow-methods": "GET, POST, PUT, DELETE, OPTIONS",
    ...extraHeaders,
  },
  body: JSON.stringify(body),
});

const nowIso = () => new Date().toISOString();
const makeId = (prefix) =>
  `${prefix}_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`;

const sampleQuestions = Array.from({ length: 25 }, (_, index) => ({
  id: `q${index + 1}`,
  prompt:
    [
      "Which vital sign is most directly related to respiratory assessment?",
      "What is the first step before administering medication?",
      "Which practice reduces infection risk during patient care?",
      "What does CPR stand for?",
      "Which fluid is commonly used for basic wound cleaning?",
    ][index % 5] + ` (${index + 1})`,
  options: [
    "Document after the shift",
    "Follow the nursing safety protocol",
    "Skip patient identification",
    "Leave equipment uncovered",
  ],
  correctOption: 1,
  marks: 1,
}));

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = await new Promise((resolve, reject) => {
    crypto.pbkdf2(password, salt, 120000, 32, "sha256", (error, key) => {
      if (error) reject(error);
      else resolve(key.toString("hex"));
    });
  });
  return `pbkdf2$${salt}$${derived}`;
}

async function verifyPassword(password, stored) {
  if (!stored) return false;
  if (!stored.startsWith("pbkdf2$")) {
    const provided = Buffer.from(password);
    const expectedPlain = Buffer.from(stored);
    return (
      provided.length === expectedPlain.length &&
      crypto.timingSafeEqual(provided, expectedPlain)
    );
  }
  const [, salt, expected] = stored.split("$");
  const derived = await new Promise((resolve, reject) => {
    crypto.pbkdf2(password, salt, 120000, 32, "sha256", (error, key) => {
      if (error) reject(error);
      else resolve(key.toString("hex"));
    });
  });
  return crypto.timingSafeEqual(Buffer.from(derived), Buffer.from(expected));
}

function getSessionSecret() {
  return (
    process.env.SESSION_SECRET ||
    process.env.ADMIN_PASSWORD ||
    "local-development-session-secret-change-me"
  );
}

function signToken(payload) {
  const encoded = Buffer.from(
    JSON.stringify({
      ...payload,
      exp: Math.floor(Date.now() / 1000) + TOKEN_TTL_SECONDS,
    })
  ).toString("base64url");
  const signature = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${signature}`;
}

function verifyToken(token) {
  if (!token || !token.includes(".")) return null;
  const [encoded, signature] = token.split(".");
  const expected = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encoded)
    .digest("base64url");
  if (
    expected.length !== signature.length ||
    !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
  ) {
    return null;
  }
  const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  if (!payload.exp || payload.exp < Math.floor(Date.now() / 1000)) return null;
  return payload;
}

async function defaultDb() {
  const initialStudentName =
    process.env.INITIAL_STUDENT_NAME || "College Nursing Student";
  const initialStudentUsername =
    process.env.INITIAL_STUDENT_USERNAME || "CNFN-001";
  const initialStudentPassword =
    process.env.INITIAL_STUDENT_PASSWORD || "CNFN@2026";
  const initialStudentBatch =
    process.env.INITIAL_STUDENT_BATCH || "BSN Batch";
  const studentPasswordHash = await hashPassword(initialStudentPassword);
  return {
    students: [
      {
        id: "student_initial_001",
        name: initialStudentName,
        username: initialStudentUsername,
        passwordHash: studentPasswordHash,
        batch: initialStudentBatch,
        createdAt: nowIso(),
      },
    ],
    tests: [
      {
        id: "test_initial_001",
        title: "Nursing Fundamentals Test",
        instructions:
          "Attempt all questions. The timer will submit your answers automatically when time ends.",
        durationMinutes: 30,
        startAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
        endAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        active: true,
        archivedAt: null,
        assignedStudentIds: [],
        questions: sampleQuestions,
        createdAt: nowIso(),
      },
    ],
    results: [],
  };
}

async function readLocalDb() {
  try {
    const content = await fs.readFile(DB_FILE, "utf8");
    return JSON.parse(content);
  } catch {
    const seeded = await defaultDb();
    await fs.mkdir(path.dirname(DB_FILE), { recursive: true });
    await fs.writeFile(DB_FILE, JSON.stringify(seeded, null, 2));
    return seeded;
  }
}

async function writeLocalDb(db) {
  await fs.mkdir(path.dirname(DB_FILE), { recursive: true });
  await fs.writeFile(DB_FILE, JSON.stringify(db, null, 2));
}

async function getBlobStore() {
  const { getStore } = await import("@netlify/blobs");
  return getStore(STORE_NAME);
}

async function readDb() {
  if (process.env.NETLIFY === "true") {
    const store = await getBlobStore();
    const value = await store.get(DB_KEY, { type: "json" });
    if (value) return value;
    const seeded = await defaultDb();
    await store.setJSON(DB_KEY, seeded);
    return seeded;
  }
  return readLocalDb();
}

async function writeDb(db) {
  if (process.env.NETLIFY === "true") {
    const store = await getBlobStore();
    await store.setJSON(DB_KEY, db);
    return;
  }
  await writeLocalDb(db);
}

function parsePath(event) {
  const pathname = new URL(event.rawUrl || `http://localhost${event.path}`).pathname;
  return pathname
    .replace(/^\/\.netlify\/functions\/api/, "")
    .replace(/^\/api/, "")
    .replace(/^\/+/, "")
    .split("/")
    .filter(Boolean);
}

function getAuth(event) {
  const auth = event.headers.authorization || event.headers.Authorization || "";
  return verifyToken(auth.replace(/^Bearer\s+/i, ""));
}

function requireRole(event, role) {
  const session = getAuth(event);
  if (!session || session.role !== role) {
    throw Object.assign(new Error("Unauthorized"), { statusCode: 401 });
  }
  return session;
}

function effectiveStatus(test) {
  if (test.archivedAt || !test.active) return "old";
  const now = Date.now();
  if (new Date(test.startAt).getTime() > now) return "scheduled";
  if (new Date(test.endAt).getTime() < now) return "expired";
  return "active";
}

function safeTest(test) {
  return {
    ...test,
    status: effectiveStatus(test),
    questions: test.questions.map(({ correctOption, ...question }) => question),
  };
}

function cleanStudent(student) {
  const { passwordHash, ...clean } = student;
  return clean;
}

function normalizeQuestion(question, index) {
  const options = Array.isArray(question.options) ? question.options.slice(0, 4) : [];
  while (options.length < 4) options.push("");
  const correctOption = Number(question.correctOption);
  return {
    id: question.id || `q${index + 1}`,
    prompt: String(question.prompt || "").trim(),
    options: options.map((option) => String(option || "").trim()),
    correctOption: Number.isInteger(correctOption) ? correctOption : 0,
    marks: Number(question.marks || 1),
  };
}

function validateTestPayload(payload) {
  const questions = (payload.questions || []).map(normalizeQuestion);
  if (!payload.title?.trim()) throw Object.assign(new Error("Test title is required"), { statusCode: 400 });
  if (!payload.startAt || !payload.endAt) throw Object.assign(new Error("Start and end date are required"), { statusCode: 400 });
  if (new Date(payload.endAt).getTime() <= new Date(payload.startAt).getTime()) {
    throw Object.assign(new Error("End date must be after start date"), { statusCode: 400 });
  }
  if (!questions.length) throw Object.assign(new Error("At least one question is required"), { statusCode: 400 });
  questions.forEach((question, index) => {
    if (!question.prompt) throw Object.assign(new Error(`Question ${index + 1} prompt is required`), { statusCode: 400 });
    if (question.options.some((option) => !option)) {
      throw Object.assign(new Error(`Question ${index + 1} needs four options`), { statusCode: 400 });
    }
    if (question.correctOption < 0 || question.correctOption > 3) {
      throw Object.assign(new Error(`Question ${index + 1} correct answer must be option 1-4`), { statusCode: 400 });
    }
  });
  return {
    id: payload.id || makeId("test"),
    title: payload.title.trim(),
    instructions: payload.instructions || "",
    durationMinutes: Number(payload.durationMinutes || 30),
    startAt: new Date(payload.startAt).toISOString(),
    endAt: new Date(payload.endAt).toISOString(),
    active: Boolean(payload.active),
    archivedAt: payload.archivedAt || null,
    assignedStudentIds: Array.isArray(payload.assignedStudentIds)
      ? payload.assignedStudentIds
      : [],
    questions,
    createdAt: payload.createdAt || nowIso(),
  };
}

async function sendResultWebhook(result) {
  const endpoint = process.env.WEB_FORM_ENDPOINT || process.env.WEB_FORM_URL;
  const accessKey = process.env.WEB_FORM_ACCESS_KEY;
  if (!endpoint || !accessKey) return;
  try {
    await fetch(endpoint, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${accessKey}`,
      },
      body: JSON.stringify(result),
    });
  } catch (error) {
    console.error("Result webhook failed", error);
  }
}

async function handleLogin(body, db) {
  const role = body.role === "admin" ? "admin" : "student";
  if (role === "admin") {
    if (process.env.NETLIFY === "true" && !process.env.ADMIN_PASSWORD) {
      return json(500, { error: "ADMIN_PASSWORD is not configured on Netlify" });
    }
    const adminUsername = process.env.ADMIN_USERNAME || "admin";
    const adminPassword = process.env.ADMIN_PASSWORD || "admin123";
    if (body.username !== adminUsername || !(await verifyPassword(body.password || "", adminPassword))) {
      return json(401, { error: "Wrong admin username or password" });
    }
    const user = { id: "admin", name: "Administrator", username: adminUsername, role: "admin" };
    return json(200, { token: signToken(user), user });
  }

  const student = db.students.find((item) => item.username === body.username);
  if (!student || !(await verifyPassword(body.password || "", student.passwordHash))) {
    return json(401, { error: "Wrong student username or password" });
  }
  const user = { ...cleanStudent(student), role: "student" };
  return json(200, { token: signToken(user), user });
}

async function handleAdmin(method, parts, body, event, db) {
  requireRole(event, "admin");
  const resource = parts[1];

  if (resource === "tests" && method === "GET") {
    return json(200, {
      tests: db.tests.map((test) => ({ ...test, status: effectiveStatus(test) })),
    });
  }

  if (resource === "tests" && method === "POST") {
    const test = validateTestPayload(body);
    if (test.active && !body.allowMultipleActive) {
      db.tests = db.tests.map((item) =>
        item.active && !item.archivedAt
          ? { ...item, active: false, archivedAt: nowIso() }
          : item
      );
    }
    db.tests.unshift(test);
    await writeDb(db);
    return json(201, { test: { ...test, status: effectiveStatus(test) } });
  }

  if (resource === "students" && method === "GET") {
    return json(200, { students: db.students.map(cleanStudent) });
  }

  if (resource === "students" && method === "POST") {
    if (!body.name?.trim() || !body.username?.trim() || !body.password) {
      return json(400, { error: "Student name, username, and password are required" });
    }
    if (db.students.some((student) => student.username === body.username.trim())) {
      return json(409, { error: "A student with this username already exists" });
    }
    const student = {
      id: makeId("student"),
      name: body.name.trim(),
      username: body.username.trim(),
      passwordHash: await hashPassword(body.password),
      batch: body.batch || "",
      createdAt: nowIso(),
    };
    db.students.push(student);
    await writeDb(db);
    return json(201, { student: cleanStudent(student) });
  }

  if (resource === "students" && method === "PUT") {
    const id = parts[2];
    const index = db.students.findIndex((student) => student.id === id);
    if (index === -1) return json(404, { error: "Student not found" });
    const next = {
      ...db.students[index],
      name: body.name?.trim() || db.students[index].name,
      username: body.username?.trim() || db.students[index].username,
      batch: body.batch ?? db.students[index].batch,
    };
    if (body.password) next.passwordHash = await hashPassword(body.password);
    db.students[index] = next;
    await writeDb(db);
    return json(200, { student: cleanStudent(next) });
  }

  if (resource === "students" && method === "DELETE") {
    const id = parts[2];
    db.students = db.students.filter((student) => student.id !== id);
    await writeDb(db);
    return json(200, { ok: true });
  }

  if (resource === "results" && method === "GET") {
    const results = db.results.map((result) => ({
      ...result,
      student: cleanStudent(db.students.find((student) => student.id === result.studentId) || {}),
      test: db.tests.find((test) => test.id === result.testId) || {},
    }));
    return json(200, { results });
  }

  return json(404, { error: "Admin endpoint not found" });
}

async function handleStudent(method, parts, body, event, db) {
  const session = requireRole(event, "student");
  const resource = parts[1];
  const now = Date.now();

  if (resource === "active-test" && method === "GET") {
    const tests = db.tests
      .filter((test) => {
        const assigned =
          !test.assignedStudentIds?.length || test.assignedStudentIds.includes(session.id);
        return (
          test.active &&
          !test.archivedAt &&
          assigned &&
          new Date(test.startAt).getTime() <= now &&
          new Date(test.endAt).getTime() >= now
        );
      })
      .map((test) => ({
        ...safeTest(test),
        alreadySubmitted: db.results.some(
          (result) => result.studentId === session.id && result.testId === test.id
        ),
      }));
    return json(200, { tests });
  }

  if (resource === "submit" && method === "POST") {
    const test = db.tests.find((item) => item.id === body.testId);
    if (!test || !test.active || test.archivedAt) return json(404, { error: "Active test not found" });
    if (new Date(test.startAt).getTime() > now) return json(403, { error: "This test has not started yet" });
    if (new Date(test.endAt).getTime() < now) return json(403, { error: "This test has expired" });
    if (test.assignedStudentIds?.length && !test.assignedStudentIds.includes(session.id)) {
      return json(403, { error: "This test is not assigned to your account" });
    }
    if (db.results.some((result) => result.studentId === session.id && result.testId === test.id)) {
      return json(409, { error: "You have already submitted this test" });
    }

    const answers = body.answers || {};
    const totalMarks = test.questions.reduce((sum, question) => sum + Number(question.marks || 1), 0);
    const score = test.questions.reduce((sum, question) => {
      return Number(answers[question.id]) === question.correctOption
        ? sum + Number(question.marks || 1)
        : sum;
    }, 0);
    const percentage = totalMarks ? Math.round((score / totalMarks) * 10000) / 100 : 0;
    const submittedAt = nowIso();
    const startedAt = body.startedAt || submittedAt;
    const timeTakenSeconds = Math.max(
      0,
      Math.round((new Date(submittedAt).getTime() - new Date(startedAt).getTime()) / 1000)
    );
    const student = db.students.find((item) => item.id === session.id);
    const result = {
      id: makeId("result"),
      studentId: session.id,
      studentName: student?.name || session.name,
      username: student?.username || session.username,
      testId: test.id,
      testTitle: test.title,
      score,
      totalMarks,
      percentage,
      submittedAt,
      startedAt,
      timeTakenSeconds,
      answers,
    };
    db.results.push(result);
    await writeDb(db);
    await sendResultWebhook(result);
    return json(201, {
      result: {
        score,
        totalMarks,
        percentage,
        submittedAt,
        timeTakenSeconds,
      },
    });
  }

  return json(404, { error: "Student endpoint not found" });
}

export async function handler(event) {
  if (event.httpMethod === "OPTIONS") return json(204, {});

  try {
    const method = event.httpMethod;
    const parts = parsePath(event);
    const body = event.body ? JSON.parse(event.body) : {};
    const db = await readDb();

    if (!parts.length) {
      return json(200, { ok: true, app: "College of Nursing Female Nawabshah Exam Portal" });
    }

    if (parts[0] === "auth" && parts[1] === "login" && method === "POST") {
      return handleLogin(body, db);
    }

    if (parts[0] === "auth" && parts[1] === "me" && method === "GET") {
      const session = getAuth(event);
      if (!session) return json(401, { error: "Unauthorized" });
      return json(200, { user: session });
    }

    if (parts[0] === "admin") return handleAdmin(method, parts, body, event, db);
    if (parts[0] === "student") return handleStudent(method, parts, body, event, db);

    return json(404, { error: "Endpoint not found" });
  } catch (error) {
    console.error(error);
    return json(error.statusCode || 500, {
      error: error.message || "Unexpected server error",
    });
  }
}
