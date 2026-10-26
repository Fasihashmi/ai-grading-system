import { NextResponse } from 'next/server';
import { saveEvaluation } from '../../../lib/database';
import { writeEvaluationReport } from '../../../lib/evaluation-report';
import { recordKnowledgeEvaluation } from '../../../lib/knowledge-database';
import { explainEvaluation } from '../../../lib/evaluation-explanation';

export const runtime = 'nodejs';

type EvaluationBody = {
  githubProfileUrl?: string;
  repositoryUrl?: string;
  userTask?: string;
  strictness?: number;
  runId?: number;
  studentKey?: string;
  studentName?: string;
};

type GitHubUser = {
  login?: string;
  html_url?: string;
  name?: string | null;
  bio?: string | null;
  public_repos?: number;
};

type GitHubRepo = {
  name: string;
  full_name: string;
  description?: string | null;
  html_url?: string;
  private?: boolean;
  default_branch?: string;
};

type GitHubTreeItem = {
  path?: string;
  type?: string;
  size?: number;
};

type GitHubTree = {
  tree?: GitHubTreeItem[];
  truncated?: boolean;
};

const TASK_STOP_WORDS = new Set(['the', 'and', 'for', 'with', 'check', 'whether', 'task', 'implemented', 'grade', 'project', 'repository', 'student', 'application', 'system', 'code', 'final', 'year', 'hello', 'world', 'readme', 'app', 'website', 'web']);

function cleanUrl(value?: string) {
  if (!value) return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('http') ? trimmed : `https://${trimmed}`;
}

function parseGitHubUser(input?: string) {
  const url = cleanUrl(input);
  if (!url) return null;

  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split('/').filter(Boolean);
    const username = segments[0]?.trim();
    if (!username || parsed.hostname.toLowerCase() !== 'github.com') return null;
    return { username, canonicalUrl: `https://github.com/${username}` };
  } catch {
    return null;
  }
}

function parseGitHubRepo(input?: string) {
  const url = cleanUrl(input);
  if (!url) return null;

  try {
    const parsed = new URL(url);
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (parsed.hostname.toLowerCase() !== 'github.com' || segments.length < 2) return null;
    const name = segments[1].replace(/\.git$/, '');
    return { owner: segments[0], name, canonicalUrl: `https://github.com/${segments[0]}/${name}` };
  } catch {
    return null;
  }
}

async function githubFetch<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'GitHub-Task-Evaluator/1.0'
    },
    next: { revalidate: 60 }
  });

  if (!response.ok) {
    throw new Error(`GitHub lookup failed for ${url} (${response.status})`);
  }

  return response.json() as Promise<T>;
}

async function githubRawFetch(url: string) {
  const response = await fetch(url, { headers: { 'User-Agent': 'GitHub-Task-Evaluator/1.0' }, next: { revalidate: 60 } });
  if (!response.ok) return '';
  return response.text();
}

function tokenizeTask(task: string) {
  return task
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
}

async function inspectRepoForTask(username: string, repo: GitHubRepo, taskTokens: string[]) {
  try {
    const repoMeta = await githubFetch<GitHubRepo>(`https://api.github.com/repos/${username}/${repo.name}`);
    const branch = repoMeta.default_branch ?? 'main';
    const tree = await githubFetch<GitHubTree>(`https://api.github.com/repos/${username}/${repo.name}/git/trees/${branch}?recursive=1`);
    const treeFiles = (tree.tree ?? [])
      .filter((item) => item.type === 'blob' && item.path && !item.path.startsWith('.git') && !item.path.startsWith('.github'))
      .filter((item) => (item.size ?? 0) <= 180000)
      .map((item) => item.path as string);
    const paths = treeFiles;
    const contentPieces: string[] = [];
    const readableFiles: string[] = [];

    for (let index = 0; index < treeFiles.length && contentPieces.join('').length < 6000000; index += 8) {
      const batch = treeFiles.slice(index, index + 8);
      const pieces = await Promise.all(batch.map(async (file) => {
        const extension = file.slice(file.lastIndexOf('.')).toLowerCase();
        if (['.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.pdf', '.zip', '.gz', '.woff', '.woff2', '.mp4', '.mov'].includes(extension)) return '';
        const encodedPath = file.split('/').map((segment) => encodeURIComponent(segment)).join('/');
        const content = await githubRawFetch(`https://raw.githubusercontent.com/${username}/${repo.name}/${encodeURIComponent(branch)}/${encodedPath}`);
        return content.length <= 180000 ? { file, content } : null;
      }));
      pieces.filter((piece): piece is { file: string; content: string } => Boolean(piece)).forEach((piece) => {
        readableFiles.push(piece.file);
        contentPieces.push(piece.content);
      });
    }

    const evidenceText = [repo.name, repo.full_name, repo.description ?? '', paths.join(' '), contentPieces.join(' ')].join(' ').toLowerCase();
    const meaningfulTokens = taskTokens.filter((token) => token.length > 2 && !TASK_STOP_WORDS.has(token));
    const tokensToMatch = meaningfulTokens.length ? meaningfulTokens : taskTokens;
    const overlap = tokensToMatch.filter((token) => evidenceText.includes(token)).length;
    const exactness = tokensToMatch.every((token) => evidenceText.includes(token)) ? 1 : 0;
    const implementationSignals = ['package.json', 'src/', 'app/', 'pyproject', 'requirements', 'readme', 'main', 'index', 'server', 'api'].filter((token) => evidenceText.includes(token)).length;
    const contentMatchRatio = overlap / Math.max(1, tokensToMatch.length);
    const score = readableFiles.length === 0 ? 0 : Math.min(100, Math.max(0, Math.round(contentMatchRatio * 60 + exactness * 20 + Math.min(15, implementationSignals * 2) + Math.min(5, readableFiles.length / 10))));

    return {
      repo,
      score,
      evidence: readableFiles.slice(0, 20),
      allFiles: paths,
      readableFiles,
      implementationSignals,
      taskEvidence: meaningfulTokens.length > 0 && overlap === meaningfulTokens.length,
      contentRead: readableFiles.length > 0,
      matchedTokens: tokensToMatch.filter((token) => evidenceText.includes(token)),
      treeTruncated: tree.truncated === true
    };
  } catch {
    return { repo, score: 0, evidence: [], allFiles: [], readableFiles: [], implementationSignals: 0, taskEvidence: false, contentRead: false, matchedTokens: [], treeTruncated: false };
  }
}

async function evaluateStudentTask(githubProfileUrl: string, repositoryUrl: string | undefined, userTask: string, strictness: number) {
  const parsed = parseGitHubUser(githubProfileUrl);
  if (!parsed) {
    return {
      success: false,
      error: 'Please provide a valid GitHub profile URL such as https://github.com/student-name.'
    };
  }

  const normalizedTask = userTask.trim();
  if (!normalizedTask) {
    return {
      success: false,
      error: 'Please specify the task you want to check in the student profile.'
    };
  }

  const taskTokens = tokenizeTask(normalizedTask);
  const requestedRepo = repositoryUrl ? parseGitHubRepo(repositoryUrl) : null;
  if (repositoryUrl && !requestedRepo) {
    return {
      success: false,
      error: 'The repository URL is not valid. Enter a GitHub repository URL such as https://github.com/student-name/project-name.',
      errorCode: 'INVALID_REPOSITORY_URL'
    };
  }
  if (requestedRepo && requestedRepo.owner.toLowerCase() !== parsed.username.toLowerCase()) {
    return {
      success: false,
      error: `Wrong repository owner entered: ${requestedRepo.canonicalUrl} does not belong to ${parsed.canonicalUrl}. Enter a repository owned by this student and try again.`,
      errorCode: 'REPOSITORY_OWNER_MISMATCH',
      repository: requestedRepo.canonicalUrl,
      studentProfile: parsed.canonicalUrl
    };
  }
  const user = await githubFetch<GitHubUser>(`https://api.github.com/users/${parsed.username}`);

  const repos = await githubFetch<GitHubRepo[]>(`https://api.github.com/users/${parsed.username}/repos?per_page=100`);
  const publicRepos = repos.filter((repo) => !repo.private);
  if (requestedRepo && !publicRepos.some((repo) => repo.name.toLowerCase() === requestedRepo.name.toLowerCase())) {
    return {
      success: true,
      taskAvailable: false,
      repository: requestedRepo.canonicalUrl,
      studentProfile: parsed.canonicalUrl,
      task: normalizedTask,
      score: 0,
      grade: 'N/A',
      errorCode: 'REPOSITORY_NOT_FOUND',
      summary: `The repository ${requestedRepo.canonicalUrl} could not be found in the student's public GitHub repositories.`,
      checks: [
        'Student GitHub profile was validated successfully.',
        `The entered repository was checked: ${requestedRepo.canonicalUrl}.`,
        'The repository was not found or is not publicly accessible.',
        'No grade was assigned.'
      ],
      recommendation: 'Check the repository spelling, visibility, and owner, then enter the correct repository URL and try again.'
    };
  }
  const reposToInspect = requestedRepo
    ? publicRepos.filter((repo) => repo.name.toLowerCase() === requestedRepo.name.toLowerCase())
    : publicRepos;
  const inspections: Array<Awaited<ReturnType<typeof inspectRepoForTask>>> = [];
  for (let index = 0; index < reposToInspect.length; index += 4) {
    const batch = reposToInspect.slice(index, index + 4);
    inspections.push(...await Promise.all(batch.map((repo) => inspectRepoForTask(parsed.username, repo, taskTokens))));
  }
  const scoredMatches = inspections.map((repoInspection) => ({
    repo: repoInspection.repo,
    matchScore: repoInspection.score,
    evidence: repoInspection.evidence,
    allFiles: repoInspection.allFiles,
    readableFiles: repoInspection.readableFiles,
    implementationSignals: repoInspection.implementationSignals,
    taskEvidence: repoInspection.taskEvidence,
    contentRead: repoInspection.contentRead,
    matchedTokens: repoInspection.matchedTokens,
    treeTruncated: repoInspection.treeTruncated
  }));

  const matchingRepos = scoredMatches
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .filter((item) => item.contentRead && item.taskEvidence)
    .sort((a, b) => b.matchScore - a.matchScore);

  if (!matchingRepos.length || (requestedRepo && (!matchingRepos[0].taskEvidence || !matchingRepos[0].contentRead || matchingRepos[0].repo.name.toLowerCase() !== requestedRepo.name.toLowerCase()))) {
    const repoMessage = requestedRepo
      ? `The repository ${requestedRepo.canonicalUrl} was found, but the requested task was not detected inside it.`
      : `The student profile ${parsed.canonicalUrl} was found, but no repository appears to contain the requested task: "${normalizedTask}".`;
    return {
      success: true,
      taskAvailable: false,
      repository: requestedRepo?.canonicalUrl ?? parsed.canonicalUrl,
      studentProfile: parsed.canonicalUrl,
      task: normalizedTask,
      score: 0,
      grade: 'N/A',
      errorCode: 'TASK_NOT_FOUND',
      summary: repoMessage,
      checks: [
        'Student GitHub profile was validated successfully.',
        'Task description was provided and processed.',
        requestedRepo ? 'The entered repository was opened, but the task was not found in readable file content.' : 'All public repositories were inspected, but no readable file content matched the task.',
        'Result: task unavailable for grading.'
      ],
      recommendation: requestedRepo ? 'Enter the correct repository URL or update the task description, then try again. The task must be present before grading.' : 'Ask the student or teacher for the exact repository or branch where the task is implemented, then rerun the evaluation.'
    };
  }

  const bestMatch = matchingRepos[0];
  if (!bestMatch) {
    return {
      success: true,
      taskAvailable: false,
      repository: parsed.canonicalUrl,
      task: normalizedTask,
      score: 0,
      grade: 'N/A',
      summary: `The student profile ${parsed.canonicalUrl} was found, but no valid repository match could be verified for "${normalizedTask}".`,
      checks: [
        'Student GitHub profile was validated successfully.',
        'Repository scan completed.',
        'No valid repository task match was confirmed.'
      ],
      recommendation: 'Double-check the task description and ask for the exact repository where the assignment was implemented.'
    };
  }

  const adjustedScore = Math.min(99, Math.max(0, Math.round(bestMatch.matchScore * (0.7 + strictness / 220))));
  const score = Math.min(99, adjustedScore);
  const grade = score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : score >= 60 ? 'D' : 'F';
  const riskLevel = score >= 80 ? 'Low' : score >= 70 ? 'Medium' : 'High';

  return {
    success: true,
    taskAvailable: true,
    repository: bestMatch.repo.full_name,
    repositoryUrl: bestMatch.repo.html_url ?? parsed.canonicalUrl,
    studentProfile: parsed.canonicalUrl,
    studentName: user.name ?? user.login ?? parsed.username,
    task: normalizedTask,
    score,
    grade,
    riskLevel,
    stack: ['GitHub Repository Match', 'Task Detection', 'Implementation Review', 'Repository content check'],
    scan: {
      repository: bestMatch.repo.full_name,
      files: bestMatch.allFiles.map((file) => ({ path: file, kind: 'GitHub blob' })),
      analyzedFileCount: bestMatch.readableFiles.length,
      fileCount: bestMatch.allFiles.length,
      skippedFiles: bestMatch.allFiles.filter((file) => !bestMatch.readableFiles.includes(file)).map((file) => ({ path: file, reason: 'binary, oversized, or unavailable through GitHub content endpoint' })),
      scanComplete: !bestMatch.treeTruncated,
      taskMatches: bestMatch.matchedTokens,
      evidence: bestMatch.evidence,
      contentRead: bestMatch.contentRead,
      technology: [...new Set(bestMatch.allFiles.map((file) => file.split('.').pop()?.toUpperCase()).filter(Boolean))],
      assessment: {
        structure: Math.min(25, 5 + bestMatch.implementationSignals * 2),
        codeQuality: Math.min(25, 8 + Math.min(12, bestMatch.readableFiles.length / 10)),
        implementation: Math.min(25, Math.round(bestMatch.matchScore / 4)),
        product: Math.max(0, 100 - Math.min(25, 5 + bestMatch.implementationSignals * 2) - Math.min(25, 8 + Math.min(12, bestMatch.readableFiles.length / 10)) - Math.min(25, Math.round(bestMatch.matchScore / 4))),
        improvements: ['Review the file-level evidence and run the repository test/build commands before final submission.']
      }
    },
    summary: `The student profile ${parsed.canonicalUrl} was validated, and the requested task "${normalizedTask}" was located in repository ${bestMatch.repo.full_name}. The repository content and implementation signals were checked, and the task is available for grading with a ${grade} grade (${score}/100).`,
    checks: [
      'Student GitHub profile was validated and resolved to a real account.',
      `Matching repository detected: ${bestMatch.repo.full_name}.`,
      `Repository content and file structure were checked for evidence related to "${normalizedTask}".`,
      `Opened ${bestMatch.readableFiles.length} readable files from a ${bestMatch.allFiles.length}-file repository tree.`,
      `Task evidence tokens found in file content: ${bestMatch.matchedTokens.join(', ') || 'none'}.`,
      `Current assessment: ${grade} with ${riskLevel.toLowerCase()} implementation risk.`
    ],
    recommendation: 'Review the repository implementation against the task requirements and confirm whether the deliverable is completed and working end-to-end.'
  };
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as EvaluationBody;
    const userTask = (body.userTask ?? '').trim();
    const githubProfileUrl = cleanUrl(body.githubProfileUrl);
    const strictness = Number.isFinite(body.strictness) ? Number(body.strictness) : 85;

    if (!githubProfileUrl) {
      return NextResponse.json({ success: false, error: 'Student GitHub profile URL is required.' }, { status: 400 });
    }

    if (!userTask) {
      return NextResponse.json({ success: false, error: 'Please specify which task should be checked in the student GitHub profile.' }, { status: 400 });
    }

    const evaluatedResult = await evaluateStudentTask(githubProfileUrl, cleanUrl(body.repositoryUrl), userTask, strictness);
    const result = { ...evaluatedResult, analysis: explainEvaluation(evaluatedResult) };
    const evaluationId = saveEvaluation({
      source: 'github',
      repository: String(result.repository ?? githubProfileUrl),
      task: userTask,
      score: Number(result.score ?? 0),
      grade: String(result.grade ?? 'N/A'),
      status: result.taskAvailable === false ? 'task-not-detected' : result.success ? 'graded' : 'failed',
      result
    });
    recordKnowledgeEvaluation({ runId: body.runId, evaluationId, task: userTask, repository: String(result.repository ?? githubProfileUrl), studentKey: body.studentKey || parseGitHubUser(githubProfileUrl)?.username || githubProfileUrl, studentName: body.studentName || String(result.studentName ?? ''), result });
    let reportFile = { json: '', markdown: '' };
    try {
      reportFile = await writeEvaluationReport(evaluationId, result);
    } catch (reportError) {
      console.error('Evaluation report generation error:', reportError);
    }
    return NextResponse.json({ ...result, evaluationId, reportFile }, { status: result.success ? 200 : 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to assess the student profile.';
    console.error('Student evaluation error:', message);
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}