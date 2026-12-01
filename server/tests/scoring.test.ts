import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canTransitionSessionState,
  computeNextRevisionSchedule,
  deriveCareerRank,
  evaluateFiveCriteria,
  redactSecrets,
} from '../labs/scoring';

test('session state machine enforces valid lifecycle transitions', () => {
  assert.equal(canTransitionSessionState('Requested', 'Provisioning'), true);
  assert.equal(canTransitionSessionState('Ready', 'Active'), true);
  assert.equal(canTransitionSessionState('Requested', 'Completed'), false);
  assert.equal(canTransitionSessionState('Expired', 'Active'), false);
  assert.equal(canTransitionSessionState('Completed', 'CleaningUp'), true);
});

test('five-criteria evaluator distinguishes sound vs insecure working solution', () => {
  const sound = evaluateFiveCriteria(
    [
      { id: '1', label: 'c1', criterion: 'correctness', passed: true, details: 'ok' },
      { id: '2', label: 'q1', criterion: 'technicalQuality', passed: true, details: 'ok' },
      { id: '3', label: 's1', criterion: 'security', passed: true, details: 'ok' },
      { id: '4', label: 'e1', criterion: 'efficiency', passed: true, details: 'ok' },
      { id: '5', label: 't1', criterion: 'troubleshooting', passed: true, details: 'ok' },
    ],
    'debugging'
  );
  assert.equal(sound.outcomeClassification, 'sound_solution');
  assert.equal(sound.weightedTotal, 100);

  const insecure = evaluateFiveCriteria(
    [
      { id: '1', label: 'c1', criterion: 'correctness', passed: true, details: 'ok' },
      { id: '2', label: 'q1', criterion: 'technicalQuality', passed: true, details: 'ok' },
      { id: '3', label: 's1', criterion: 'security', passed: false, details: '0777 permissions' },
      { id: '4', label: 'e1', criterion: 'efficiency', passed: true, details: 'ok' },
      { id: '5', label: 't1', criterion: 'troubleshooting', passed: true, details: 'ok' },
    ],
    'security_ctf'
  );
  assert.equal(insecure.outcomeClassification, 'insecure_working_solution');
  assert.ok(insecure.weightedTotal < 70);
});

test('spaced repetition resets interval on low mastery and expands on high mastery', () => {
  const weak = computeNextRevisionSchedule(7, 2.5, 35);
  assert.equal(weak.nextIntervalDays, 1);

  const strong = computeNextRevisionSchedule(7, 2.5, 95);
  assert.ok(strong.nextIntervalDays >= 14);
});

test('career rank derives from domain mastery averages', () => {
  assert.equal(deriveCareerRank([82, 80, 79]).level, 'Lead');
  assert.equal(deriveCareerRank([68, 70, 65]).level, 'Senior');
  assert.equal(deriveCareerRank([50, 55, 52]).level, 'Mid-Level');
  assert.equal(deriveCareerRank([25, 30, 40]).level, 'Junior');
});

test('secret redactor masks API keys, passwords, private keys, and DB URIs', () => {
  const sample = `
    export GEMINI_API_KEY="AIzaSyD1234567890abcdefghij"
    export AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE1234
    DB_URL=postgres://admin:SuperSecretPass@10.0.1.5:5432/prod
    Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.abc.def
    -----BEGIN RSA PRIVATE KEY-----
    MIIEowIBAAKCAQEAtest
    -----END RSA PRIVATE KEY-----
  `;
  const { redacted, redactedCount } = redactSecrets(sample);
  assert.ok(redactedCount >= 4);
  assert.equal(redacted.includes('AIzaSyD'), false);
  assert.equal(redacted.includes('SuperSecretPass'), false);
  assert.equal(redacted.includes('MIIEowIBAAKCAQEAtest'), false);
  assert.equal(redacted.includes('eyJhbGci'), false);
});
