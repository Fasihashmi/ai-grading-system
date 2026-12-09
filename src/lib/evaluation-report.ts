import fs from 'node:fs/promises';
import path from 'node:path';

function list(value: unknown) {
  return Array.isArray(value) && value.length ? value.map(String) : ['None recorded'];
}

function markdownList(items: string[] | undefined) {
  return items?.length ? items.map((item) => `- ${item}`).join('\n') : '- None recorded';
}

export async function writeEvaluationReport(evaluationId: number, result: Record<string, unknown>) {
  const reportsDirectory = path.join(process.cwd(), 'data', 'reports');
  await fs.mkdir(reportsDirectory, { recursive: true });
  const baseName = `evaluation-${evaluationId}`;
  const jsonPath = path.join(reportsDirectory, `${baseName}.json`);
  const markdownPath = path.join(reportsDirectory, `${baseName}.md`);
  const textPath = path.join(reportsDirectory, `${baseName}.txt`);
  const scan = (result.scan ?? {}) as Record<string, unknown>;
  const structure = (scan.structure ?? {}) as Record<string, unknown>;
  const content = (scan.content ?? {}) as Record<string, unknown>;
  const assessment = (scan.assessment ?? {}) as Record<string, unknown>;
  const files = Array.isArray(scan.files) ? scan.files as Array<Record<string, unknown>> : [];
  const fileAnalysis = Array.isArray(scan.fileAnalysis) ? scan.fileAnalysis as Array<Record<string, unknown>> : [];
  const taskEvidence = Array.isArray(scan.taskEvidence) ? scan.taskEvidence as Array<Record<string, unknown>> : [];
  const architecture = (scan.architecture ?? {}) as Record<string, unknown>;
  const architectureCriteria = Array.isArray(architecture.criteria) ? architecture.criteria as Array<Record<string, unknown>> : [];
  const report = {
    generatedAt: new Date().toISOString(),
    evaluationId,
    result,
    inspectedFiles: files.length,
    files
  };
  const fileInventory = files.length
    ? files.map((file) => {
      const analysis = fileAnalysis.find((item) => item.path === file.path);
      const roles = Array.isArray(analysis?.roles) ? analysis.roles.join(', ') : String(file.kind);
      return `- \`${String(file.path)}\` (${roles}, ${String(file.lines)} lines, ${String(file.bytes)} bytes): ${String(analysis?.summary ?? 'No file responsibility summary.')}`;
    }).join('\n')
    : '- No files recorded';
  await fs.writeFile(jsonPath, JSON.stringify(report, null, 2), 'utf8');
  const markdown = `# Repository Evaluation ${evaluationId}

- Generated: ${report.generatedAt}
- Repository: ${String(result.repository ?? scan.repository ?? 'Unknown')}
- Task: ${String(result.task ?? 'Unknown')}
- Score: ${String(result.score ?? 'N/A')}/100 (${String(result.grade ?? 'N/A')})
- Risk: ${String(result.riskLevel ?? 'Unspecified')}
- Inspection: ${String(scan.analyzedFileCount ?? files.length)} of ${String(scan.fileCount ?? files.length)} files analyzed
- Technologies used: ${Array.isArray(scan.technology) ? scan.technology.join(', ') || 'Unknown' : 'Unknown'}
- AI-use estimate: ${String((scan.aiUseEstimate as Record<string, unknown> | undefined)?.percent ?? 0)}% (signals only, not proof)
- Workload readiness: ${String((scan.workload as Record<string, unknown> | undefined)?.level ?? 'Unknown')} (${String((scan.workload as Record<string, unknown> | undefined)?.score ?? 0)}/100)

## Assessment

| Dimension | Score |
| --- | ---: |
| Structure | ${String(assessment.structure ?? 'N/A')}/25 |
| Code quality | ${String(assessment.codeQuality ?? 'N/A')}/25 |
| Task implementation | ${String(assessment.implementation ?? 'N/A')}/25 |
| Final product readiness | ${String(assessment.product ?? 'N/A')}/25 |

## What Was Inspected

- Languages: ${Array.isArray(scan.languages) ? scan.languages.join(', ') || 'Unknown' : 'Unknown'}
- Source files: ${String(scan.sourceFileCount ?? 'N/A')}
- Total analyzed bytes: ${String(scan.totalBytes ?? 'N/A')}
- Imports/dependencies: ${String(content.imports ?? 'N/A')}
- Functions/classes detected: ${String(content.functions ?? 'N/A')}
- Tests: ${String(structure.testFiles ?? 'N/A')}
- Documentation files: ${String(structure.documentationFiles ?? 'N/A')}
- Configuration files: ${String(structure.configFiles ?? 'N/A')}

## Strengths

${markdownList(assessment.strengths as string[] | undefined)}

## Concerns

${markdownList(assessment.concerns as string[] | undefined)}

## Recommended Improvements

${markdownList(assessment.improvements as string[] | undefined)}

## Evidence

${markdownList(scan.evidence as string[] | undefined)}

## Task Criteria

${taskEvidence.length ? taskEvidence.map((item) => `- ${item.satisfied ? 'Confirmed' : 'Not confirmed'} (${Math.round(Number(item.coverage ?? 0) * 100)}%): ${String(item.criterion)} — evidence files: ${Array.isArray(item.evidenceFiles) ? item.evidenceFiles.join(', ') || 'none' : 'none'}`).join('\n') : '- No criteria were extracted'}

## Architecture Checklist

- Score: ${String(architecture.satisfiedCount ?? 0)}/${String(architecture.totalCount ?? (architectureCriteria.length || 7))} (${String(architecture.score ?? 0)}%)

${architectureCriteria.length ? architectureCriteria.map((item) => `- ${item.satisfied ? 'Confirmed' : 'Not confirmed'}: ${String(item.id)}. ${String(item.criterion)} — ${String(item.details ?? '')} Evidence: ${Array.isArray(item.evidenceFiles) ? item.evidenceFiles.join(', ') || 'none' : 'none'}`).join('\n') : '- No architecture checklist was returned'}

## File Inventory

 ${fileInventory}
`;
  const explanation = (result.analysis ?? {}) as Record<string, unknown>;
  const text = [
    'AI CODE ASSESSMENT RESULT',
    '=========================',
    `Evaluation ID: ${evaluationId}`,
    `Generated: ${report.generatedAt}`,
    `Repository: ${String(result.repository ?? scan.repository ?? 'Unknown')}`,
    `Task: ${String(result.task ?? 'Unknown')}`,
    `Grade: ${String(result.grade ?? 'N/A')} (${String(result.score ?? 'N/A')}/100)`,
    `Risk: ${String(result.riskLevel ?? 'Unspecified')}`,
    `Confidence: ${String(explanation.confidence ?? 'Unknown')}`,
    '',
    'WHAT HAPPENED',
    '-------------',
    ...list(explanation.howItHappened as string[] | undefined),
    '',
    'WHY THIS GRADE',
    '--------------',
    ...list(explanation.whyThisScore as string[] | undefined),
    '',
    'WHAT WENT WRONG',
    '---------------',
    ...list(explanation.whatWentWrong as string[] | undefined),
    '',
    'WHAT WAS INSPECTED',
    '------------------',
    `Files opened: ${String(scan.analyzedFileCount ?? files.length)} of ${String(scan.fileCount ?? files.length)}`,
    `Technologies: ${Array.isArray(scan.technology) ? scan.technology.join(', ') || 'Unknown' : 'Unknown'}`,
    `AI-use estimate: ${String((scan.aiUseEstimate as Record<string, unknown> | undefined)?.percent ?? 0)}% (signals only, not proof)`,
    `Workload readiness: ${String((scan.workload as Record<string, unknown> | undefined)?.level ?? 'Unknown')} (${String((scan.workload as Record<string, unknown> | undefined)?.score ?? 0)}/100)`,
    '',
    'NEXT STEPS',
    '----------',
    ...list(explanation.nextSteps as string[] | undefined),
    '',
    'FILE INVENTORY',
    '--------------',
    ...files.map((file) => `${String(file.path)} | ${String(file.kind)} | ${String(file.lines)} lines | ${String(file.bytes)} bytes`)
  ].join('\n');
  await fs.writeFile(markdownPath, markdown, 'utf8');
  await fs.writeFile(textPath, text, 'utf8');
  return {
    json: path.relative(process.cwd(), jsonPath).replaceAll('\\', '/'),
    markdown: path.relative(process.cwd(), markdownPath).replaceAll('\\', '/'),
    text: path.relative(process.cwd(), textPath).replaceAll('\\', '/')
  };
}
