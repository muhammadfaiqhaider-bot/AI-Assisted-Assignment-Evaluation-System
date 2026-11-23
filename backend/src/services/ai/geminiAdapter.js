const EvaluationError = require('./evaluationError');
const { buildEvaluationPrompt } = require('./promptBuilder');

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const DEFAULT_TIMEOUT_MS = 60000;

function parseRetryAfter(value) {
  if (typeof value !== 'string' || !value.trim()) {
    return null;
  }
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }
  const date = Date.parse(value);
  if (Number.isNaN(date)) {
    return null;
  }
  return Math.max(0, date - Date.now());
}

function createGeminiAdapter(options = {}) {
  const apiKey = options.apiKey === undefined
    ? process.env.GEMINI_API_KEY
    : options.apiKey;
  const model = options.model || process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
  const fetchImpl = options.fetchImpl || globalThis.fetch;

  if (typeof fetchImpl !== 'function') {
    throw new TypeError('The Gemini adapter requires a Fetch implementation.');
  }
  if (!/^[A-Za-z0-9._-]{1,100}$/.test(model)) {
    throw new TypeError('GEMINI_MODEL contains unsupported characters.');
  }

  return {
    provider: 'gemini',
    model,

    async evaluate({ submissionText, rubric }) {
      if (!apiKey) {
        throw new EvaluationError(
          'AI_NOT_CONFIGURED',
          'Gemini is not configured. Set GEMINI_API_KEY before evaluation.',
        );
      }

      const prompt = buildEvaluationPrompt({ submissionText, rubric });
      let response;
      try {
        response = await fetchImpl(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
            },
            body: JSON.stringify({
              systemInstruction: {
                parts: [{ text: prompt.systemInstruction }],
              },
              contents: [{
                role: 'user',
                parts: [{ text: prompt.userPrompt }],
              }],
              generationConfig: {
                responseMimeType: 'application/json',
                responseSchema: {
                  type: 'OBJECT',
                  properties: {
                    criteria: {
                      type: 'ARRAY',
                      items: {
                        type: 'OBJECT',
                        properties: {
                          criterionId: { type: 'STRING' },
                          suggestedMark: { type: 'NUMBER' },
                          explanation: { type: 'STRING' },
                        },
                        required: ['criterionId', 'suggestedMark', 'explanation'],
                      },
                    },
                  },
                  required: ['criteria'],
                },
                // No sampling parameters: Google's migration guide for the
                // 3.5/3.6 model family deprecates temperature, top_p and top_k.
              },
            }),
            signal: AbortSignal.timeout(timeoutMs),
          },
        );
      } catch {
        throw new EvaluationError(
          'AI_PROVIDER_UNAVAILABLE',
          'Gemini could not be reached. The evaluation will be retried.',
          true,
        );
      }

      if (!response.ok) {
        if (response.status === 404) {
          throw new EvaluationError(
            'AI_MODEL_NOT_FOUND',
            'The configured Gemini model is unavailable. Check GEMINI_MODEL against the current supported model list.',
          );
        }

        const retryAfterMs = parseRetryAfter(
          response.headers && typeof response.headers.get === 'function'
            ? response.headers.get('retry-after')
            : null,
        );
        if (response.status === 429) {
          const rateLimited = new EvaluationError(
            'AI_RATE_LIMITED',
            'Gemini rate limit reached. The evaluation will be retried after a delay.',
            true,
          );
          rateLimited.retryAfterMs = retryAfterMs;
          throw rateLimited;
        }

        const retryable = response.status === 408 || response.status >= 500;
        const failure = new EvaluationError(
          retryable ? 'AI_PROVIDER_UNAVAILABLE' : 'AI_PROVIDER_REJECTED',
          retryable
            ? 'Gemini is temporarily unavailable. The evaluation will be retried.'
            : 'Gemini rejected the evaluation request; check the provider configuration.',
          retryable,
        );
        failure.retryAfterMs = retryable ? retryAfterMs : null;
        throw failure;
      }

      let payload;
      try {
        payload = await response.json();
      } catch {
        throw new EvaluationError(
          'AI_INVALID_RESPONSE',
          'Gemini returned an unreadable response.',
          true,
        );
      }

      const text = payload.candidates
        && payload.candidates[0]
        && payload.candidates[0].content
        && payload.candidates[0].content.parts
        && payload.candidates[0].content.parts
          .map((part) => part.text)
          .filter((part) => typeof part === 'string')
          .join('');

      if (!text) {
        throw new EvaluationError(
          'AI_INVALID_RESPONSE',
          'Gemini did not return evaluation content.',
        );
      }

      return text;
    },
  };
}

module.exports = {
  DEFAULT_MODEL,
  createGeminiAdapter,
  parseRetryAfter,
};
