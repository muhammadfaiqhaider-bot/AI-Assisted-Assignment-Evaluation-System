const { randomUUID } = require('node:crypto');
const fs = require('node:fs/promises');
const EvaluationError = require('../services/ai/evaluationError');
const { validateEvaluationOutput } = require('../services/ai/outputValidator');
const {
  DocumentExtractionError,
  extractDocumentText,
  readPrivateSubmission,
} = require('../services/documentExtractionService');
const { resolveStoragePath } = require('../services/submissionStorageService');

const MAX_ATTEMPTS = 3;
const DEFAULT_CONCURRENCY = 2;
const DEFAULT_POLL_INTERVAL_MS = 5000;
const DEFAULT_LEASE_MS = 300000;

function positiveInteger(value, fallback, label, maximum = Number.MAX_SAFE_INTEGER) {
  if (value === undefined || value === '') {
    return fallback;
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new Error(`${label} must be an integer between 1 and ${maximum}.`);
  }
  return parsed;
}

function isRetryableDatabaseError(error) {
  return typeof error.code === 'string'
    && /^(08|40|53|57)/.test(error.code);
}

function normalizeFailure(error) {
  if (error instanceof EvaluationError || error instanceof DocumentExtractionError) {
    return {
      code: error.code,
      message: error.message,
      retryable: error.retryable === true,
      retryAfterMs: Number.isFinite(error.retryAfterMs) ? error.retryAfterMs : null,
    };
  }

  if (isRetryableDatabaseError(error)) {
    return {
      code: 'DATABASE_TEMPORARILY_UNAVAILABLE',
      message: 'Evaluation storage is temporarily unavailable; the job will be retried.',
      retryable: true,
    };
  }

  return {
    code: 'EVALUATION_FAILED',
    message: 'Evaluation could not be completed; manual review is required.',
    retryable: false,
  };
}

const MAX_RETRY_DELAY_MS = 600000;

// Provider-supplied Retry-After wins. Rate limits are per minute, so they
// back off for 30 s, 60 s, ...; other temporary failures use 2 s, 4 s, ...
function retryDelay(attemptCount, failure = {}) {
  const exponent = Math.max(0, attemptCount - 1);
  if (Number.isFinite(failure.retryAfterMs) && failure.retryAfterMs > 0) {
    return Math.min(MAX_RETRY_DELAY_MS, Math.max(1000, Math.ceil(failure.retryAfterMs)));
  }
  if (failure.code === 'AI_RATE_LIMITED') {
    return Math.min(MAX_RETRY_DELAY_MS, 30000 * (2 ** exponent));
  }
  return Math.min(300000, 2000 * (2 ** exponent));
}

function createEvaluationWorker(options = {}) {
  const repository = options.repository;
  const aiAdapter = options.aiAdapter;
  const extractText = options.extractDocumentText || extractDocumentText;
  const initializeStorage = options.initializeStorage;
  const resolvePath = options.resolveStoragePath || resolveStoragePath;
  const logger = options.logger || console;
  const workerId = options.workerId || randomUUID();
  const concurrency = positiveInteger(
    options.concurrency === undefined
      ? process.env.EVALUATION_WORKER_CONCURRENCY
      : options.concurrency,
    DEFAULT_CONCURRENCY,
    'EVALUATION_WORKER_CONCURRENCY',
    16,
  );
  const pollIntervalMs = positiveInteger(
    options.pollIntervalMs === undefined
      ? process.env.EVALUATION_POLL_INTERVAL_MS
      : options.pollIntervalMs,
    DEFAULT_POLL_INTERVAL_MS,
    'EVALUATION_POLL_INTERVAL_MS',
    60000,
  );
  const leaseMs = positiveInteger(
    options.leaseMs === undefined
      ? process.env.EVALUATION_JOB_LEASE_MS
      : options.leaseMs,
    DEFAULT_LEASE_MS,
    'EVALUATION_JOB_LEASE_MS',
    3600000,
  );

  if (!repository || typeof repository.claimNext !== 'function') {
    throw new TypeError('An evaluation job repository is required.');
  }
  if (!aiAdapter || typeof aiAdapter.evaluate !== 'function') {
    throw new TypeError('An AI evaluation adapter is required.');
  }
  if (typeof initializeStorage !== 'function') {
    throw new TypeError('A private submission storage initializer is required.');
  }

  async function processClaimedJob(job) {
    try {
      const context = await repository.getContext(job);
      if (!context) {
        return { status: 'stale' };
      }
      if (!context.criteria.length) {
        throw new EvaluationError(
          'RUBRIC_UNAVAILABLE',
          'The locked assignment rubric is unavailable; manual review is required.',
        );
      }

      const storage = await initializeStorage();
      const storagePath = resolvePath(storage.root, context.storageKey);
      const buffer = await readStoredSubmission(storagePath, context);
      const submissionText = await extractText({
        buffer,
        mimeType: context.mimeType,
        originalFilename: context.originalFilename,
      });
      const rawOutput = await aiAdapter.evaluate({
        submissionText,
        rubric: context.criteria,
      });
      const evaluation = validateEvaluationOutput(rawOutput, context.criteria);
      const saved = await repository.complete(job, context, evaluation, {
        provider: aiAdapter.provider || 'unknown',
        model: aiAdapter.model || 'unknown',
      });

      return { status: saved ? 'ready_for_review' : 'superseded' };
    } catch (error) {
      const failure = normalizeFailure(error);
      const status = await repository.fail(job, {
        code: failure.code,
        message: failure.message,
        retryable: failure.retryable,
        maxAttempts: MAX_ATTEMPTS,
        retryDelayMs: retryDelay(job.attemptCount, failure),
      });

      if (status === 'queued') {
        logger.warn(
          `Evaluation job ${job.jobId} failed on attempt ${job.attemptCount}; retry scheduled (${failure.code}).`,
        );
      } else if (status === 'needs_attention') {
        logger.error(
          `Evaluation job ${job.jobId} needs attention (${failure.code}).`,
        );
      }
      return { status: status || 'superseded', errorCode: failure.code };
    }
  }

  async function readStoredSubmission(storagePath, context) {
    try {
      const fileStat = await fs.stat(storagePath);
      if (!fileStat.isFile() || fileStat.size !== context.fileSizeBytes) {
        throw new DocumentExtractionError(
          'SUBMISSION_FILE_UNAVAILABLE',
          'The stored submission file is missing or incomplete.',
        );
      }

      return await readPrivateSubmission(
        storagePath,
        context.fileSizeBytes,
        context.sha256,
      );
    } catch (error) {
      if (error instanceof DocumentExtractionError) {
        throw error;
      }
      throw new DocumentExtractionError(
        'SUBMISSION_FILE_UNAVAILABLE',
        'The stored submission file is missing or unavailable.',
      );
    }
  }

  async function runOne() {
    const job = await repository.claimNext({ leaseMs, maxAttempts: MAX_ATTEMPTS, workerId });
    if (!job) {
      return { status: 'idle' };
    }
    return processClaimedJob(job);
  }

  let interval;
  let stopped = true;
  let pumping = false;
  let currentPump;
  const active = new Set();

  function pump() {
    if (stopped || pumping) {
      return currentPump || Promise.resolve();
    }
    pumping = true;

    currentPump = (async () => {
      while (active.size < concurrency) {
        let job;
        try {
          job = await repository.claimNext({
            leaseMs,
            maxAttempts: MAX_ATTEMPTS,
            workerId,
          });
        } catch (error) {
          logger.error(`Evaluation worker could not claim a job: ${error.message}`);
          break;
        }

        if (!job) {
          break;
        }

        let task;
        task = processClaimedJob(job)
          .catch((error) => {
            logger.error(`Evaluation job ${job.jobId} failed unexpectedly: ${error.message}`);
          })
          .finally(() => {
            active.delete(task);
            if (!stopped) {
              void pump();
            }
          });
        active.add(task);
      }
    })().finally(() => {
      pumping = false;
      currentPump = null;
    });

    return currentPump;
  }

  return {
    runOne,

    start() {
      if (!stopped) {
        return;
      }
      stopped = false;
      interval = setInterval(() => {
        void pump();
      }, pollIntervalMs);
      interval.unref();
      void pump();
    },

    async stop() {
      if (stopped) {
        return;
      }
      stopped = true;
      clearInterval(interval);
      interval = null;
      if (currentPump) {
        await currentPump;
      }
      await Promise.allSettled([...active]);
    },
  };
}

module.exports = {
  DEFAULT_CONCURRENCY,
  MAX_ATTEMPTS,
  createEvaluationWorker,
  normalizeFailure,
  retryDelay,
};
