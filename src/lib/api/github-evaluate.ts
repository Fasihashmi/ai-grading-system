import { NextResponse } from 'next/server';
import { saveEvaluation } from '../database';
import { writeEvaluationReport } from '../evaluation-report';
import { recordKnowledgeEvaluation } from '../knowledge-database';
import { explainEvaluation } from '../evaluation-explanation';
import { gradeForScore, scoreAssessment } from '../grading';
import { inspectArchitecture, inspectFiles, taskFromInput } from '../task-inspection';

export const runtime = 'nodejs';

type EvaluationBody = {
  githubProfileUrl?: string;
  repositoryUrl?: string;
  userTask?: string;
  task?: string;
  rubric?: string;
  scenario?: string;
  requirements?: string[] | Record<string, unknown>;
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

function languageForPath(filePath: string) {
  const extension = filePath.slice(filePath.lastIndexOf('.')).toLowerCase();
  const languages: Record<string, string> = {
    '.ts': 'TypeScript', '.tsx': 'TypeScript React', '.js': 'JavaScript', '.jsx': 'JavaScript React',
    '.py': 'Python', '.java': 'Java', '.cs': 'C#', '.go': 'Go', '.rs': 'Rust', '.php': 'PHP',
    '.sql': 'SQL', '.css': 'CSS', '.html': 'HTML', '.md': 'Markdown', '.mdx': 'Markdown',
    '.json': 'JSON', '.yaml': 'YAML', '.yml': 'YAML'
  };
  return languages[extension];
}

async function githubFetch<T>(url: string): Promise<T> {
  const token = process.env.GITHUB_TOKEN;
  const response = await fetch(url, {
    headers: {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'GitHub-Task-Evaluator/1.0',
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    signal: AbortSignal.timeout(12000),
    cache: 'no-store'
  });

  if (!response.ok) {
    throw new Error(`GitHub lookup failed (${response.status} ${response.statusText}).`);
  }

  return response.json() as Promise<T>;
}

async function githubRawFetch(url: string) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'GitHub-Task-Evaluator/1.0' },
    signal: AbortSignal.timeout(12000),
    cache: 'no-store'
  });
  if (!response.ok) return '';
  return response.text();
}

async function inspectRepoForTask(username: string, repo: GitHubRepo, task: string, strictness: number) {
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
    let totalContentLength = 0;
    const readableFiles: string[] = [];
    const readableContents: Array<{ path: string; content: string }> = [];

    for (let index = 0; index < treeFiles.length && totalContentLength < 6000000; index += 8) {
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
        readableContents.push({ path: piece.file, content: piece.content });
        contentPieces.push(piece.content);
        totalContentLength += piece.content.length;
      });
    }

    const inspection = inspectFiles(readableContents, task, strictness);
    const architecture = inspectArchitecture(readableContents);
    const evidenceText = [repo.name, repo.full_name, repo.description ?? '', paths.join(' '), contentPieces.join(' ')].join(' ').toLowerCase();
    const exactness = inspection.taskAvailable ? 1 : 0;
    const implementationSignals = ['package.json', 'src/', 'app/', 'pyproject', 'requirements', 'readme', 'main', 'index', 'server', 'api'].filter((token) => evidenceText.includes(token)).length;
    const contentMatchRatio = inspection.taskCoverage;
    const score = readableFiles.length === 0 ? 0 : Math.min(100, Math.max(0, Math.round(contentMatchRatio * 60 + exactness * 20 + Math.min(15, implementationSignals * 2) + Math.min(5, readableFiles.length / 10))));

    return {
      repo,
      score,
      evidence: readableFiles.slice(0, 20),
      allFiles: paths,
      readableFiles,
      fileAnalysis: inspection.fileAnalysis,
      taskEvidence: inspection.taskEvidence,
      architecture,
      implementationSignals,
      taskAvailable: inspection.taskAvailable,
      contentRead: readableFiles.length > 0,
      matchedTokens: inspection.matchedTokens,
      treeTruncated: tree.truncated === true,
      inspectionError: ''
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown repository inspection error.';
    return { repo, score: 0, evidence: [], allFiles: [], readableFiles: [], fileAnalysis: [], taskEvidence: [], architecture: inspectArchitecture([]), implementationSignals: 0, taskAvailable: false, contentRead: false, matchedTokens: [], treeTruncated: false, inspectionError: message };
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
  const availableRepositories = publicRepos.map((repo) => ({
    name: repo.name,
    fullName: repo.full_name,
    url: repo.html_url ?? `https://github.com/${parsed.username}/${repo.name}`,
    description: repo.description ?? '',
    defaultBranch: repo.default_branch ?? 'main'
  }));
  if (requestedRepo && !publicRepos.some((repo) => repo.name.toLowerCase() === requestedRepo.name.toLowerCase())) {
    return {
      success: true,
      taskAvailable: false,
      repository: requestedRepo.canonicalUrl,
      studentProfile: parsed.canonicalUrl,
      task: normalizedTask,
      availableRepositories,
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
    inspections.push(...await Promise.all(batch.map((repo) => inspectRepoForTask(parsed.username, repo, normalizedTask, strictness))));
  }
  const scoredMatches = inspections.map((repoInspection) => ({
    repo: repoInspection.repo,
    matchScore: repoInspection.score,
    evidence: repoInspection.evidence,
    allFiles: repoInspection.allFiles,
    readableFiles: repoInspection.readableFiles,
    fileAnalysis: repoInspection.fileAnalysis,
    taskEvidence: repoInspection.taskEvidence,
    architecture: repoInspection.architecture,
    implementationSignals: repoInspection.implementationSignals,
    taskAvailable: repoInspection.taskAvailable,
    contentRead: repoInspection.contentRead,
    matchedTokens: repoInspection.matchedTokens,
    treeTruncated: repoInspection.treeTruncated,
    inspectionError: repoInspection.inspectionError
  }));

  const matchingRepos = scoredMatches
    .filter((item): item is NonNullable<typeof item> => item !== null)
    .filter((item) => item.contentRead && item.taskAvailable)
    .sort((a, b) => b.matchScore - a.matchScore);

  if (!matchingRepos.length || (requestedRepo && (!matchingRepos[0].taskAvailable || !matchingRepos[0].contentRead || matchingRepos[0].repo.name.toLowerCase() !== requestedRepo.name.toLowerCase()))) {
    const repoMessage = requestedRepo
      ? `The repository ${requestedRepo.canonicalUrl} was found, but the requested task was not detected inside it.`
      : `The student profile ${parsed.canonicalUrl} was found, but no repository appears to contain the requested task: "${normalizedTask}".`;
    return {
      success: true,
      taskAvailable: false,
      repository: requestedRepo?.canonicalUrl ?? parsed.canonicalUrl,
      studentProfile: parsed.canonicalUrl,
      task: normalizedTask,
      availableRepositories,
      score: 0,
      grade: 'N/A',
      errorCode: 'TASK_NOT_FOUND',
      repositoryMatches: scoredMatches.map((item) => ({
        repository: item.repo.full_name,
        inspected: !item.inspectionError,
        error: item.inspectionError || undefined
      })),
      summary: scoredMatches.every((item) => item.inspectionError)
        ? `GitHub repositories were found, but their contents could not be inspected: ${scoredMatches.map((item) => item.inspectionError).filter(Boolean).join('; ')}`
        : repoMessage,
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
      availableRepositories,
      repositoryMatches: scoredMatches.map((item) => ({
        repository: item.repo.full_name,
        score: item.matchScore,
        taskAvailable: item.taskAvailable,
        matchedTokens: item.matchedTokens,
        evidenceFiles: item.evidence,
        analyzedFileCount: item.readableFiles.length,
        fileCount: item.allFiles.length
      })),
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
  const assessment = scoreAssessment({
    structure: 5 + bestMatch.implementationSignals * 2,
    codeQuality: 8 + Math.min(12, bestMatch.readableFiles.length / 10),
    implementation: Math.round(adjustedScore / 4),
    product: 7 + bestMatch.implementationSignals * 2 + (bestMatch.readableFiles.length > 0 ? 3 : 0)
  });
  const score = assessment.total;
  const grade = gradeForScore(score);
  const riskLevel = score >= 80 ? 'Low' : score >= 70 ? 'Medium' : 'High';
  const languages = [...new Set(bestMatch.allFiles.map(languageForPath).filter(Boolean))] as string[];
  const readiness = {
    score: Math.round((assessment.product / 25) * 100),
    level: assessment.product >= 20 ? 'High' : assessment.product >= 13 ? 'Moderate' : 'Limited',
    summary: 'Product readiness is based on repository structure, configuration, entry points, and implementation evidence.'
  };

  return {
    success: true,
    taskAvailable: true,
    repository: bestMatch.repo.full_name,
    repositoryUrl: bestMatch.repo.html_url ?? parsed.canonicalUrl,
    studentProfile: parsed.canonicalUrl,
    studentName: user.name ?? user.login ?? parsed.username,
    task: normalizedTask,
    repositoryCount: availableRepositories.length,
    availableRepositories,
    architecture: bestMatch.architecture,
    repositoryValidity: {
      valid: bestMatch.contentRead && !bestMatch.treeTruncated,
      accessible: true,
      readableFiles: bestMatch.readableFiles.length,
      taskVerified: bestMatch.taskAvailable,
      scanComplete: !bestMatch.treeTruncated,
      reason: bestMatch.taskAvailable ? 'The repository was accessible, readable, and the requested task was verified.' : 'The repository was accessible, but the requested task was not fully verified.'
    },
    readiness,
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
      taskEvidence: bestMatch.taskEvidence,
      architecture: bestMatch.architecture,
      fileAnalysis: bestMatch.fileAnalysis,
      evidence: bestMatch.evidence,
      contentRead: bestMatch.contentRead,
      taskCoverage: bestMatch.taskEvidence.length ? bestMatch.taskEvidence.reduce((sum, item) => sum + item.coverage, 0) / bestMatch.taskEvidence.length : 0,
      languages,
      technology: [...new Set([...languages, ...bestMatch.fileAnalysis.flatMap((file) => file.roles)])],
      assessment: {
        structure: assessment.structure,
        codeQuality: assessment.codeQuality,
        implementation: assessment.implementation,
        product: assessment.product,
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
      `Architecture checklist: ${bestMatch.architecture.satisfiedCount}/${bestMatch.architecture.totalCount} criteria satisfied (${bestMatch.architecture.score}%).`,
      `Current assessment: ${grade} with ${riskLevel.toLowerCase()} implementation risk.`
    ],
    recommendation: 'Review the repository implementation against the task requirements and confirm whether the deliverable is completed and working end-to-end.'
  };
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as EvaluationBody;
    const userTask = taskFromInput(body as Record<string, unknown>);
    const githubProfileUrl = cleanUrl(body.githubProfileUrl);
    const strictness = Number.isFinite(body.strictness) ? Math.min(100, Math.max(10, Number(body.strictness))) : 85;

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