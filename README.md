# Task 6 — Transcript Validation System

**Module:** Validation
**Difficulty:** Medium
**Duration:** 1 Week

---

## Objective

Validate transcripts before they enter the evaluation pipeline.

---

## What to Build

- Empty transcript detection
- Noise-only transcript detection
- Malformed text detection
- Multilingual artifact detection (constraint)

---

## Project Structure

```
task6-transcript-validator/
└── src/
    ├── transcriptValidator.js    ← Core validator (all checks)
    ├── validationMiddleware.js   ← Express middleware for eval route
    ├── validator.test.js         ← Test suite (23 tests)
    └── README.md
```

---

## Setup

No dependencies required — uses Node.js stdlib only.

```bash
# Run tests
node src/validator.test.js
```

---

## Integration

```js
// Option 1: Use directly
const { validateTranscript } = require('./src/transcriptValidator');

const result = validateTranscript(transcript);

if (!result.valid) {
  console.log(result.errors);   // fatal issues
} else {
  console.log(result.warnings); // non-fatal warnings
  pipeline.evaluate(result.cleaned); // use cleaned transcript
}

// Option 2: Express middleware
const validateTranscriptMiddleware = require('./src/validationMiddleware');
app.post('/evaluate', validateTranscriptMiddleware, evaluationHandler);
// req.transcript → cleaned transcript
// req.transcriptWarnings → any warnings
```

---

## Validation Checks

### 1. Empty Transcript (fatal)

| Code | Trigger |
|------|---------|
| `EMPTY_NULL` | Input is null or not a string |
| `EMPTY_BLANK` | Whitespace only |
| `EMPTY_TOO_SHORT` | Less than 10 characters |
| `EMPTY_FEW_WORDS` | Less than 3 words |

### 2. Noise-Only Transcript (fatal)

Detects transcripts where ≥85% of lines are noise:

- `[inaudible]`, `[silence]`, `[crosstalk]`
- `(noise)`, `(music)`, `(laughter)`
- Lines with only punctuation / symbols (`....`, `----`, `~~~~`)
- Filler words only (`um`, `uh`, `hmm`, `ah`)

| Code | Trigger |
|------|---------|
| `NOISE_ONLY` | ≥85% of lines are noise (fatal) |
| `NOISE_PARTIAL` | Some noise lines present (warning only) |

### 3. Malformed Text (fatal)

| Code | Trigger |
|------|---------|
| `MALFORMED_UNBALANCED_BRACKETS` | `[` or `(` opened but not closed |
| `MALFORMED_HTML_ENTITIES` | `&amp;`, `&lt;`, `&gt;`, `&nbsp;`, `&quot;` |
| `MALFORMED_REPEATED_CHARS` | Same character repeated 10+ times |
| `MALFORMED_NULL_BYTES` | `\x00` present |
| `MALFORMED_CONTROL_CHARACTERS` | Non-printable control characters |
| `MALFORMED_LONG_LINE` | Any line exceeds 2000 characters |

### 4. Multilingual Artifacts (warning)

Detects mixed scripts (Latin, Devanagari, Arabic, Chinese, Cyrillic, Hangul, Japanese).
If a secondary script exceeds 15% of total script characters → `MULTILINGUAL_ARTIFACT` warning.
Does **not** block the transcript — warns downstream services.

---

## Return Value

```js
{
  valid: true | false,
  errors: [
    { code: 'ERROR_CODE', message: 'Human readable message', details?: {} }
  ],
  warnings: [
    { code: 'WARNING_CODE', message: '...', severity: 'warning', details?: {} }
  ],
  cleaned: "transcript with noise lines stripped" | null,
  meta: {
    charCount: 320,
    wordCount: 54,
    lineCount: 8
  }
}
```

---

## Test Results

```
Empty Transcript
  ✓  null input → invalid
  ✓  empty string → invalid
  ✓  whitespace only → invalid
  ✓  too short string → invalid
  ✓  too few words → invalid
  ✓  valid transcript → valid

Noise-Only Transcript
  ✓  [inaudible] lines only → invalid
  ✓  (...) noise lines only → invalid
  ✓  symbols only → invalid
  ✓  filler words only → invalid
  ✓  mixed noise + real speech → valid with warning
  ✓  cleaned transcript strips noise lines

Malformed Text
  ✓  unbalanced brackets → invalid
  ✓  HTML entities → invalid
  ✓  repeated characters (keyboard spam) → invalid
  ✓  null bytes → invalid
  ✓  control characters → invalid
  ✓  clean text → no malformed errors

Multilingual Artifacts
  ✓  pure English → no multilingual warning
  ✓  heavy Devanagari in English transcript → multilingual warning
  ✓  multilingual warning does not block valid transcript

Meta fields
  ✓  valid transcript returns meta
  ✓  invalid transcript returns null cleaned

──────────────────────────────────────────────────
  Total: 23  ✓ Passed: 23  ✗ Failed: 0
──────────────────────────────────────────────────
```

---

## Deliverable

`transcriptValidator.js` is the transcript validator required by Task 6.
It covers empty transcripts, noise-only transcripts, malformed text, and multilingual artifacts.
