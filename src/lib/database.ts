import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const databasePath = process.env.ASSESSOR_DB_PATH ?? path.join(process.cwd(), 'data', 'assessments.db');

function createDatabase() {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  const database = new Database(databasePath);
  database.pragma('journal_mode = WAL');
  database.exec(`
    CREATE TABLE IF NOT EXISTS evaluations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,
      repository TEXT NOT NULL,
      task TEXT NOT NULL,
      score INTEGER NOT NULL,
      grade TEXT NOT NULL,
      status TEXT NOT NULL,
      result_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
  return database;
}

type EvaluationRecord = {
  source: string;
  repository: string;
  task: string;
  score: number;
  grade: string;
  status: string;
  result: Record<string, unknown>;
};

type EvaluationRow = EvaluationRecord & { id: number; createdAt: string };

type GlobalWithDatabase = typeof globalThis & { __assessorDatabase?: Database.Database };

export function getDatabase() {
  const globalDatabase = globalThis as GlobalWithDatabase;
  globalDatabase.__assessorDatabase ??= createDatabase();
  return globalDatabase.__assessorDatabase;
}

export function saveEvaluation(record: EvaluationRecord) {
  const statement = getDatabase().prepare(`
    INSERT INTO evaluations (source, repository, task, score, grade, status, result_json)
    VALUES (@source, @repository, @task, @score, @grade, @status, @resultJson)
  `);
  const inserted = statement.run({
    source: record.source,
    repository: record.repository,
    task: record.task,
    score: record.score,
    grade: record.grade,
    status: record.status,
    resultJson: JSON.stringify(record.result)
  });
  return Number(inserted.lastInsertRowid);
}

export function listEvaluations(limit = 20): EvaluationRow[] {
  const rows = getDatabase().prepare(`
    SELECT id, source, repository, task, score, grade, status, result_json, created_at
    FROM evaluations
    ORDER BY id DESC
    LIMIT ?
  `).all(Math.min(Math.max(limit, 1), 100)) as Array<Record<string, unknown>>;

  return rows.map((row) => ({
    id: Number(row.id),
    source: String(row.source),
    repository: String(row.repository),
    task: String(row.task),
    score: Number(row.score),
    grade: String(row.grade),
    status: String(row.status),
    result: JSON.parse(String(row.result_json)) as Record<string, unknown>,
    createdAt: String(row.created_at)
  }));
}

export function getSetting(key: string) {
  const row = getDatabase().prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value?: string } | undefined;
  return row?.value ?? '';
}

export function saveSetting(key: string, value: string) {
  getDatabase().prepare(`
    INSERT INTO settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
  `).run(key, value);
}
