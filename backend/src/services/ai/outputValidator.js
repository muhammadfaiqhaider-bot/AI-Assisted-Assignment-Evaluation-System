const EvaluationError = require('./evaluationError');

const MAX_EXPLANATION_LENGTH = 4000;
const EXPECTED_TOP_LEVEL_KEYS = ['criteria'];
const EXPECTED_CRITERION_KEYS = ['criterionId', 'explanation', 'suggestedMark'];

function invalidOutput(message) {
  return new EvaluationError('AI_INVALID_OUTPUT', message);
}

function parseOutput(output) {
  if (typeof output !== 'string') {
    if (output && typeof output === 'object' && !Array.isArray(output)) {
      return output;
    }
    throw invalidOutput('The AI response must be a JSON object.');
  }

  try {
    return JSON.parse(output);
  } catch {
    throw invalidOutput('The AI response was not valid JSON.');
  }
}

function decimalToMinorUnits(value) {
  if (Math.abs(value * 100 - Math.round(value * 100)) > 1e-7) {
    const error = invalidOutput('Suggested marks may have at most two decimal places.');
    error.retryable = true;
    throw error;
  }
  return Math.round(value * 100);
}

function validateEvaluationOutput(output, rubric) {
  if (!Array.isArray(rubric) || rubric.length === 0) {
    throw new TypeError('A non-empty rubric is required to validate evaluation output.');
  }

  const parsed = parseOutput(output);
  if (
    Object.keys(parsed).sort().join(',') !== EXPECTED_TOP_LEVEL_KEYS.join(',')
    || !Array.isArray(parsed.criteria)
    || parsed.criteria.length !== rubric.length
  ) {
    throw invalidOutput('The AI response must contain exactly one result per rubric criterion.');
  }

  const expected = new Map(rubric.map((criterion) => [
    String(criterion.id),
    criterion,
  ]));
  if (expected.size !== rubric.length) {
    throw new TypeError('Rubric criterion IDs must be unique.');
  }

  const results = new Map();
  for (const item of parsed.criteria) {
    if (
      !item
      || typeof item !== 'object'
      || Array.isArray(item)
      || Object.keys(item).sort().join(',') !== EXPECTED_CRITERION_KEYS.join(',')
    ) {
      throw invalidOutput('An AI criterion result has an invalid shape.');
    }

    const criterionId = typeof item.criterionId === 'string'
      ? item.criterionId
      : '';
    const criterion = expected.get(criterionId);
    if (!criterion || results.has(criterionId)) {
      throw invalidOutput('The AI response contains an unknown or duplicate rubric criterion.');
    }

    if (
      typeof item.suggestedMark !== 'number'
      || !Number.isFinite(item.suggestedMark)
      || item.suggestedMark < 0
      || item.suggestedMark > criterion.maxMark
    ) {
      throw invalidOutput('An AI-suggested mark is outside its criterion maximum.');
    }

    const explanation = typeof item.explanation === 'string'
      ? item.explanation.trim()
      : '';
    if (!explanation || explanation.length > MAX_EXPLANATION_LENGTH) {
      throw invalidOutput('Each rubric criterion requires a valid explanation.');
    }

    results.set(criterionId, {
      criterionId,
      suggestedMark: decimalToMinorUnits(item.suggestedMark) / 100,
      explanation,
    });
  }

  const criteria = rubric.map((criterion) => results.get(String(criterion.id)));
  if (criteria.some((criterion) => !criterion)) {
    throw invalidOutput('The AI response is missing a rubric criterion.');
  }

  const totalMinorUnits = criteria.reduce(
    (total, criterion) => total + decimalToMinorUnits(criterion.suggestedMark),
    0,
  );
  return {
    criteria,
    totalSuggestedMarks: totalMinorUnits / 100,
  };
}

module.exports = {
  MAX_EXPLANATION_LENGTH,
  validateEvaluationOutput,
};
