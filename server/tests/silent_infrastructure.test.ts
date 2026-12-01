import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { RH124_CASES } from '../data/rh124Cases';
import { RH134_CASES } from '../data/rh134Cases';
import { getDb, resetDbForTests } from '../db/database';
import { seedDatabaseIfEmpty } from '../db/seed';
import { provisionLabSession, terminateLabSession } from '../labs/LabManager';
import { listInvestigationsPublic } from '../modules/engines';

const SERIES_ROOT = path.resolve('investigations/the-silent-infrastructure');

test('THE SILENT INFRASTRUCTURE: exactly 39 cases (20 RH124 + 19 RH134) matching official units', () => {
  assert.equal(RH124_CASES.length, 20);
  assert.equal(RH134_CASES.length, 19);

  const expectedRh124 = [
    'Introduction to Red Hat Enterprise Linux',
    'Accessing the Command Line',
    'Getting Help from Local Documentation',
    'Registering Systems for Red Hat Support',
    'Getting AI-assisted Help with RHEL Lightspeed',
    'Navigating the File-system Hierarchy',
    'Managing Files from the Command Line',
    'Editing Text Files',
    'Redirecting Shell Input and Output',
    'Managing Local Users and Groups',
    'Controlling Access to Files',
    'Installing and Updating Software with RPM',
    'Installing and Updating Applications by Using Flatpak',
    'Accessing Removable Media',
    'Monitoring and Managing Linux Processes',
    'Controlling Services and Daemons',
    'Introduction to Networking',
    'Managing Network Configuration',
    'Configuring and Securing SSH',
    'Comprehensive Review',
  ];

  const expectedRh134 = [
    'Shell Scripting and the Command Line',
    'Using Regular Expressions for Practical Applications',
    'Scheduling User Tasks',
    'Scheduling System Tasks',
    'Analyzing and Storing Logs',
    'Managing Security with SELinux',
    'Archiving Files',
    'Transferring Files',
    'Tuning System Performance',
    'Managing Basic Storage',
    'Managing Storage with Logical Volume Manager',
    'Controlling and Troubleshooting the Boot Process',
    'Recovering Superuser Access',
    'Managing Network Security',
    'Accessing Network-attached Storage',
    'Installing Red Hat Enterprise Linux',
    'Managing Containers with Podman',
    'Working with Image-based Red Hat Enterprise Linux',
    'Comprehensive Review',
  ];

  assert.deepEqual(
    RH124_CASES.map((c) => c.rhUnitTitle),
    expectedRh124
  );
  assert.deepEqual(
    RH134_CASES.map((c) => c.rhUnitTitle),
    expectedRh134
  );
});

test('Generated disk deliverables: all 39 DOSSIER.{html,pdf}, report-template.pdf, evidence, lab, and sealed keys exist without answer leaks', () => {
  assert.ok(fs.existsSync(path.join(SERIES_ROOT, 'MASTER_CASE_INDEX.html')));
  assert.ok(fs.existsSync(path.join(SERIES_ROOT, 'MASTER_CASE_INDEX.pdf')));
  assert.ok(fs.existsSync(path.join(SERIES_ROOT, 'SERIES_BIBLE.html')));
  assert.ok(fs.existsSync(path.join(SERIES_ROOT, 'SERIES_BIBLE.pdf')));
  assert.ok(fs.existsSync(path.join(SERIES_ROOT, 'CONTENT_COVERAGE_MATRIX.csv')));

  assert.ok(fs.statSync(path.join(SERIES_ROOT, 'MASTER_CASE_INDEX.pdf')).size > 15_000);
  assert.ok(fs.statSync(path.join(SERIES_ROOT, 'SERIES_BIBLE.pdf')).size > 15_000);

  const allCases = [...RH124_CASES, ...RH134_CASES];
  for (const c of allCases) {
    const dir = path.join(SERIES_ROOT, c.rhCourse, c.caseNumber);
    const htmlPath = path.join(dir, 'DOSSIER.html');
    const pdfPath = path.join(dir, 'DOSSIER.pdf');
    const tplPdfPath = path.join(dir, 'report-template.pdf');
    const caseJsonPath = path.join(dir, 'case.json');
    const sealedPath = path.join(dir, 'answer-key.sealed');

    assert.ok(fs.existsSync(htmlPath), `Missing DOSSIER.html for ${c.caseNumber}`);
    assert.ok(fs.existsSync(pdfPath), `Missing DOSSIER.pdf for ${c.caseNumber}`);
    assert.ok(fs.existsSync(tplPdfPath), `Missing report-template.pdf for ${c.caseNumber}`);
    assert.ok(fs.existsSync(caseJsonPath), `Missing case.json for ${c.caseNumber}`);
    assert.ok(fs.existsSync(sealedPath), `Missing answer-key.sealed for ${c.caseNumber}`);
    assert.ok(fs.existsSync(path.join(dir, 'lab/lab-manifest.json')), `Missing lab-manifest.json for ${c.caseNumber}`);
    assert.ok(fs.existsSync(path.join(dir, 'attachments/CHAIN_OF_CUSTODY.txt')), `Missing chain of custody for ${c.caseNumber}`);

    assert.ok(fs.statSync(pdfPath).size > 15_000, `DOSSIER.pdf unexpectedly small for ${c.caseNumber}`);
    assert.ok(fs.statSync(tplPdfPath).size > 10_000, `report-template.pdf unexpectedly small for ${c.caseNumber}`);

    const publicJson = JSON.parse(fs.readFileSync(caseJsonPath, 'utf8'));
    assert.equal(publicJson.sealedAnswerKey, undefined, `Public case.json leaked sealedAnswerKey for ${c.caseNumber}`);

    const publicHtml = fs.readFileSync(htmlPath, 'utf8');
    assert.equal(
      publicHtml.includes(c.sealedAnswerKey.modelSolution.slice(0, 40)),
      false,
      `Public DOSSIER.html leaked modelSolution for ${c.caseNumber}`
    );
  }
});

test('DB integration: all 39 TSI cases and companion labs seed cleanly, stay leak-free publicly, and provision isolated labs', async () => {
  const testDb = `/tmp/archon-tsi-test-${Date.now()}.db`;
  try {
    resetDbForTests(testDb);
    const db = getDb();
    seedDatabaseIfEmpty(db);

    const { investigations } = listInvestigationsPublic();
    const tsiList = investigations.filter((i) => i.series_name === 'THE SILENT INFRASTRUCTURE');
    assert.equal(tsiList.length, 39);

    for (const inv of tsiList) {
      assert.equal((inv as Record<string, unknown>).expected_root_cause, undefined);
      assert.equal((inv as Record<string, unknown>).rubric_keywords_json, undefined);
      assert.ok(inv.linked_challenge_id);
      assert.ok(inv.case_dir);
    }

    // Provision and cleanup a representative RH124 & RH134 TSI lab cleanly
    const s1 = await provisionLabSession('lab-tsi-019');
    assert.equal(s1.state, 'Ready');
    await terminateLabSession(s1.id);

    const s2 = await provisionLabSession('lab-tsi-026');
    assert.equal(s2.state, 'Ready');
    await terminateLabSession(s2.id);
  } finally {
    fs.rmSync(testDb, { force: true });
    fs.rmSync(`${testDb}-wal`, { force: true });
    fs.rmSync(`${testDb}-shm`, { force: true });
  }
});
