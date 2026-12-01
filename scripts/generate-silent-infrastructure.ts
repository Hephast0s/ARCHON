import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { promisify } from 'node:util';
import { RH124_CASES } from '../server/data/rh124Cases';
import { RH134_CASES } from '../server/data/rh134Cases';
import type { SilentInfraCaseSpec } from '../server/data/silentInfrastructureTypes';

const execFileAsync = promisify(execFile);

const CHROME_BIN =
  process.env.ARCHON_PDF_CHROME_BIN ||
  '/ms-playwright/chrome-headless-shell-linux64/chrome-headless-shell';

const ROOT_DIR = path.resolve('investigations/the-silent-infrastructure');

const ORG_PROFILES: Record<string, { name: string; industry: string; sectorNote: string }> = {
  'org-vanguard': {
    name: 'Vanguard Core Systems',
    industry: 'Cloud & Platform Infrastructure',
    sectorNote: 'Multi-region control plane & enterprise RHEL telemetry backbone.',
  },
  'org-meridian': {
    name: 'Meridian Clearing Bank',
    industry: 'Financial Clearing & Payments',
    sectorNote: 'Interbank settlement ledger operating under strict PCI-DSS & audit continuity.',
  },
  'org-aegis': {
    name: 'Aegis Health Grid',
    industry: 'Healthcare Systems & Clinical Data',
    sectorNote: 'Hospital HL7 clinical telemetry synchronization running RHEL 9/10 edge nodes.',
  },
  'org-solaris': {
    name: 'Solaris Grid Power',
    industry: 'Critical Energy Telemetry & SCADA Control',
    sectorNote: 'Substation telemetry collectors & OT historian relays on RHEL 10.',
  },
  'org-transit': {
    name: 'Civic Transit Network',
    industry: 'Metropolitan Rail Signaling & Ticketing',
    sectorNote: 'Rail depot image-mode controllers, tariff stores, and hardened bastions.',
  },
};

function esc(val: unknown): string {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function basePrintCss(): string {
  return `
    @page { size: A4; margin: 16mm 14mm 18mm 14mm; }
    * { box-sizing: border-box; }
    body {
      font-family: "Inter", "Segoe UI", system-ui, -apple-system, sans-serif;
      color: #0f172a;
      background: #ffffff;
      margin: 0;
      padding: 24px 32px;
      line-height: 1.55;
      font-size: 13px;
    }
    .doc-shell { max-width: 900px; margin: 0 auto; }
    .classified-banner {
      background: #0f172a;
      color: #f8fafc;
      padding: 10px 16px;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11px;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      display: flex;
      justify-content: space-between;
      border-bottom: 3px solid #0284c7;
    }
    .cover-box {
      border: 1.5px solid #1e293b;
      background: #f8fafc;
      padding: 22px 24px;
      margin: 18px 0 24px 0;
      page-break-after: auto;
    }
    .cover-kicker {
      font-family: ui-monospace, monospace;
      font-size: 11px;
      color: #0369a1;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      font-weight: 700;
    }
    h1 {
      font-size: 22px;
      line-height: 1.25;
      margin: 8px 0 14px 0;
      color: #020617;
      border-bottom: 1px solid #cbd5e1;
      padding-bottom: 10px;
    }
    h2 {
      font-size: 15px;
      color: #0f172a;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      border-left: 4px solid #0284c7;
      padding-left: 10px;
      margin: 22px 0 10px 0;
      page-break-after: avoid;
    }
    h3 { font-size: 13.5px; color: #1e293b; margin: 14px 0 6px 0; page-break-after: avoid; }
    .meta-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px 18px;
      font-size: 12px;
    }
    .meta-row strong { color: #334155; display: inline-block; min-width: 145px; }
    .notice-box {
      border: 1px solid #bae6fd;
      background: #f0f9ff;
      padding: 10px 14px;
      margin: 12px 0;
      font-size: 12px;
      color: #0c4a6e;
    }
    .warn-box {
      border: 1px solid #fed7aa;
      background: #fff7ed;
      padding: 10px 14px;
      margin: 12px 0;
      font-size: 12px;
      color: #9a3412;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 10px 0 16px 0;
      font-size: 12px;
    }
    th, td {
      border: 1px solid #cbd5e1;
      padding: 7px 9px;
      text-align: left;
      vertical-align: top;
    }
    th {
      background: #e2e8f0;
      color: #0f172a;
      font-weight: 700;
      font-size: 11px;
      text-transform: uppercase;
    }
    pre {
      background: #0f172a;
      color: #e2e8f0;
      padding: 12px 14px;
      border-radius: 4px;
      font-family: "JetBrains Mono", ui-monospace, monospace;
      font-size: 11px;
      line-height: 1.45;
      white-space: pre-wrap;
      word-break: break-word;
      margin: 8px 0 14px 0;
      page-break-inside: avoid;
    }
    .card {
      border: 1px solid #cbd5e1;
      padding: 12px 14px;
      margin: 10px 0;
      background: #ffffff;
      page-break-inside: avoid;
    }
    .write-box {
      border: 1px dashed #64748b;
      min-height: 68px;
      padding: 8px 10px;
      margin: 6px 0 14px 0;
      color: #64748b;
      font-size: 11px;
    }
    ul, ol { margin: 6px 0 12px 20px; padding: 0; }
    li { margin: 4px 0; }
    .footer-seal {
      margin-top: 28px;
      padding-top: 10px;
      border-top: 1px solid #cbd5e1;
      font-size: 11px;
      color: #475569;
      display: flex;
      justify-content: space-between;
    }
    @media print {
      body { padding: 0; }
      .page-break { page-break-before: always; }
    }
  `;
}

function renderDossierHtml(c: SilentInfraCaseSpec): string {
  const org = ORG_PROFILES[c.organizationId] || {
    name: c.organizationId,
    industry: 'Critical Linux Infrastructure',
    sectorNote: c.organizationContext,
  };

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${esc(c.title)} — THE SILENT INFRASTRUCTURE</title>
  <style>${basePrintCss()}</style>
</head>
<body>
  <div class="doc-shell">
    <div class="classified-banner">
      <span>THE SILENT INFRASTRUCTURE // ${esc(c.rhCourse)} UNIT ${c.rhUnitNumber}</span>
      <span>${esc(c.classification)}</span>
    </div>

    <!-- SECTION 1: CLASSIFIED COVER -->
    <div class="cover-box">
      <div class="cover-kicker">INVESTIGATION DOSSIER · ARCHON FORENSIC OPERATIONS DIVISION</div>
      <h1>${esc(c.title)}</h1>
      <div class="meta-grid">
        <div class="meta-row"><strong>Series Name:</strong> THE SILENT INFRASTRUCTURE</div>
        <div class="meta-row"><strong>Case Number:</strong> ${esc(c.caseNumber)} (${esc(c.id)})</div>
        <div class="meta-row"><strong>Official Basis:</strong> ${esc(c.rhCourse)} Unit ${c.rhUnitNumber}: ${esc(c.rhUnitTitle)}</div>
        <div class="meta-row"><strong>Difficulty / Severity:</strong> ${esc(c.difficulty)} · ${esc(c.severity)}</div>
        <div class="meta-row"><strong>Institution:</strong> ${esc(org.name)}</div>
        <div class="meta-row"><strong>Department:</strong> ${esc(c.department)}</div>
        <div class="meta-row"><strong>Case Status:</strong> ACTIVE INVESTIGATION (OPEN)</div>
        <div class="meta-row"><strong>Assigned Investigator:</strong> Owner Operator (Lead Responder)</div>
        <div class="meta-row"><strong>Incident Date:</strong> ${esc(c.incidentDate)}</div>
        <div class="meta-row"><strong>Document Version:</strong> v1.0.0 · Verified RHEL 10 Basis</div>
      </div>
      <div class="notice-box" style="margin-bottom:0;margin-top:12px;">
        <strong>Story Arc & Continuity:</strong> ${esc(c.storyArc)}
        ${c.previousCaseRefs.length > 0 ? `<br/><strong>Cross-Case References:</strong> ${esc(c.previousCaseRefs.join(', '))}` : ''}
      </div>
    </div>

    <!-- SECTION 2: INCIDENT BRIEFING -->
    <h2>2. Incident Briefing</h2>
    <p>${esc(c.briefing)}</p>
    <p><strong>Primary Investigation Domain:</strong> ${esc(c.domainId)} · <strong>Core Skills:</strong> ${esc(c.skills.join(', '))}</p>

    <!-- SECTION 3: ORGANIZATION PROFILE -->
    <h2>3. Organization Profile</h2>
    <div class="card">
      <p><strong>Institution:</strong> ${esc(org.name)} (${esc(org.industry)})</p>
      <p><strong>Sector Mandate:</strong> ${esc(org.sectorNote)}</p>
      <p><strong>Operational Environment Context:</strong> ${esc(c.organizationContext)}</p>
    </div>

    <!-- SECTION 4: PERSONS OF INTEREST -->
    <h2>4. Persons of Interest</h2>
    <table>
      <thead>
        <tr>
          <th style="width:20%">Name</th>
          <th style="width:22%">Role / Responsibility</th>
          <th style="width:28%">Technical Background</th>
          <th style="width:30%">Case Involvement</th>
        </tr>
      </thead>
      <tbody>
        ${c.personsOfInterest
          .map(
            (p) => `<tr>
            <td><strong>${esc(p.name)}</strong></td>
            <td>${esc(p.role)}</td>
            <td>${esc(p.background)}</td>
            <td>${esc(p.involvement)}</td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>

    <!-- SECTION 5: INCIDENT TIMELINE -->
    <h2>5. Incident Timeline</h2>
    <table>
      <thead>
        <tr>
          <th style="width:22%">Timestamp</th>
          <th style="width:52%">Observed Event</th>
          <th style="width:26%">Telemetry / Witness Source</th>
        </tr>
      </thead>
      <tbody>
        ${c.timeline
          .map(
            (t) => `<tr>
            <td><code>${esc(t.time)}</code></td>
            <td>${esc(t.event)}</td>
            <td>${esc(t.source)}</td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>

    <!-- SECTION 6: INITIAL EVIDENCE REGISTER -->
    <h2>6. Initial Evidence Register</h2>
    <table>
      <thead>
        <tr>
          <th style="width:12%">Evidence ID</th>
          <th style="width:24%">Artifact File</th>
          <th style="width:34%">Description & Context</th>
          <th style="width:16%">Source / Time</th>
          <th style="width:14%">Integrity Digest</th>
        </tr>
      </thead>
      <tbody>
        ${c.evidenceRegister
          .map((ev) => {
            const raw = c.forensicsFiles[ev.filename] || ev.sha256Seed;
            const digest = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 16);
            return `<tr>
              <td><strong>${esc(ev.id)}</strong></td>
              <td><code>${esc(ev.filename)}</code><br/><small>${esc(ev.format)} · ${esc(ev.category)}</small></td>
              <td>${esc(ev.description)}</td>
              <td>${esc(ev.source)}<br/><small>${esc(ev.collectedAt)}</small></td>
              <td><code>${digest}</code></td>
            </tr>`;
          })
          .join('')}
      </tbody>
    </table>

    <!-- SECTION 7: DIGITAL FORENSICS MATERIAL & CONTRADICTIONS -->
    <h2>7. Digital Forensics Material</h2>
    ${Object.entries(c.forensicsFiles)
      .map(
        ([fname, content]) => `
        <h3>Artifact: <code>evidence/${esc(fname)}</code></h3>
        <pre>${esc(content)}</pre>`
      )
      .join('')}

    ${
      c.contradictions.length > 0
        ? `<div class="warn-box">
            <strong>Detected Testimonial / Telemetry Contradictions to Resolve:</strong>
            <ul>${c.contradictions.map((ct) => `<li>${esc(ct)}</li>`).join('')}</ul>
          </div>`
        : ''
    }

    <!-- SECTION 8: INVESTIGATION OBJECTIVES -->
    <h2>8. Investigation Objectives</h2>
    <ul>
      ${c.objectives.map((o) => `<li>${esc(o)}</li>`).join('')}
    </ul>

    <!-- SECTION 9: INVESTIGATION TASKS -->
    <h2>9. Investigation Tasks</h2>
    <ol>
      ${c.tasks.map((t) => `<li>${esc(t)}</li>`).join('')}
    </ol>

    <!-- SECTION 10: LABORATORY ACCESS -->
    <h2>10. Laboratory Access & Runtime Specification</h2>
    <div class="card">
      <div class="meta-grid">
        <div class="meta-row"><strong>Challenge ID:</strong> <code>${esc(c.labSpec.challengeId)}</code></div>
        <div class="meta-row"><strong>Lab Model:</strong> ${esc(c.labType)}</div>
        <div class="meta-row"><strong>Runtime Profile:</strong> <code>${esc(c.labSpec.runtimeProfile)}</code></div>
        <div class="meta-row"><strong>Resources:</strong> ${esc(c.labSpec.requiredResources)}</div>
      </div>
      <p style="margin:8px 0 4px 0;"><strong>OS Basis:</strong> ${esc(c.labSpec.osBasis)}</p>
      <p style="margin:4px 0;"><strong>Compatibility Note:</strong> ${esc(c.labSpec.compatibilityNote)}</p>
      <p style="margin:4px 0;"><strong>Expected Linux Utilities:</strong> <code>${esc(c.labSpec.requiredCommands.join(', '))}</code></p>
      <p style="margin:4px 0 0 0;"><strong>Subtopics Covered:</strong> ${esc(c.subtopics.join(' · '))}</p>
    </div>

    <!-- SECTION 11: INVESTIGATOR NOTES WORKSHEET -->
    <h2 class="page-break">11. Investigator Notes & Working Log</h2>
    <p>Record hypotheses, contradicting telemetry, command outputs, decisions, and open questions inside ARCHON Investigation Center or below:</p>
    <h3>Working Hypotheses</h3>
    <div class="write-box">Hypothesis H1 / Status / Supporting Artifact ID:</div>
    <h3>Collected Evidence & Command Traces</h3>
    <div class="write-box">Observed command outputs and file metadata verification notes:</div>
    <h3>Contradictions & Follow-Up Questions</h3>
    <div class="write-box">Discrepancies between witness statements and kernel/systemd/audit logs:</div>

    <!-- SECTION 12: FINAL REPORT TEMPLATE -->
    <h2>12. Final Report Template</h2>
    <p>Submit the completed 9-section incident report through ARCHON to pass evidence-based verification (minimum 65% weighted evidence score plus passing lab verification checks).</p>
    <table>
      <thead>
        <tr><th style="width:28%">Report Section</th><th>Investigator Findings & Evidence Citations</th></tr>
      </thead>
      <tbody>
        <tr><td><strong>1. Executive Summary</strong></td><td>Scope, impacted institution systems, and blast radius.</td></tr>
        <tr><td><strong>2. Incident Timeline</strong></td><td>Correlated UTC event chain from evidence artifacts.</td></tr>
        <tr><td><strong>3. Evidence Analysis</strong></td><td>Technical proof linking configuration/logs to failure.</td></tr>
        <tr><td><strong>4. Identified Root Cause</strong></td><td>Exact technical defect or malicious/erroneous action.</td></tr>
        <tr><td><strong>5. Contributing Factors</strong></td><td>Process gaps, missing guardrails, or weak defaults.</td></tr>
        <tr><td><strong>6. Technical Resolution</strong></td><td>Exact commands/config changes executed in lab.</td></tr>
        <tr><td><strong>7. Validation</strong></td><td>Verification commands proving service & security health.</td></tr>
        <tr><td><strong>8. Security Implications</strong></td><td>Privilege boundary, exposure window, or credential impact.</td></tr>
        <tr><td><strong>9. Preventive Recommendations</strong></td><td>Permanent architecture, CI, SELinux, or systemd controls.</td></tr>
      </tbody>
    </table>

    <!-- SECTION 13: CASE CLOSURE -->
    <h2>13. Case Closure Status</h2>
    <div class="card">
      <p><strong>Case Determination Status:</strong> OPEN — Pending Verified Lab Resolution &amp; Evidence-Backed Final Report.</p>
      <p style="margin-bottom:0;color:#475569;"><em>Note: Sealed answer keys remain isolated in encrypted/server-side storage (<code>answer-key.sealed</code>) and are never released inside investigator dossiers.</em></p>
    </div>

    <div class="footer-seal">
      <span>ARCHON // THE SILENT INFRASTRUCTURE</span>
      <span>${esc(c.caseNumber)} · ${esc(c.rhCourse)} Unit ${c.rhUnitNumber} · Public Investigator Copy</span>
    </div>
  </div>
</body>
</html>`;
}

function renderReportTemplateHtml(c: SilentInfraCaseSpec): string {
  const sections = [
    ['1. Executive Summary', 'Concise summary of operational impact, timeline duration, and affected service tier.'],
    ['2. Reconstructed Incident Timeline', 'Chronological UTC log tying together human actions, system failures, and alerts.'],
    ['3. Digital Evidence Analysis', 'Cite specific log lines, permissions, unit states, or configuration diffs.'],
    ['4. Verified Root Cause', 'Exact causal mechanism proved by forensic artifacts and lab diagnostics.'],
    ['5. Contributing Factors', 'Organizational or operational gaps enabling the root cause.'],
    ['6. Technical Resolution Executed', 'Commands and file edits performed inside the isolated laboratory environment.'],
    ['7. Post-Fix Verification & Checks', 'Deterministic command outputs confirming recovery and stability.'],
    ['8. Security Implications', 'Confidentiality, integrity, SELinux, SSH, or privilege boundary impact.'],
    ['9. Preventive Recommendations', 'Long-term hardening, monitoring, automation, and policy controls.'],
  ];

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Final Report Template — ${esc(c.caseNumber)}</title>
  <style>${basePrintCss()}</style>
</head>
<body>
  <div class="doc-shell">
    <div class="classified-banner">
      <span>FINAL INVESTIGATION REPORT TEMPLATE</span>
      <span>${esc(c.caseNumber)} // ${esc(c.rhCourse)} UNIT ${c.rhUnitNumber}</span>
    </div>
    <h1>${esc(c.title)} — Investigator Final Submission</h1>
    <div class="meta-grid" style="margin-bottom:16px;">
      <div class="meta-row"><strong>Case ID:</strong> ${esc(c.id)}</div>
      <div class="meta-row"><strong>Organization:</strong> ${esc(ORG_PROFILES[c.organizationId]?.name || c.organizationId)}</div>
      <div class="meta-row"><strong>Course Basis:</strong> ${esc(c.rhCourse)} Unit ${c.rhUnitNumber} (${esc(c.rhUnitTitle)})</div>
      <div class="meta-row"><strong>Severity:</strong> ${esc(c.severity)}</div>
    </div>
    ${sections
      .map(
        ([heading, guidance]) => `
        <h3>${esc(heading)}</h3>
        <div class="write-box">${esc(guidance)}</div>`
      )
      .join('')}
    <div class="footer-seal">
      <span>ARCHON Investigation Engine</span>
      <span>Submit electronically via Investigation Center (${esc(c.id)})</span>
    </div>
  </div>
</body>
</html>`;
}

function renderMasterIndexHtml(allCases: SilentInfraCaseSpec[]): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>MASTER CASE INDEX — THE SILENT INFRASTRUCTURE (39 Cases)</title>
  <style>${basePrintCss()}</style>
</head>
<body>
  <div class="doc-shell">
    <div class="classified-banner">
      <span>THE SILENT INFRASTRUCTURE // MASTER CASE INDEX</span>
      <span>39 VERIFIED CASES (20 RH124 + 19 RH134)</span>
    </div>
    <h1>THE SILENT INFRASTRUCTURE — Master Case Index</h1>
    <p>Complete operational catalog mapping every official Red Hat Enterprise Linux 10 curriculum unit across RH124 (Cases 001–020) and RH134 (Cases 021–039) into interconnected real Linux investigations inside ARCHON.</p>
    <div class="notice-box">
      <strong>Curriculum Basis & Compatibility:</strong> Structured around official Red Hat RH124 &amp; RH134 (RHEL 10.0) unit outlines. Laboratory sandboxes transparently label AlmaLinux 10 / Linux namespace compatibility without misrepresenting compatibility distributions as official RHEL subscriptions.
    </div>
    <table>
      <thead>
        <tr>
          <th style="width:9%">Case #</th>
          <th style="width:24%">Case Title</th>
          <th style="width:10%">Course / Unit</th>
          <th style="width:17%">Official RH Unit</th>
          <th style="width:12%">Domain / Lab</th>
          <th style="width:16%">Story Arc</th>
          <th style="width:12%">Dossier Links</th>
        </tr>
      </thead>
      <tbody>
        ${allCases
          .map(
            (c) => `<tr>
            <td><strong>${esc(c.caseNumber)}</strong><br/><small>${esc(c.severity)} · ${esc(c.difficulty)}</small></td>
            <td>${esc(c.title)}</td>
            <td>${esc(c.rhCourse)}<br/>Unit ${c.rhUnitNumber}</td>
            <td>${esc(c.rhUnitTitle)}</td>
            <td>${esc(c.domainId)}<br/><small>${esc(c.labType)}</small></td>
            <td>${esc(c.storyArc)}</td>
            <td>
              <a href="${esc(c.rhCourse)}/${esc(c.caseNumber)}/DOSSIER.html">HTML</a> ·
              <a href="${esc(c.rhCourse)}/${esc(c.caseNumber)}/DOSSIER.pdf">PDF</a>
            </td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>
    <div class="footer-seal">
      <span>ARCHON Technical Assessment Platform</span>
      <span>Generated Master Index · All 39 Cases Registered</span>
    </div>
  </div>
</body>
</html>`;
}

function renderSeriesBibleHtml(allCases: SilentInfraCaseSpec[]): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>SERIES BIBLE — THE SILENT INFRASTRUCTURE</title>
  <style>${basePrintCss()}</style>
</head>
<body>
  <div class="doc-shell">
    <div class="classified-banner">
      <span>SERIES BIBLE &amp; NARRATIVE ARCHITECTURE</span>
      <span>THE SILENT INFRASTRUCTURE // ARCHON</span>
    </div>
    <h1>THE SILENT INFRASTRUCTURE — Series Bible</h1>

    <h2>1. Main Premise & Central Mystery</h2>
    <p>Across five interconnected institutions—<strong>Vanguard Core Systems</strong>, <strong>Solaris Grid Power</strong>, <strong>Civic Transit Network</strong>, <strong>Aegis Health Grid</strong>, and <strong>Meridian Clearing Bank</strong>—seemingly unrelated Linux administration incidents begin forming an unsettling pattern: subtle persistence hooks, drifted boot targets, hijacked systemd timers, SELinux mislabelings, unverified OCI containers, and tampered Kickstart/bootc artifacts.</p>
    <p>Over 39 progressive investigations spanning every RH124 and RH134 discipline, the operator reconstructs how an unmonitored automation contractor chain ("ZeroTrace Provisioning") left dormant infrastructure defects across regional data centers and SCADA gateways.</p>

    <h2>2. Recurring Organizations & Universe</h2>
    <table>
      <thead><tr><th>Organization ID</th><th>Institution</th><th>Industry</th><th>Operational Role in Series</th></tr></thead>
      <tbody>
        ${Object.entries(ORG_PROFILES)
          .map(
            ([id, org]) => `<tr>
            <td><code>${esc(id)}</code></td>
            <td><strong>${esc(org.name)}</strong></td>
            <td>${esc(org.industry)}</td>
            <td>${esc(org.sectorNote)}</td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>

    <h2>3. Recurring Personnel Across Case Files</h2>
    <ul>
      <li><strong>Viktor Koval</strong> (Grid Systems Architect, Solaris Grid Power) — Oversees SCADA edge transitions; his workstation signatures appear in early boot and subscription anomalies (Cases 001–009).</li>
      <li><strong>Rania Haddad</strong> (Lead Linux OT Engineer, Solaris Grid Power) — First responder escalating systemd, process, RPM, and SELinux drift across substation hosts.</li>
      <li><strong>David Okafor</strong> (Depot Operations Lead, Civic Transit Network) — Manages rail depot RHEL terminals, storage arrays, and bootc immutable deployments.</li>
      <li><strong>Lina Takahashi</strong> (Platform Compliance Officer, Civic Transit Network) — Audits SSH bastions, firewall rules, and Podman container provenance.</li>
      <li><strong>Hannah Lindqvist &amp; Dr. Omar Farouk</strong> (Aegis Health Grid) — Clinical telemetry node reliability &amp; encrypted archive integrity.</li>
      <li><strong>Elena Rostova &amp; Tariq Mansour</strong> (Vanguard Core Systems) &amp; <strong>Marcus Chen &amp; Samira Haddad</strong> (Meridian Clearing Bank) — Connect the enterprise cloud control plane and settlement databases to the Linux edge investigations.</li>
    </ul>

    <h2>4. Narrative & Technical Consistency Rules</h2>
    <ul>
      <li>Every narrative clue must trace back to a real Linux system artifact (unit files, auditd AVC logs, <code>/etc/fstab</code>, <code>ss</code> sockets, RPM databases, LVM metadata, boot targets, Podman Containerfiles, or bootc definitions).</li>
      <li>No implausible Hollywood puzzles: all attacks and misconfigurations mimic genuine enterprise outages and forensic supply-chain patterns.</li>
      <li>All RH124 cases (001–020) establish foundational operational hygiene and network/service visibility; RH134 cases (021–039) escalate into regex forensics, scheduling persistence, SELinux confinement, LVM/boot recovery, rootless containers, and image-mode immutable fleets culminating in CASE-039.</li>
      <li>Sealed answer keys remain isolated in per-case <code>answer-key.sealed</code> files and are strictly excluded from investigator downloads and public APIs.</li>
    </ul>

    <h2>5. Series Arc Milestones & Chronology</h2>
    <table>
      <thead><tr><th>Phase</th><th>Cases</th><th>Arc Focus</th><th>Climax / Revelation</th></tr></thead>
      <tbody>
        <tr><td>Act I: Surface Signals</td><td>CASE-001 .. CASE-010</td><td>Local shells, docs, Lightspeed checks, FS hierarchy, user/group drift</td><td>Unregistered edge collectors and concealed service accounts uncovered at Solaris Grid.</td></tr>
        <tr><td>Act II: Runtime &amp; Network</td><td>CASE-011 .. CASE-020</td><td>RPM/Flatpak provenance, removable media, processes, systemd, NetworkManager, hardened SSH</td><td>Backdoored RPM metadata &amp; unauthorized SSH forwarding bridge exposed in RH124 Capstone (CASE-020).</td></tr>
        <tr><td>Act III: Automation &amp; Confinement</td><td>CASE-021 .. CASE-030</td><td>Regex, cron/systemd timers, journald/rsyslog, SELinux, archives, tuning, LVM storage</td><td>Staged persistent timers writing covert exfil bundles inside compressed backups defeated via SELinux confinement.</td></tr>
        <tr><td>Act IV: Core Boot &amp; Immutable Fleet</td><td>CASE-031 .. CASE-039</td><td>Boot/GRUB recovery, superuser rescue, firewalld zones, NFSv4, Kickstart, Podman, Image Mode RHEL</td><td>Full fleet recovery across Solaris, Transit, Aegis, Meridian &amp; Vanguard culminating in RH134 Comprehensive Review (CASE-039).</td></tr>
      </tbody>
    </table>

    <h2>6. Complete Unit-to-Case Reveal Map</h2>
    <p>Total mapped cases: <strong>${allCases.length}</strong> (20 RH124 + 19 RH134). All official course units preserved 1:1 without merging or omission.</p>
  </div>
</body>
</html>`;
}

function renderCsvMatrix(allCases: SilentInfraCaseSpec[]): string {
  const header = [
    'case_number',
    'case_id',
    'rh_course',
    'rh_unit_number',
    'rh_unit_title',
    'domain_id',
    'skills',
    'subtopics',
    'difficulty',
    'severity',
    'lab_type',
    'runtime_profile',
    'organization_id',
    'os_basis',
    'status',
  ].join(',');

  const rows = allCases.map((c) =>
    [
      c.caseNumber,
      c.id,
      c.rhCourse,
      c.rhUnitNumber,
      `"${c.rhUnitTitle.replace(/"/g, '""')}"`,
      c.domainId,
      `"${c.skills.join(';')}"`,
      `"${c.subtopics.join(';')}"`,
      c.difficulty,
      c.severity,
      c.labType,
      c.labSpec.runtimeProfile,
      c.organizationId,
      `"${c.labSpec.osBasis}"`,
      'verified',
    ].join(',')
  );

  return `${header}\n${rows.join('\n')}\n`;
}

async function htmlToPdf(htmlPath: string, pdfPath: string): Promise<void> {
  if (!fs.existsSync(CHROME_BIN)) {
    throw new Error(`Headless Chromium not found at ${CHROME_BIN}`);
  }
  await execFileAsync(
    CHROME_BIN,
    [
      '--headless',
      '--no-sandbox',
      '--disable-gpu',
      '--no-pdf-header-footer',
      `--print-to-pdf=${pdfPath}`,
      `file://${htmlPath}`,
    ],
    { timeout: 30_000 }
  );
}

async function main() {
  const skipPdf = process.argv.includes('--skip-pdf');
  const allCases: SilentInfraCaseSpec[] = [...RH124_CASES, ...RH134_CASES];

  if (allCases.length !== 39) {
    throw new Error(`Expected 39 cases (20 RH124 + 19 RH134), got ${allCases.length}`);
  }

  fs.mkdirSync(ROOT_DIR, { recursive: true });

  const pdfQueue: Array<{ html: string; pdf: string }> = [];

  for (const c of allCases) {
    const caseDir = path.join(ROOT_DIR, c.rhCourse, c.caseNumber);
    const evidenceDir = path.join(caseDir, 'evidence');
    const labDir = path.join(caseDir, 'lab');
    const attachmentsDir = path.join(caseDir, 'attachments');

    fs.mkdirSync(evidenceDir, { recursive: true });
    fs.mkdirSync(labDir, { recursive: true });
    fs.mkdirSync(attachmentsDir, { recursive: true });

    // 1. Public Dossier HTML + Report Template HTML
    const dossierHtmlPath = path.join(caseDir, 'DOSSIER.html');
    const dossierPdfPath = path.join(caseDir, 'DOSSIER.pdf');
    fs.writeFileSync(dossierHtmlPath, renderDossierHtml(c), 'utf8');

    const reportHtmlPath = path.join(caseDir, 'report-template.html');
    const reportPdfPath = path.join(caseDir, 'report-template.pdf');
    fs.writeFileSync(reportHtmlPath, renderReportTemplateHtml(c), 'utf8');

    pdfQueue.push({ html: dossierHtmlPath, pdf: dossierPdfPath });
    pdfQueue.push({ html: reportHtmlPath, pdf: reportPdfPath });

    // 2. Public case.json (STRICTLY WITHOUT sealedAnswerKey!)
    const publicCaseJson = {
      caseNumber: c.caseNumber,
      id: c.id,
      rhCourse: c.rhCourse,
      rhUnitNumber: c.rhUnitNumber,
      rhUnitTitle: c.rhUnitTitle,
      title: c.title,
      organizationId: c.organizationId,
      department: c.department,
      classification: c.classification,
      incidentDate: c.incidentDate,
      severity: c.severity,
      difficulty: c.difficulty,
      storyArc: c.storyArc,
      previousCaseRefs: c.previousCaseRefs,
      domainId: c.domainId,
      skills: c.skills,
      subtopics: c.subtopics,
      labType: c.labType,
      briefing: c.briefing,
      organizationContext: c.organizationContext,
      personsOfInterest: c.personsOfInterest,
      timeline: c.timeline,
      evidenceRegister: c.evidenceRegister,
      contradictions: c.contradictions,
      objectives: c.objectives,
      tasks: c.tasks,
      labSpec: {
        challengeId: c.labSpec.challengeId,
        runtimeProfile: c.labSpec.runtimeProfile,
        osBasis: c.labSpec.osBasis,
        compatibilityNote: c.labSpec.compatibilityNote,
        requiredResources: c.labSpec.requiredResources,
        requiredCommands: c.labSpec.requiredCommands,
      },
    };
    fs.writeFileSync(path.join(caseDir, 'case.json'), JSON.stringify(publicCaseJson, null, 2), 'utf8');

    // 3. Evidence files on disk
    for (const [relName, content] of Object.entries(c.forensicsFiles)) {
      const target = path.join(evidenceDir, relName);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, content, 'utf8');
    }

    // 4. Lab manifest + initial files
    fs.writeFileSync(
      path.join(labDir, 'lab-manifest.json'),
      JSON.stringify(
        {
          challengeId: c.labSpec.challengeId,
          labType: c.labType,
          runtimeProfile: c.labSpec.runtimeProfile,
          osBasis: c.labSpec.osBasis,
          compatibilityNote: c.labSpec.compatibilityNote,
          requiredResources: c.labSpec.requiredResources,
          requiredCommands: c.labSpec.requiredCommands,
          resetProcedure: 'POST /api/labs/sessions/:id/reset restores initialFiles cleanly.',
          cleanupProcedure: 'DELETE /api/labs/sessions/:id unmounts overlay & removes session dir.',
          checksCount: c.labSpec.checks.length,
        },
        null,
        2
      ),
      'utf8'
    );
    for (const [relLabFile, content] of Object.entries(c.labSpec.initialFiles)) {
      const target = path.join(labDir, 'initial-files', relLabFile);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, content, 'utf8');
    }

    // 5. Chain of custody attachment
    const custodyLines = [
      `CHAIN OF CUSTODY RECORD — ${c.caseNumber} (${c.rhCourse} Unit ${c.rhUnitNumber})`,
      `Institution: ${ORG_PROFILES[c.organizationId]?.name || c.organizationId}`,
      `Incident Date: ${c.incidentDate}`,
      `Classification: ${c.classification}`,
      '',
      'Collected Public Investigator Artifacts (SHA-256):',
      ...c.evidenceRegister.map((ev) => {
        const raw = c.forensicsFiles[ev.filename] || ev.sha256Seed;
        const hash = crypto.createHash('sha256').update(raw).digest('hex');
        return `- ${ev.id} | evidence/${ev.filename} | ${ev.collectedAt} | sha256:${hash}`;
      }),
    ];
    fs.writeFileSync(path.join(attachmentsDir, 'CHAIN_OF_CUSTODY.txt'), custodyLines.join('\n') + '\n', 'utf8');

    // 6. Isolated Sealed Answer Key (NEVER exposed by public APIs or public HTML/PDF)
    const sealedPayload = {
      sealed: true,
      caseNumber: c.caseNumber,
      caseId: c.id,
      rhCourse: c.rhCourse,
      rhUnitNumber: c.rhUnitNumber,
      rhUnitTitle: c.rhUnitTitle,
      ...c.sealedAnswerKey,
      fivePartRubric: {
        correctness: 'Evidence matches verified root cause & lab checks pass',
        technicalQuality: 'Commands, syntax, and configuration follow RHEL 10 best practices',
        security: c.sealedAnswerKey.securityConsiderations.join('; '),
        efficiency: 'Targeted diagnostic steps without destructive guesswork',
        troubleshooting: 'Correctly resolves contradictions and verifies post-fix state',
      },
      verificationEvidence: c.labSpec.checks.map((ck) => ({
        id: ck.id,
        criterion: ck.criterion,
        label: ck.label,
      })),
    };
    fs.writeFileSync(path.join(caseDir, 'answer-key.sealed'), JSON.stringify(sealedPayload, null, 2), 'utf8');
  }

  // Master Case Index, Series Bible & Coverage Matrix
  const masterIndexHtml = path.join(ROOT_DIR, 'MASTER_CASE_INDEX.html');
  const masterIndexPdf = path.join(ROOT_DIR, 'MASTER_CASE_INDEX.pdf');
  fs.writeFileSync(masterIndexHtml, renderMasterIndexHtml(allCases), 'utf8');
  pdfQueue.push({ html: masterIndexHtml, pdf: masterIndexPdf });

  const bibleHtml = path.join(ROOT_DIR, 'SERIES_BIBLE.html');
  const biblePdf = path.join(ROOT_DIR, 'SERIES_BIBLE.pdf');
  fs.writeFileSync(bibleHtml, renderSeriesBibleHtml(allCases), 'utf8');
  pdfQueue.push({ html: bibleHtml, pdf: biblePdf });

  fs.writeFileSync(path.join(ROOT_DIR, 'CONTENT_COVERAGE_MATRIX.csv'), renderCsvMatrix(allCases), 'utf8');

  if (!skipPdf) {
    const concurrency = 6;
    for (let i = 0; i < pdfQueue.length; i += concurrency) {
      const batch = pdfQueue.slice(i, i + concurrency);
      await Promise.all(batch.map((item) => htmlToPdf(item.html, item.pdf)));
    }
  }

  console.log(
    `Generated THE SILENT INFRASTRUCTURE: ${allCases.length} cases (20 RH124 + 19 RH134), ${skipPdf ? 'HTML/JSON/sealed only (--skip-pdf)' : `${pdfQueue.length} print-ready PDFs`} under ${ROOT_DIR}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
