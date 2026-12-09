export type AssessmentDimensions = {
  structure: number;
  codeQuality: number;
  implementation: number;
  product: number;
};

function dimension(value: number) {
  return Math.max(0, Math.min(25, Number.isFinite(value) ? value : 0));
}

export function scoreAssessment(input: AssessmentDimensions) {
  const assessment = {
    structure: dimension(input.structure),
    codeQuality: dimension(input.codeQuality),
    implementation: dimension(input.implementation),
    product: dimension(input.product)
  };
  return { ...assessment, total: assessment.structure + assessment.codeQuality + assessment.implementation + assessment.product };
}

export function gradeForScore(score: number) {
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  return 'F';
}
