type EvidenceRecord = Record<string, unknown>;

type Explanation = {
  headline: string;
  confidence: string;
  howItHappened: string[];
  whatWentWrong: string[];
  whyThisScore: string[];
  nextSteps: string[];
  verification: string[];
};

function list(value: unknown) {
  return Array.isArray(value) ? value.map(String).filter(Boolean) : [];
}

export function explainEvaluation(result: EvidenceRecord): Explanation {
  const scan = (result.scan ?? {}) as EvidenceRecord;
  const assessment = (scan.assessment ?? {}) as EvidenceRecord;
  const content = (scan.content ?? {}) as EvidenceRecord;
  const score = Number(result.score ?? scan.score ?? 0);
  const analyzed = Number(scan.analyzedFileCount ?? 0);
  const total = Number(scan.fileCount ?? analyzed);
  const skipped = list(scan.skippedFiles);
  const taskMatches = list(content.taskMatches ?? scan.taskMatches);
  const concerns = list(assessment.concerns);
  const improvements = list(assessment.improvements);
  const verification: string[] = [];
  const howItHappened: string[] = [];
  const whatWentWrong: string[] = [...concerns];
  const whyThisScore: string[] = [];
  const nextSteps: string[] = [...improvements];

  if (result.studentProfile) verification.push(`Student profile resolved: ${String(result.studentProfile)}.`);
  if (result.repository) verification.push(`Repository selected: ${String(result.repository)}.`);
  howItHappened.push('Validated the supplied profile or repository link before grading.');
  if (result.repository) howItHappened.push(`Opened the repository tree for ${String(result.repository)}.`);
  if (total > 0) verification.push(`${analyzed} of ${total} repository files were opened for analysis.`);
  if (skipped.length) verification.push(`${skipped.length} item(s) were excluded or unavailable and are listed in the report.`);
  if (analyzed > 0) howItHappened.push(`Read ${analyzed} eligible file(s) and collected structure, content, dependency, and implementation signals.`);
  howItHappened.push('Compared the requested task terms with readable file paths and file content.');
  howItHappened.push('Calculated separate structure, code quality, implementation, and product-readiness dimensions.');
  if (scan.scanComplete === false) verification.push('The scan reached a safety limit, so the result is incomplete.');
  if (scan.contentRead === false) verification.push('Repository content could not be read; no implementation grade should be trusted.');
  if (taskMatches.length) verification.push(`Task evidence was found in ${taskMatches.length} recorded match(es).`);
  else verification.push('No task-specific evidence was recorded in readable content.');

  if (result.errorCode) whatWentWrong.push(`Evaluation stopped with status ${String(result.errorCode)}.`);
  if (result.taskAvailable === false) whatWentWrong.push('The requested task was not confirmed in repository content, so a normal implementation grade was not assigned.');
  if (!whatWentWrong.length) whatWentWrong.push('No blocking issue was detected by the automated checks.');

  const dimensions: Array<[string, number]> = [
    ['Structure', Number(assessment.structure ?? 0)],
    ['Code quality', Number(assessment.codeQuality ?? 0)],
    ['Task implementation', Number(assessment.implementation ?? 0)],
    ['Final product readiness', Number(assessment.product ?? 0)]
  ];
  dimensions.sort((left, right) => left[1] - right[1]);
  dimensions.forEach(([name, value]) => whyThisScore.push(`${name}: ${value}/25 contributed to the total.`));
  if (score < 60) whyThisScore.push('The score is low because the evidence-backed dimensions did not reach the passing range.');
  else if (score < 80) whyThisScore.push('The score is moderate because the repository shows implementation evidence but has quality or readiness gaps.');
  else whyThisScore.push('The score is high because task evidence and implementation signals were found across the inspected repository.');

  if (!nextSteps.length) nextSteps.push('Run the project tests and compare the implementation against the full rubric manually.');
  const confidence = analyzed > 0 && scan.scanComplete !== false && (result.taskAvailable !== false || taskMatches.length > 0) ? 'Evidence-backed' : 'Limited evidence';
  const headline = result.taskAvailable === false ? 'Task was not verified in repository content.' : `The repository received ${score}/100 (${String(result.grade ?? 'N/A')}) from inspected evidence.`;

  return { headline, confidence, howItHappened, whatWentWrong, whyThisScore, nextSteps, verification };
}
