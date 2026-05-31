/**
 * validator.test.js — Test suite for Task 6: Transcript Validation System
 * Run: node validator.test.js
 */

const { validateTranscript } = require('./transcriptValidator');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    console.log(`  ✓  ${name}`);
    passed++;
  } catch (e) {
    console.log(`  ✗  ${name}`);
    console.log(`     → ${e.message}`);
    failed++;
  }
}

function assert(condition, msg) {
  if (!condition) throw new Error(msg || 'Assertion failed');
}

// ─── Empty Transcript ──────────────────────────────────────────────────────
console.log('\nEmpty Transcript');

test('null input → invalid', () => {
  const r = validateTranscript(null);
  assert(!r.valid, 'expected invalid');
  assert(r.errors[0].code === 'EMPTY_NULL');
});

test('empty string → invalid', () => {
  const r = validateTranscript('');
  assert(!r.valid);
  assert(r.errors[0].code.startsWith('EMPTY'));
});

test('whitespace only → invalid', () => {
  const r = validateTranscript('   \n\t  ');
  assert(!r.valid);
  assert(r.errors[0].code === 'EMPTY_BLANK');
});

test('too short string → invalid', () => {
  const r = validateTranscript('Hi');
  assert(!r.valid);
  assert(r.errors[0].code.startsWith('EMPTY'));
});

test('too few words → invalid', () => {
  const r = validateTranscript('Hello world');
  assert(!r.valid);
  assert(r.errors[0].code.startsWith('EMPTY'));
});

test('valid transcript → valid', () => {
  const r = validateTranscript('My name is Pratham and I am applying for this role.');
  assert(r.valid, `expected valid, got errors: ${JSON.stringify(r.errors)}`);
});

// ─── Noise-Only Transcript ─────────────────────────────────────────────────
console.log('\nNoise-Only Transcript');

test('[inaudible] lines only → invalid', () => {
  const r = validateTranscript('[inaudible]\n[inaudible]\n[silence]\n[crosstalk]');
  assert(!r.valid);
  assert(r.errors[0].code === 'NOISE_ONLY');
});

test('(...) noise lines only → invalid', () => {
  const r = validateTranscript('(music)\n(laughter)\n(noise)\n(background noise)');
  assert(!r.valid);
  assert(r.errors[0].code === 'NOISE_ONLY');
});

test('symbols only → invalid', () => {
  const r = validateTranscript('....\n----\n~~~~\n####');
  assert(!r.valid);
  assert(r.errors[0].code === 'NOISE_ONLY');
});

test('filler words only → invalid', () => {
  const r = validateTranscript('um\nuh\nahh\nhmm\nuh\numm\num');
  assert(!r.valid);
  assert(r.errors[0].code === 'NOISE_ONLY');
});

test('mixed noise + real speech → valid with warning', () => {
  const r = validateTranscript('[inaudible]\nI have three years of experience in backend development.\n[crosstalk]');
  assert(r.valid, `expected valid, got errors: ${JSON.stringify(r.errors)}`);
  assert(r.warnings.some(w => w.code === 'NOISE_PARTIAL'), 'expected NOISE_PARTIAL warning');
});

test('cleaned transcript strips noise lines', () => {
  const r = validateTranscript('[inaudible]\nI have strong Python skills.\n[silence]');
  assert(r.valid);
  assert(!r.cleaned.includes('[inaudible]'), 'noise line should be stripped');
  assert(r.cleaned.includes('Python'), 'real content should remain');
});

// ─── Malformed Text ────────────────────────────────────────────────────────
console.log('\nMalformed Text');

test('unbalanced brackets → invalid', () => {
  const r = validateTranscript('I worked on a project with [incomplete');
  assert(!r.valid);
  assert(r.errors.some(e => e.code === 'MALFORMED_UNBALANCED_BRACKETS'));
});

test('HTML entities → invalid', () => {
  const r = validateTranscript('I worked at Company &amp; Partners for three years.');
  assert(!r.valid);
  assert(r.errors.some(e => e.code === 'MALFORMED_HTML_ENTITIES'));
});

test('repeated characters (keyboard spam) → invalid', () => {
  const r = validateTranscript('I am a developerrrrrrrrrrrrr.');
  assert(!r.valid);
  assert(r.errors.some(e => e.code === 'MALFORMED_REPEATED_CHARS'));
});

test('null bytes → invalid', () => {
  const r = validateTranscript('Valid text\x00with null byte.');
  assert(!r.valid);
  assert(r.errors.some(e => e.code === 'MALFORMED_NULL_BYTES'));
});

test('control characters → invalid', () => {
  const r = validateTranscript('Text with\x07control chars.');
  assert(!r.valid);
  assert(r.errors.some(e => e.code === 'MALFORMED_CONTROL_CHARACTERS'));
});

test('clean text → no malformed errors', () => {
  const r = validateTranscript('I have experience with Node.js, Python, and React. I enjoy building scalable systems.');
  assert(r.valid, `expected valid, got: ${JSON.stringify(r.errors)}`);
});

// ─── Multilingual Artifacts ────────────────────────────────────────────────
console.log('\nMultilingual Artifacts');

test('pure English → no multilingual warning', () => {
  const r = validateTranscript('I have five years of experience building distributed systems at scale.');
  assert(!r.warnings.some(w => w.code === 'MULTILINGUAL_ARTIFACT'));
});

test('heavy Devanagari in English transcript → multilingual warning', () => {
  const mixed = 'My experience includes ' + 'मेरा नाम प्रतहम है और मैं '.repeat(5) + 'backend development.';
  const r = validateTranscript(mixed);
  assert(r.warnings.some(w => w.code === 'MULTILINGUAL_ARTIFACT'), 'expected multilingual warning');
});

test('multilingual warning does not block valid transcript', () => {
  const mixed = 'My experience includes ' + 'مرحبا بكم '.repeat(6) + 'working on scalable APIs and systems design.';
  const r = validateTranscript(mixed);
  assert(r.valid, 'should still be valid with just a warning');
  assert(r.warnings.some(w => w.code === 'MULTILINGUAL_ARTIFACT'));
});

// ─── Meta ─────────────────────────────────────────────────────────────────
console.log('\nMeta fields');

test('valid transcript returns meta', () => {
  const r = validateTranscript('I built a REST API using Node.js and deployed it on AWS.');
  assert(r.meta.wordCount > 0);
  assert(r.meta.charCount > 0);
  assert(r.meta.lineCount > 0);
});

test('invalid transcript returns null cleaned', () => {
  const r = validateTranscript('');
  assert(r.cleaned === null);
});

// ─── Summary ──────────────────────────────────────────────────────────────
console.log(`\n${'─'.repeat(50)}`);
console.log(`  Total: ${passed + failed}  ✓ Passed: ${passed}  ✗ Failed: ${failed}`);
console.log(`${'─'.repeat(50)}\n`);

if (failed > 0) process.exit(1);
