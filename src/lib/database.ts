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

