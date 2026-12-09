import fs from 'node:fs/promises';
import path from 'node:path';
import { gradeForScore, scoreAssessment } from './grading';
import { inspectArchitecture, inspectFiles, type ArchitectureCriterion, type FileAnalysis, type TaskCriterion } from './task-inspection';

const IGNORED_DIRECTORIES = new Set([
  '.git', '.next', 'node_modules', 'dist', 'build', 'coverage', '.venv', 'venv', '__pycache__',
  '.pytest_cache', '.mypy_cache', '.turbo', 'target'
]);
const GENERATED_PATH_PREFIXES = ['data/reports'];
const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.pdf', '.zip', '.gz', '.tar', '.woff', '.woff2',
  '.ttf', '.mp4', '.mov', '.mp3', '.sqlite', '.db', '.exe', '.dll'
]);
const MAX_FILES = 5000;
const MAX_FILE_BYTES = 180_000;
const MAX_TOTAL_BYTES = 6_000_000;

export type LocalRepositoryResult = {
  repository: string;
  files: Array<{ path: string; bytes: number; lines: number; kind: string }>;
  fileAnalysis: FileAnalysis[];
  taskEvidence: TaskCriterion[];
  architecture: {
    criteria: ArchitectureCriterion[];
    score: number;
    satisfiedCount: number;
    totalCount: number;
    allSatisfied: boolean;
  };
  skippedFiles: Array<{ path: string; reason: string }>;
  scanComplete: boolean;
  scanLimits: { maxFiles: number; maxFileBytes: number; maxTotalBytes: number };
  fileCount: number;
  analyzedFileCount: number;
  totalBytes: number;
  sourceFileCount: number;
  languages: string[];
  technology: string[];
  structure: {
    topLevel: string[];
    sourceDirectories: string[];
    testFiles: number;
    documentationFiles: number;
    configFiles: number;
    entryPoints: string[];
  };
  content: {
    taskMatches: string[];
    imports: number;
    functions: number;
    comments: number;
    todoMarkers: number;
    errorMarkers: number;
    secretsDetected: boolean;
    packageManagers: string[];
    matchedTaskTokens: string[];
    taskCoverage: number;
  };
  score: number;
  grade: string;
  riskLevel: string;
  taskAvailable: boolean;
  aiUseEstimate: { percent: number; confidence: string; signals: string[] };
  workload: { score: number; level: string; signals: string[]; summary: string };
  assessment: {
    structure: number;
    codeQuality: number;
    implementation: number;
    product: number;
    strengths: string[];
    concerns: string[];
    improvements: string[];
  };
  evidence: string[];
};

type ScannedFile = { relativePath: string; bytes: number; content: string };

type ScanState = { totalBytes: number; skippedFiles: Array<{ path: string; reason: string }>; scanComplete: boolean };

async function collectFiles(root: string, current: string, files: ScannedFile[], state: ScanState) {
  if (files.length >= MAX_FILES || state.totalBytes >= MAX_TOTAL_BYTES) {
    state.scanComplete = false;
    return;
  }
  const entries = await fs.readdir(current, { withFileTypes: true });

  for (const entry of entries) {
    if (files.length >= MAX_FILES || state.totalBytes >= MAX_TOTAL_BYTES) {
      state.scanComplete = false;
      break;
    }

    const absolute = path.join(current, entry.name);
    const relativePath = path.relative(root, absolute).replaceAll('\\', '/');
    if (GENERATED_PATH_PREFIXES.some((prefix) => relativePath === prefix || relativePath.startsWith(`${prefix}/`))) {
      state.skippedFiles.push({ path: relativePath, reason: 'generated evaluator report' });
      if (entry.isDirectory()) continue;
      continue;
    }
    if (entry.isDirectory() && IGNORED_DIRECTORIES.has(entry.name)) {
      state.skippedFiles.push({ path: relativePath, reason: 'ignored dependency or generated directory' });
      continue;
    }
    if (entry.isDirectory()) {
      await collectFiles(root, absolute, files, state);
      continue;
    }
    if (!entry.isFile()) continue;
    if (entry.name === '.env' || entry.name.startsWith('.env.') && entry.name !== '.env.example') {
      state.skippedFiles.push({ path: relativePath, reason: 'sensitive environment file was not read' });
      continue;
    }
    if (BINARY_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
      state.skippedFiles.push({ path: relativePath, reason: 'binary or non-source file' });
      continue;
    }

    const stats = await fs.stat(absolute);
    if (stats.size > MAX_FILE_BYTES) {
      state.skippedFiles.push({ path: relativePath, reason: `file exceeds ${MAX_FILE_BYTES} byte safety limit` });
      continue;
    }
    const content = await fs.readFile(absolute, 'utf8').catch(() => '');
    if (!content) {
      state.skippedFiles.push({ path: relativePath, reason: 'unreadable or empty file' });
      continue;
    }
    files.push({ relativePath, bytes: stats.size, content });
    state.totalBytes += stats.size;
  }
}

function languageFor(filePath: string) {
  const extension = path.extname(filePath).toLowerCase();
  const languages: Record<string, string> = {
    '.ts': 'TypeScript', '.tsx': 'TypeScript React', '.js': 'JavaScript', '.jsx': 'JavaScript React',
    '.py': 'Python', '.java': 'Java', '.cs': 'C#', '.go': 'Go', '.rs': 'Rust', '.php': 'PHP',
    '.sql': 'SQL', '.css': 'CSS', '.html': 'HTML', '.md': 'Markdown', '.json': 'JSON', '.yaml': 'YAML', '.yml': 'YAML'
  };
  return languages[extension];
}

export async function scanLocalRepository(repositoryPath: string, task: string, strictness = 85): Promise<LocalRepositoryResult> {
  const root = path.resolve(repositoryPath);
  const stats = await fs.stat(root).catch(() => null);
  if (!stats?.isDirectory()) throw new Error('The local repository path must point to an accessible folder.');

  const files: ScannedFile[] = [];
  const state: ScanState = { totalBytes: 0, skippedFiles: [], scanComplete: true };
  await collectFiles(root, root, files, state);
  if (!files.length) throw new Error('No readable source or documentation files were found in this folder.');

  const relativePaths = files.map((file) => file.relativePath);
  const taskInspection = inspectFiles(files.map((file) => ({ path: file.relativePath, content: file.content, bytes: file.bytes })), task, strictness);
  const architecture = inspectArchitecture(files.map((file) => ({ path: file.relativePath, content: file.content, bytes: file.bytes })));
  const taskMatches = taskInspection.taskMatches.slice(0, 20);
  const allText = files.map((file) => `${file.relativePath}\n${file.content}`).join('\n').toLowerCase();
  const taskAvailable = taskInspection.taskAvailable;
  const sourceFiles = files.filter((file) => /\.(ts|tsx|js|jsx|py|java|cs|go|rs|php|sql)$/.test(file.relativePath));
  const testFiles = files.filter((file) => /(test|spec|__tests__)/i.test(file.relativePath)).length;
  const documentationFiles = files.filter((file) => /(^|\/)(readme|docs?\/)|\.(md|mdx)$/i.test(file.relativePath)).length;
  const configFiles = files.filter((file) => /(^|\/)(package\.json|tsconfig|next\.config|vite\.config|pyproject|requirements|dockerfile|\.env\.example)/i.test(file.relativePath)).length;
  const entryPoints = files.filter((file) => /(^|\/)(index|main|app|server|route)\.(tsx?|jsx?|py|java|go)$/i.test(file.relativePath)).map((file) => file.relativePath).slice(0, 12);
  const imports = (allText.match(/\b(import|require\(|from\s+['"])/g) ?? []).length;
  const functions = (allText.match(/\b(function|def|class|const\s+\w+\s*=\s*(?:async\s*)?\(?|export\s+(?:async\s+)?function)\b/g) ?? []).length;
  const comments = (allText.match(/\/\/|\/\*|#\s|<!--/g) ?? []).length;
  const todoMarkers = (allText.match(/\b(todo|fixme|hack|not implemented)\b/g) ?? []).length;
  const errorMarkers = (allText.match(/\b(throw new error|except|catch|assert|console\.error|logger\.error)\b/g) ?? []).length;
  const secretsDetected = /(api[_-]?key|secret|password|token)\s*[:=]\s*['"][^'"]{12,}/i.test(allText);
  const packageManagers = [
    files.some((file) => file.relativePath === 'package.json') ? 'npm' : '',
    files.some((file) => file.relativePath === 'pnpm-lock.yaml') ? 'pnpm' : '',
    files.some((file) => file.relativePath === 'yarn.lock') ? 'Yarn' : '',
    files.some((file) => /(^|\/)requirements\.txt$/.test(file.relativePath)) ? 'pip' : '',
    files.some((file) => /(^|\/)pom\.xml$/.test(file.relativePath)) ? 'Maven' : ''
  ].filter(Boolean);
  const languages = [...new Set(files.map((file) => languageFor(file.relativePath)).filter(Boolean))] as string[];
  const frameworkSignals: Array<[string, RegExp]> = [
    ['Next.js', /next(?:\/|\.config|js)/i], ['React', /react|jsx|tsx/i], ['Node.js', /node|express|npm/i],
    ['Python', /python|django|flask|fastapi|pytest/i], ['TypeScript', /typescript|\.ts(x)?\b/i], ['Docker', /dockerfile|docker-compose/i],
    ['SQLite', /sqlite|better-sqlite/i], ['PostgreSQL', /postgres|pg\b/i], ['Tailwind CSS', /tailwind/i], ['n8n', /n8n|webhook/i]
  ];
  const frameworkNames = frameworkSignals.filter(([, pattern]) => pattern.test(allText)).map(([name]) => name);
  const technology = [...new Set([...languages, ...packageManagers, ...frameworkNames])];
  const aiSignalPatterns: Array<[string, RegExp]> = [
    ['AI provider/library names', /openai|anthropic|gemini|langchain|llama|huggingface/i],
    ['AI assistant references', /chatgpt|copilot|generated by ai|claude|prompt engineering/i],
    ['generated-code markers', /do not remove|as an ai|implementation generated|todo generated/i]
  ];
  const aiSignals = aiSignalPatterns.filter(([, pattern]) => pattern.test(allText)).map(([name]) => name);
  const aiUseEstimate = { percent: Math.min(95, aiSignals.length * 25 + (comments > functions * 2 ? 10 : 0)), confidence: aiSignals.length ? 'medium' : 'low', signals: aiSignals };
  const workloadPatterns: Array<[string, RegExp]> = [
    ['concurrency or workers', /worker|queue|parallel|concurr|Promise\.all|asyncio/i],
    ['persistence or indexes', /sqlite|database|index|cache|redis|postgres/i],
    ['input limits or pagination', /limit|paginate|cursor|max_|rate.?limit/i],
    ['tests or validation', /test|spec|assert|validate|schema/i]
  ];
  const workloadSignals = workloadPatterns.filter(([, pattern]) => pattern.test(allText)).map(([name]) => name);
  const workloadScore = Math.min(100, 35 + workloadSignals.length * 15 + (errorMarkers > 2 ? 10 : 0) + (testFiles ? 10 : 0) - Math.min(20, todoMarkers * 3));
  const workloadLevel = workloadScore >= 80 ? 'Strong' : workloadScore >= 60 ? 'Moderate' : 'Limited';
  const workload = { score: workloadScore, level: workloadLevel, signals: workloadSignals, summary: workloadSignals.length ? `Signals found: ${workloadSignals.join(', ')}.` : 'No clear scaling, persistence, or validation signals were detected.' };
  const structureScore = Math.min(25, 4 + Math.min(7, Math.round(sourceFiles.length / 3)) + Math.min(5, configFiles) + Math.min(5, documentationFiles) + (entryPoints.length ? 4 : 0));
  const codeQualityScore = Math.max(0, Math.min(25, 9 + Math.min(5, comments / 5) + Math.min(5, errorMarkers / 3) + (testFiles ? 6 : 0) - Math.min(8, todoMarkers * 2) - (secretsDetected ? 8 : 0)));
  const implementationScore = Math.min(25, Math.round(Math.min(15, functions / 2) + Math.min(5, imports / 6) + Math.min(5, taskInspection.taskCoverage * 5)));
  const productScore = Math.max(0, Math.min(25, 7 + Math.min(6, documentationFiles * 2) + Math.min(5, configFiles) + (entryPoints.length ? 4 : 0) + (packageManagers.length ? 3 : 0)));
  const assessment = scoreAssessment({ structure: structureScore, codeQuality: codeQualityScore, implementation: implementationScore, product: productScore });
  const rawScore = assessment.total;
  const score = taskAvailable ? rawScore : 0;
  const grade = taskAvailable ? gradeForScore(score) : 'N/A';
  const riskLevel = secretsDetected || todoMarkers > 4 ? 'High' : score >= 80 ? 'Low' : 'Medium';
  const strengths = [
    sourceFiles.length ? `${sourceFiles.length} source files were inspected.` : '',
    testFiles ? `${testFiles} test-related files were found.` : '',
    documentationFiles ? `${documentationFiles} documentation files were found.` : '',
    entryPoints.length ? `Entry points detected: ${entryPoints.slice(0, 3).join(', ')}.` : ''
  ].filter(Boolean);
  const concerns = [
    !testFiles ? 'No test files were detected.' : '',
    todoMarkers ? `${todoMarkers} unfinished-work marker(s) were detected.` : '',
    secretsDetected ? 'Potential hard-coded secret pattern detected.' : '',
    state.scanComplete ? '' : 'The scan reached a safety limit; review the skipped-file list before relying on the grade.'
  ].filter(Boolean);
  const improvements = [
    !testFiles ? 'Add automated tests for the main workflow and failure cases.' : '',
    !documentationFiles ? 'Add a README explaining setup, usage, architecture, and limitations.' : '',
    workloadScore < 60 ? 'Add input validation, bounded work, persistence, and workload tests before scaling usage.' : '',
    aiUseEstimate.percent > 0 ? 'Document AI-assisted areas and add human-reviewed tests for generated code.' : '',
    !entryPoints.length ? 'Make the application entry point and run instructions explicit.' : ''
  ].filter(Boolean);

  return {
    repository: root,
    files: files.map((file) => ({ path: file.relativePath, bytes: file.bytes, lines: file.content.split(/\r?\n/).length, kind: languageFor(file.relativePath) ?? 'text' })),
    fileAnalysis: taskInspection.fileAnalysis,
    taskEvidence: taskInspection.taskEvidence,
    architecture,
    skippedFiles: state.skippedFiles,
    scanComplete: state.scanComplete,
    scanLimits: { maxFiles: MAX_FILES, maxFileBytes: MAX_FILE_BYTES, maxTotalBytes: MAX_TOTAL_BYTES },
    fileCount: relativePaths.length,
    analyzedFileCount: files.length,
    totalBytes: state.totalBytes,
    sourceFileCount: sourceFiles.length,
    technology,
    languages,
    structure: {
      topLevel: [...new Set(relativePaths.map((file) => file.split('/')[0]))].sort(),
      sourceDirectories: [...new Set(relativePaths.filter((file) => /(^|\/)(src|app|lib|components|pages)\//.test(file)).map((file) => file.split('/')[0]))],
      testFiles,
      documentationFiles,
      configFiles,
      entryPoints
    },
    content: { taskMatches, imports, functions, comments, todoMarkers, errorMarkers, secretsDetected, packageManagers, matchedTaskTokens: taskInspection.matchedTokens, taskCoverage: taskInspection.taskCoverage },
    aiUseEstimate,
    workload,
    assessment: {
      structure: assessment.structure,
      codeQuality: assessment.codeQuality,
      implementation: assessment.implementation,
      product: assessment.product,
      strengths,
      concerns,
      improvements
    },
    score,
    grade,
    riskLevel,
    taskAvailable,
    evidence: [
      `Scanned ${files.length} readable files (${Math.round(state.totalBytes / 1024)} KB).`,
      `Detected languages: ${languages.join(', ') || 'mixed text'}.`,
      `Found ${sourceFiles.length} source files, ${testFiles} test files, and ${documentationFiles} documentation files.`,
      `${functions} implementation symbols and ${imports} import/dependency signals were analyzed.`,
      `Architecture checklist: ${architecture.satisfiedCount}/${architecture.totalCount} criteria satisfied (${architecture.score}%).`,
      secretsDetected ? 'Potential hard-coded secret pattern detected; manual review required.' : 'No obvious hard-coded secret pattern detected.',
      state.scanComplete ? 'The scan completed within configured safety limits.' : `The scan stopped at a safety limit; ${state.skippedFiles.length} skipped item(s) are listed in the result.`
    ]
  };
}
