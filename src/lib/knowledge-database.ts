import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const databasePath = process.env.ASSESSOR_KNOWLEDGE_DB_PATH ?? path.join(process.cwd(), 'data', 'ai-knowledge.db');
type KnowledgeResult = Record<string, unknown>;
export type KnowledgeMatch = {
  id: number;
  evaluationId: number | null;
  task: string;
  score: number;
  grade: string;
  resultJson: string;
  createdAt: string;
  studentKey: string;
  displayName: string;
  repository: string;
  matches: number;
  result: KnowledgeResult;
};
type KnowledgeDatabaseGlobal = typeof globalThis & { __assessorKnowledgeDatabase?: Database.Database };

function createDatabase() {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  const database = new Database(databasePath);
  database.pragma('journal_mode = WAL');
  database.exec(`
    CREATE TABLE IF NOT EXISTS runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      method TEXT NOT NULL,
      task TEXT NOT NULL,
      total INTEGER NOT NULL DEFAULT 0,
      completed INTEGER NOT NULL DEFAULT 0,
      failed INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'running',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      finished_at TEXT
    );
    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_key TEXT NOT NULL UNIQUE,
      display_name TEXT,
      repository TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS student_evaluations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id INTEGER,
      student_id INTEGER NOT NULL,
      evaluation_id INTEGER,
      task TEXT NOT NULL,
      score INTEGER NOT NULL,
      grade TEXT NOT NULL,
      result_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(run_id) REFERENCES runs(id),
      FOREIGN KEY(student_id) REFERENCES students(id)
    );
    CREATE INDEX IF NOT EXISTS idx_student_key ON students(student_key);
    CREATE INDEX IF NOT EXISTS idx_student_evaluations_student ON student_evaluations(student_id);
    CREATE INDEX IF NOT EXISTS idx_student_evaluations_run ON student_evaluations(run_id);
  `);
  return database;
}

export function getKnowledgeDatabase() {
  const globalDatabase = globalThis as KnowledgeDatabaseGlobal;
  globalDatabase.__assessorKnowledgeDatabase ??= createDatabase();
  return globalDatabase.__assessorKnowledgeDatabase;
}

export function createKnowledgeRun(method: string, task: string, total = 0) {
  const result = getKnowledgeDatabase().prepare('INSERT INTO runs (method, task, total) VALUES (?, ?, ?)').run(method, task, total);
  return Number(result.lastInsertRowid);
}

export function finishKnowledgeRun(runId: number, completed: number, failed: number, status = 'completed') {
  getKnowledgeDatabase().prepare('UPDATE runs SET completed = ?, failed = ?, status = ?, finished_at = CURRENT_TIMESTAMP WHERE id = ?').run(completed, failed, status, runId);
}

export function recordKnowledgeEvaluation(input: {
  runId?: number;
  evaluationId?: number;
  task: string;
  repository: string;
  studentKey?: string;
  studentName?: string;
  result: KnowledgeResult;
}) {
  const database = getKnowledgeDatabase();
  const studentKey = input.studentKey?.trim() || input.repository;
  database.prepare(`
    INSERT INTO students (student_key, display_name, repository) VALUES (?, ?, ?)
    ON CONFLICT(student_key) DO UPDATE SET display_name = excluded.display_name, repository = excluded.repository, updated_at = CURRENT_TIMESTAMP
  `).run(studentKey, input.studentName ?? studentKey, input.repository);
  const studentId = Number((database.prepare('SELECT id FROM students WHERE student_key = ?').get(studentKey) as { id?: number } | undefined)?.id ?? 0);
  const result = database.prepare(`
    INSERT INTO student_evaluations (run_id, student_id, evaluation_id, task, score, grade, result_json)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(input.runId ?? null, studentId, input.evaluationId ?? null, input.task, Number(input.result.score ?? 0), String(input.result.grade ?? 'N/A'), JSON.stringify(input.result));
  return { studentId, studentEvaluationId: Number(result.lastInsertRowid), studentKey };
}

export function listKnowledgeRuns(limit = 50) {
  return getKnowledgeDatabase().prepare('SELECT * FROM runs ORDER BY id DESC LIMIT ?').all(Math.min(Math.max(limit, 1), 1000));
}

export function listStudents(limit = 1000) {
  return getKnowledgeDatabase().prepare(`
    SELECT s.id, s.student_key AS studentKey, s.display_name AS displayName, s.repository, s.updated_at AS updatedAt,
      COUNT(e.id) AS evaluationCount, MAX(e.score) AS bestScore, MIN(e.score) AS lowestScore, MAX(e.evaluation_id) AS latestEvaluationId
    FROM students s LEFT JOIN student_evaluations e ON e.student_id = s.id
    GROUP BY s.id ORDER BY s.updated_at DESC LIMIT ?
  `).all(Math.min(Math.max(limit, 1), 1000));
}

export function searchKnowledge(query: string, studentKey = '') {
  const terms = query.toLowerCase().split(/\s+/).filter((term) => term.length > 2).slice(0, 12);
  const rows = getKnowledgeDatabase().prepare(`
    SELECT e.id, e.evaluation_id AS evaluationId, e.task, e.score, e.grade, e.result_json AS resultJson, e.created_at AS createdAt,
      s.student_key AS studentKey, s.display_name AS displayName, s.repository
    FROM student_evaluations e JOIN students s ON s.id = e.student_id
    WHERE (? = '' OR s.student_key LIKE ? OR s.display_name LIKE ? OR s.repository LIKE ?)
    ORDER BY e.id DESC LIMIT 1000
  `).all(studentKey, `%${studentKey}%`, `%${studentKey}%`, `%${studentKey}%`) as Array<Record<string, unknown>>;
  const ranked: KnowledgeMatch[] = rows.map((row) => {
    const searchable = JSON.stringify(row).toLowerCase();
    const matches = terms.filter((term) => searchable.includes(term)).length;
    return {
      id: Number(row.id),
      evaluationId: row.evaluationId == null ? null : Number(row.evaluationId),
      task: String(row.task),
      score: Number(row.score),
      grade: String(row.grade),
      resultJson: String(row.resultJson),
      createdAt: String(row.createdAt),
      studentKey: String(row.studentKey),
      displayName: String(row.displayName),
      repository: String(row.repository),
      matches,
      result: JSON.parse(String(row.resultJson)) as KnowledgeResult
    };
  }).filter((row) => !terms.length || row.matches > 0);
  const wantsHighest = /\b(highest|best|top)\b/i.test(query);
  const wantsLowest = /\b(lowest|worst|bottom)\b/i.test(query);
  ranked.sort((a, b) => wantsHighest ? Number(b.score) - Number(a.score) : wantsLowest ? Number(a.score) - Number(b.score) : b.matches - a.matches || Number(b.id) - Number(a.id));
  return ranked.slice(0, 25);
}
