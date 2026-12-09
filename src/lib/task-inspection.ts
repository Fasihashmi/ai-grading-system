const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'check', 'whether', 'task', 'implemented', 'grade', 'project',
  'repository', 'student', 'application', 'system', 'code', 'final', 'year', 'hello', 'world',
  'readme', 'app', 'website', 'web', 'complete', 'entire', 'full', 'must', 'should', 'using',
  'implement', 'implements', 'implemented', 'add', 'create', 'provide', 'support', 'ensure', 'automated'
]);

export type InspectionInput = { path: string; content: string; bytes?: number; lines?: number; kind?: string };

export type FileAnalysis = {
  path: string;
  bytes: number;
  lines: number;
  kind: string;
  roles: string[];
  taskMatches: string[];
  summary: string;
};

export type TaskCriterion = {
  criterion: string;
  requiredTokens: string[];
  matchedTokens: string[];
  evidenceFiles: string[];
  coverage: number;
  satisfied: boolean;
};

export type ArchitectureCriterion = {
  id: number;
  criterion: string;
  satisfied: boolean;
  evidenceFiles: string[];
  missingEvidence: string[];
  details: string;
};

const ARCHITECTURE_CRITERIA = [
  'Navbar is used for all pages.',
  'Multiple pages are structured under src/app/(website)/(pages)/.',
  'Navbar and footer are called from src/app/layout.tsx.',
  'An API folder exists under src/app/.',
  'All components and pages use TSX rather than JSX.',
  'Colours are specified only in globals.css.',
  'Tailwind CSS is used instead of Bootstrap.'
];

function normalizedPath(filePath: string) {
  return filePath.replaceAll('\\', '/').replace(/^\.\/+/, '');
}

function hasImportOrRender(content: string, names: string[]) {
  const expression = new RegExp(`(?:${names.join('|')})`, 'i');
  return expression.test(content);
}

export function inspectArchitecture(files: InspectionInput[]) {
  const paths = files.map((file) => normalizedPath(file.path));
  const sourceFiles = files.filter((file) => /\.(?:tsx?|jsx?)$/i.test(file.path));
  const pageFiles = sourceFiles.filter((file) => /(^|\/)page\.(?:tsx|jsx)$/i.test(normalizedPath(file.path)));
  const componentFiles = sourceFiles.filter((file) => /(^|\/)components?\//i.test(normalizedPath(file.path)));
  const navbarFiles = sourceFiles.filter((file) => /(^|\/)(?:navbar|header|navigation)\.(?:tsx|jsx)$/i.test(normalizedPath(file.path)));
  const layoutFile = files.find((file) => /(^|\/)src\/app\/layout\.tsx$/i.test(normalizedPath(file.path)))
    ?? files.find((file) => /(^|\/)app\/layout\.tsx$/i.test(normalizedPath(file.path)));
  const layoutText = layoutFile?.content ?? '';
  const layoutUsesNavbar = hasImportOrRender(layoutText, ['navbar', 'header', 'navigation']);
  const layoutUsesFooter = hasImportOrRender(layoutText, ['footer']);
  const pagesUseNavbar = pageFiles.length > 0 && pageFiles.every((page) => hasImportOrRender(page.content, ['navbar', 'header', 'navigation']));
  const hasWebsitePagesStructure = paths.filter((filePath) =>
    /^src\/app\/\(website\)\/\(pages\)\/[^/]+\/page\.(?:tsx|jsx)$/i.test(filePath)
  ).length >= 2;
  const hasApiFolder = paths.some((filePath) => /^src\/app\/api(?:\/|$)/i.test(filePath))
    || paths.some((filePath) => /^app\/api(?:\/|$)/i.test(filePath));
  const jsxFiles = sourceFiles.filter((file) => /\.(?:jsx|js)$/i.test(file.path) && (
    /(^|\/)(?:components?|pages?)\//i.test(normalizedPath(file.path))
    || /(^|\/)page\.jsx$/i.test(normalizedPath(file.path))
  ));
  const invalidPageFiles = pageFiles.filter((file) => /\.jsx$/i.test(file.path));
  const colourLiteral = /(?:#[0-9a-f]{3,8}\b|rgba?\s*\(|hsla?\s*\(|style\s*=\s*\{\{[^}]*\b(?:color|background(?:Color)?|borderColor)\b)/i;
  const colourFiles = files.filter((file) => colourLiteral.test(file.content));
  const nonGlobalColourFiles = colourFiles.filter((file) => !/(^|\/)globals\.css$/i.test(normalizedPath(file.path)));
  const cssFiles = files.filter((file) => /\.css$/i.test(file.path));
  const globalCssFiles = cssFiles.filter((file) => /(^|\/)globals\.css$/i.test(normalizedPath(file.path)));
  const allText = files.map((file) => file.content).join('\n');
  const usesTailwind = files.some((file) => /(^|\/)(?:tailwind\.config\.[^/]+|postcss\.config\.[^/]+)$/i.test(normalizedPath(file.path)))
    || /@import\s+['"]tailwindcss['"]|@tailwind\s+(?:base|components|utilities)|@apply\s+/i.test(allText)
    || files.some((file) => /\bclassName\s*=\s*['"][^'"]*\b(?:flex|grid|p-\d|text-\w+|bg-\w+|space-[xy]-\d)\b/i.test(file.content));
  const usesBootstrap = /(?:from\s+['"]bootstrap|require\(['"]bootstrap|bootstrap\.min\.css|@import\s+['"][^'"]*bootstrap)/i.test(allText)
    || files.some((file) => /(^|\/)package\.json$/i.test(normalizedPath(file.path)) && /["']bootstrap["']\s*:/i.test(file.content));

  const architecture: ArchitectureCriterion[] = [
    {
      id: 1,
      criterion: ARCHITECTURE_CRITERIA[0],
      satisfied: navbarFiles.length > 0 && (layoutUsesNavbar || pagesUseNavbar),
      evidenceFiles: [
        ...navbarFiles.map((file) => normalizedPath(file.path)),
        ...(layoutUsesNavbar && layoutFile ? [normalizedPath(layoutFile.path)] : []),
        ...(pagesUseNavbar ? pageFiles.map((file) => normalizedPath(file.path)) : [])
      ],
      missingEvidence: navbarFiles.length ? [] : ['A Navbar, Header, or Navigation component was not found.'],
      details: layoutUsesNavbar
        ? 'A shared navigation component is referenced by the application layout.'
        : pagesUseNavbar ? 'Every detected page references a navigation component.' : 'Navigation coverage could not be verified for every page.'
    },
    {
      id: 2,
      criterion: ARCHITECTURE_CRITERIA[1],
      satisfied: hasWebsitePagesStructure,
      evidenceFiles: paths.filter((filePath) => /^src\/app\/\(website\)\/\(pages\)\//i.test(filePath)).slice(0, 20),
      missingEvidence: hasWebsitePagesStructure ? [] : ['At least two page files under src/app/(website)/(pages)/ were not found.'],
      details: `${paths.filter((filePath) => /^src\/app\/\(website\)\/\(pages\)\//i.test(filePath)).length} page file(s) matched the required route-group structure.`
    },
    {
      id: 3,
      criterion: ARCHITECTURE_CRITERIA[2],
      satisfied: Boolean(layoutFile && layoutUsesNavbar && layoutUsesFooter),
      evidenceFiles: layoutFile && layoutUsesNavbar && layoutUsesFooter ? [normalizedPath(layoutFile.path)] : layoutFile ? [normalizedPath(layoutFile.path)] : [],
      missingEvidence: [
        ...(!layoutFile ? ['src/app/layout.tsx was not found.'] : []),
        ...(layoutFile && !layoutUsesNavbar ? ['The layout does not reference a navbar/header/navigation component.'] : []),
        ...(layoutFile && !layoutUsesFooter ? ['The layout does not reference a footer component.'] : [])
      ],
      details: layoutFile ? `Layout navigation: ${layoutUsesNavbar ? 'found' : 'missing'}; footer: ${layoutUsesFooter ? 'found' : 'missing'}.` : 'The application layout could not be inspected.'
    },
    {
      id: 4,
      criterion: ARCHITECTURE_CRITERIA[3],
      satisfied: hasApiFolder,
      evidenceFiles: paths.filter((filePath) => /^(?:src\/)?app\/api(?:\/|$)/i.test(filePath)).slice(0, 20),
      missingEvidence: hasApiFolder ? [] : ['No src/app/api directory or API route file was found.'],
      details: hasApiFolder ? 'The application API directory is present.' : 'The required API directory is absent.'
    },
    {
      id: 5,
      criterion: ARCHITECTURE_CRITERIA[4],
      satisfied: jsxFiles.length === 0 && invalidPageFiles.length === 0 && pageFiles.length > 0,
      evidenceFiles: [...pageFiles, ...componentFiles].map((file) => normalizedPath(file.path)).slice(0, 50),
      missingEvidence: jsxFiles.length ? jsxFiles.map((file) => `${normalizedPath(file.path)} is not TSX.`) : pageFiles.length ? [] : ['No page files were found.'],
      details: jsxFiles.length ? `${jsxFiles.length} JSX/JavaScript component or page file(s) found.` : 'Detected page and component files use TypeScript-compatible extensions.'
    },
    {
      id: 6,
      criterion: ARCHITECTURE_CRITERIA[5],
      satisfied: nonGlobalColourFiles.length === 0 && globalCssFiles.length > 0,
      evidenceFiles: [...globalCssFiles, ...nonGlobalColourFiles].map((file) => normalizedPath(file.path)),
      missingEvidence: [
        ...(globalCssFiles.length ? [] : ['globals.css was not found.']),
        ...nonGlobalColourFiles.map((file) => `${normalizedPath(file.path)} contains a colour literal or inline colour style.`)
      ],
      details: nonGlobalColourFiles.length ? 'Colour literals were found outside globals.css.' : 'No colour literals were detected outside globals.css.'
    },
    {
      id: 7,
      criterion: ARCHITECTURE_CRITERIA[6],
      satisfied: usesTailwind && !usesBootstrap,
      evidenceFiles: files.filter((file) => /tailwind|postcss|package\.json|\.tsx?$|\.jsx$/i.test(normalizedPath(file.path)) && /tailwind|className|bootstrap/i.test(file.content)).map((file) => normalizedPath(file.path)).slice(0, 30),
      missingEvidence: [
        ...(usesTailwind ? [] : ['Tailwind configuration, directives, or utility classes were not detected.']),
        ...(usesBootstrap ? ['Bootstrap dependency or import detected.'] : [])
      ],
      details: usesBootstrap ? 'Bootstrap usage was detected.' : usesTailwind ? 'Tailwind usage was detected without Bootstrap usage.' : 'No supported Tailwind usage evidence was found.'
    }
  ];

  const satisfiedCount = architecture.filter((item) => item.satisfied).length;
  return {
    criteria: architecture,
    score: Math.round((satisfiedCount / architecture.length) * 100),
    satisfiedCount,
    totalCount: architecture.length,
    allSatisfied: satisfiedCount === architecture.length
  };
}

export function taskFromInput(input: Record<string, unknown>) {
  const value = input.userTask ?? input.task ?? input.rubric ?? input.scenario ?? input.requirements;
  if (Array.isArray(value)) return value.map(String).join('\n').trim();
  if (value && typeof value === 'object') return Object.entries(value as Record<string, unknown>).map(([key, item]) => `${key}: ${String(item)}`).join('\n').trim();
  return typeof value === 'string' ? value.trim() : '';
}

export function taskTokens(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').split(/\s+/)
    .filter((token) => token.length > 2 && !STOP_WORDS.has(token));
}

export function parseTaskCriteria(task: string) {
  const criteria = task.split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*+]|\d+[.)])\s*/, '').trim())
    .filter(Boolean)
    .flatMap((line) => line.split(/(?<=[.!?;])\s+/).map((part) => part.trim()).filter(Boolean));
  return criteria.length ? [...new Set(criteria)] : [task.trim()];
}

function rolesFor(filePath: string, content: string) {
  const roles = new Set<string>();
  const normalizedPath = filePath.toLowerCase();
  const normalizedContent = content.toLowerCase();
  if (/(^|\/)(test|tests|spec|__tests__)(\/|$)|\.(test|spec)\./.test(normalizedPath)) roles.add('test');
  if (/(^|\/)(readme|docs?)(\/|\.|$)|\.(md|mdx)$/.test(normalizedPath)) roles.add('documentation');
  if (/(package\.json|tsconfig|next\.config|vite\.config|dockerfile|requirements|pyproject|\.ya?ml$)/.test(normalizedPath)) roles.add('configuration');
  if (/(^|\/)(api|routes?|controllers?)(\/|$)|\/api\//.test(normalizedPath)) roles.add('api');
  if (/(component|ui|view|page|\.tsx$|\.jsx$)/.test(normalizedPath)) roles.add('ui');
  if (/(service|domain|business|use[-_]?case|handler)/.test(normalizedPath)) roles.add('business-logic');
  if (/(model|schema|migration|database|repository)/.test(normalizedPath) || /sqlite|postgres|database|schema/.test(normalizedContent)) roles.add('data');
  if (/(^|\/)(index|main|app|server)\./.test(normalizedPath)) roles.add('entrypoint');
  if (!roles.size) roles.add('source');
  return [...roles];
}

export function inspectFiles(files: InspectionInput[], task: string, strictness = 85) {
  const criteria = parseTaskCriteria(task);
  const tokenGroups = criteria.map((criterion) => ({ criterion, tokens: taskTokens(criterion) }));
  const fileAnalysis: FileAnalysis[] = files.map((file) => {
    const text = `${file.path}\n${file.content}`.toLowerCase();
    const matches = tokenGroups.flatMap(({ criterion, tokens }) => tokens.every((token) => text.includes(token)) ? [criterion] : []);
    const roles = rolesFor(file.path, file.content);
    const kind = file.kind ?? 'text';
    const lines = file.lines ?? file.content.split(/\r?\n/).length;
    const bytes = file.bytes ?? Buffer.byteLength(file.content, 'utf8');
    return {
      path: file.path,
      bytes,
      lines,
      kind,
      roles,
      taskMatches: matches,
      summary: `${roles.join(', ')} file with ${lines} lines${matches.length ? `; supports: ${matches.slice(0, 3).join('; ')}` : ''}.`
    };
  });
  const taskEvidence: TaskCriterion[] = tokenGroups.map(({ criterion, tokens }) => {
    const matchedTokens = tokens.filter((token) => files.some((file) => `${file.path}\n${file.content}`.toLowerCase().includes(token)));
    const evidenceFiles = files
      .filter((file) => tokens.some((token) => `${file.path}\n${file.content}`.toLowerCase().includes(token)))
      .map((file) => file.path);
    const coverage = matchedTokens.length / Math.max(1, tokens.length);
    const requiredCoverage = Math.max(0.25, Math.min(1, strictness / 100));
    return {
      criterion,
      requiredTokens: tokens,
      matchedTokens,
      evidenceFiles,
      coverage,
      satisfied: tokens.length > 0 && coverage >= requiredCoverage && matchedTokens.length > 0
    };
  });
  const taskCoverage = taskEvidence.length ? taskEvidence.reduce((sum, item) => sum + item.coverage, 0) / taskEvidence.length : 0;
  return {
    fileAnalysis,
    taskEvidence,
    taskMatches: [...new Set(taskEvidence.flatMap((item) => item.evidenceFiles))],
    matchedTokens: [...new Set(taskEvidence.flatMap((item) => item.matchedTokens))],
    taskCoverage,
    taskAvailable: taskEvidence.length > 0 && taskEvidence.every((item) => item.satisfied)
  };
}
