/**
 * transcriptValidator.js — Task 6: Transcript Validation System
 * Validates interview transcripts before they enter the evaluation pipeline.
 *
 * Usage:
 *   const { validateTranscript } = require('./transcriptValidator');
 *   const result = validateTranscript(transcript);
 *   if (!result.valid) console.log(result.errors);
 */

// ─── Constants ────────────────────────────────────────────────────────────────

const NOISE_PATTERNS = [
  /^\s*\[.*?\]\s*$/,           // [inaudible], [crosstalk], [silence]
  /^\s*\(.*?\)\s*$/,           // (noise), (music), (laughter)
  /^[\s\.\-_~*#@!?]+$/,        // only punctuation / symbols
  /^(um+|uh+|ah+|hmm+|err+)\s*$/i,  // filler words only
  /^\s*\.{2,}\s*$/,            // ellipsis lines
];

const MALFORMED_CHECKS = [
  { name: 'unbalanced_brackets',  re: /[\[\(][^\]\)]{0,200}$/ },
  { name: 'html_entities',        re: /&(amp|lt|gt|nbsp|quot);/ },
  { name: 'repeated_chars',       re: /(.)\1{9,}/ },
  { name: 'null_bytes',           re: /\x00/ },
  { name: 'control_characters',   re: /[\x01-\x08\x0B\x0C\x0E-\x1F]/ },
];

// Multilingual artifact detection — transcripts should be in one primary language
const SCRIPT_RANGES = {
  latin:      /[\u0041-\u007A\u00C0-\u024F]/g,
  devanagari: /[\u0900-\u097F]/g,
  arabic:     /[\u0600-\u06FF]/g,
  chinese:    /[\u4E00-\u9FFF]/g,
  cyrillic:   /[\u0400-\u04FF]/g,
  hangul:     /[\uAC00-\uD7AF]/g,
  japanese:   /[\u3040-\u30FF]/g,
};

const MIN_WORDS        = 3;
const MIN_CHARS        = 10;
const NOISE_THRESHOLD  = 0.85;   // >85% noise lines → noise-only transcript
const MIXED_LANG_RATIO = 0.15;   // secondary script >15% of total script chars → multilingual artifact

// ─── Validation Checks ────────────────────────────────────────────────────────

function checkEmpty(text) {
  if (!text || typeof text !== 'string') {
    return { code: 'EMPTY_NULL', message: 'Transcript is null or not a string.' };
  }
  const stripped = text.trim();
  if (stripped.length === 0 || text.length === 0) {
    return { code: 'EMPTY_BLANK', message: 'Transcript is empty (whitespace only).' };
  }
  if (stripped.length < MIN_CHARS) {
    return { code: 'EMPTY_TOO_SHORT', message: `Transcript too short (${stripped.length} chars, minimum ${MIN_CHARS}).` };
  }
  const wordCount = stripped.split(/\s+/).filter(w => w.length > 0).length;
  if (wordCount < MIN_WORDS) {
    return { code: 'EMPTY_FEW_WORDS', message: `Transcript has only ${wordCount} word(s), minimum is ${MIN_WORDS}.` };
  }
  return null;
}

function checkNoiseOnly(text) {
  const lines = text.split(/\n+/).map(l => l.trim()).filter(l => l.length > 0);
  if (lines.length === 0) return null;

  const noiseLines = lines.filter(line =>
    NOISE_PATTERNS.some(pattern => pattern.test(line))
  );

  const ratio = noiseLines.length / lines.length;
  if (ratio >= NOISE_THRESHOLD) {
    return {
      code:    'NOISE_ONLY',
      message: `Transcript is ${Math.round(ratio * 100)}% noise lines (${noiseLines.length}/${lines.length}). No meaningful speech content detected.`,
      details: { noiseLines, ratio },
    };
  }

  // Partial noise — warn but don't fail
  if (noiseLines.length > 0) {
    return {
      code:     'NOISE_PARTIAL',
      message:  `${noiseLines.length} noise line(s) detected and will be stripped before evaluation.`,
      severity: 'warning',
      details:  { noiseLines, ratio },
    };
  }
  return null;
}

function checkMalformed(text) {
  const errors = [];
  for (const { name, re } of MALFORMED_CHECKS) {
    if (re.test(text)) {
      errors.push({ code: `MALFORMED_${name.toUpperCase()}`, message: `Malformed text: ${name.replace(/_/g, ' ')} detected.` });
    }
  }

  // Check for extremely long lines (likely concatenated without newlines)
  const lines = text.split('\n');
  const longLines = lines.filter(l => l.length > 2000);
  if (longLines.length > 0) {
    errors.push({ code: 'MALFORMED_LONG_LINE', message: `${longLines.length} line(s) exceed 2000 characters — may indicate missing newlines.` });
  }

  return errors.length > 0 ? errors : null;
}

function checkMultilingualArtifacts(text) {
  const counts = {};
  let total = 0;

  for (const [script, re] of Object.entries(SCRIPT_RANGES)) {
    const matches = text.match(new RegExp(re.source, 'g')) || [];
    counts[script] = matches.length;
    total += matches.length;
  }

  if (total === 0) return null;

  // Find dominant script
  const dominant = Object.entries(counts).sort((a, b) => b[1] - a[1])[0];
  const secondary = Object.entries(counts)
    .filter(([s]) => s !== dominant[0])
    .filter(([, c]) => c > 0 && c / total > MIXED_LANG_RATIO);

  if (secondary.length > 0) {
    const details = secondary.map(([s, c]) =>
      `${s}: ${c} chars (${Math.round(c / total * 100)}%)`
    ).join(', ');
    return {
      code:     'MULTILINGUAL_ARTIFACT',
      message:  `Mixed scripts detected — dominant: ${dominant[0]}, secondary: ${details}. May indicate copy-paste artifacts or OCR errors.`,
      severity: 'warning',
      details:  { counts, dominant: dominant[0], secondary },
    };
  }
  return null;
}

// ─── Main Validator ───────────────────────────────────────────────────────────

function validateTranscript(text) {
  const errors   = [];
  const warnings = [];

  // 1. Empty check (fatal)
  const emptyErr = checkEmpty(text);
  if (emptyErr) {
    return { valid: false, errors: [emptyErr], warnings: [], cleaned: null };
  }

  // 2. Noise-only check (fatal if all noise, warning if partial)
  const noiseResult = checkNoiseOnly(text);
  if (noiseResult) {
    if (noiseResult.severity === 'warning') {
      warnings.push(noiseResult);
    } else {
      errors.push(noiseResult);
    }
  }

  // 3. Malformed text check (fatal)
  const malformedErrors = checkMalformed(text);
  if (malformedErrors) {
    errors.push(...malformedErrors);
  }

  // 4. Multilingual artifact check (warning)
  const multiLangResult = checkMultilingualArtifacts(text);
  if (multiLangResult) {
    warnings.push(multiLangResult);
  }

  const valid = errors.length === 0;

  // Produce cleaned version (strip noise lines) for downstream use
  const cleaned = valid ? cleanTranscript(text) : null;

  return {
    valid,
    errors,
    warnings,
    cleaned,
    meta: {
      charCount:  text.trim().length,
      wordCount:  text.trim().split(/\s+/).filter(w => w.length > 0).length,
      lineCount:  text.split('\n').filter(l => l.trim().length > 0).length,
    },
  };
}

// ─── Cleaner ─────────────────────────────────────────────────────────────────

function cleanTranscript(text) {
  return text
    .split('\n')
    .filter(line => !NOISE_PATTERNS.some(p => p.test(line.trim())))
    .join('\n')
    .replace(/\x00/g, '')
    .replace(/[\x01-\x08\x0B\x0C\x0E-\x1F]/g, '')
    .trim();
}

module.exports = { validateTranscript, cleanTranscript };
