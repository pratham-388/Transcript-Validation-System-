/**
 * validationMiddleware.js — Express middleware
 * Validates transcript before it reaches the evaluation service.
 *
 * Usage:
 *   const validateTranscriptMiddleware = require('./validationMiddleware');
 *   app.post('/evaluate', validateTranscriptMiddleware, evaluationHandler);
 */

const { validateTranscript } = require('./transcriptValidator');

function validateTranscriptMiddleware(req, res, next) {
  const transcript = req.body?.transcript;

  const result = validateTranscript(transcript);

  if (!result.valid) {
    return res.status(422).json({
      ok:      false,
      stage:   'transcript-validation',
      errors:  result.errors,
      warnings: result.warnings,
      meta:    result.meta || null,
    });
  }

  // Attach cleaned transcript and warnings to request for downstream use
  req.transcript         = result.cleaned;
  req.transcriptWarnings = result.warnings;
  req.transcriptMeta     = result.meta;

  if (result.warnings.length > 0) {
    res.setHeader('X-Transcript-Warnings', result.warnings.map(w => w.code).join(','));
  }

  next();
}

module.exports = validateTranscriptMiddleware;
