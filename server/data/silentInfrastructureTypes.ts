import type { LabType } from '../../shared/types';

export interface SilentInfraCaseSpec {
  caseNumber: string; // CASE-001 .. CASE-039
  id: string; // tsi-case-001 .. tsi-case-039
  rhCourse: 'RH124' | 'RH134';
  rhUnitNumber: number;
  rhUnitTitle: string;
  title: string;
  organizationId: 'org-aegis' | 'org-meridian' | 'org-vanguard' | 'org-solaris' | 'org-transit';
  department: string;
  classification: 'RESTRICTED // INTERNAL OPS' | 'CONFIDENTIAL // INCIDENT' | 'SECRET // BREACH RESPONSE';
  incidentDate: string;
  severity: 'SEV-3' | 'SEV-2' | 'SEV-1' | 'CRITICAL';
  difficulty: 'Easy' | 'Medium' | 'Hard';
  storyArc: string;
  previousCaseRefs: string[];
  domainId: string;
  skills: string[];
  subtopics: string[];
  labType: LabType;
  briefing: string;
  organizationContext: string;
  personsOfInterest: Array<{
    name: string;
    role: string;
    background: string;
    involvement: string;
  }>;
  timeline: Array<{ time: string; event: string; source: string }>;
  evidenceRegister: Array<{
    id: string;
    filename: string;
    description: string;
    source: string;
    collectedAt: string;
    format: string;
    category: 'public_investigator' | 'lab_generated';
    sha256Seed: string;
  }>;
  forensicsFiles: Record<string, string>;
  contradictions: string[];
  objectives: string[];
  tasks: string[];
  labSpec: {
    challengeId: string;
    skillId: string;
    runtimeProfile: 'sandbox_linux' | 'vm_linux';
    osBasis: string;
    compatibilityNote: string;
    requiredResources: string;
    requiredCommands: string[];
    initialFiles: Record<string, string>;
    checks: Array<{
      id: string;
      kind: 'file_contains' | 'file_not_contains' | 'file_exists' | 'exec_command';
      path?: string;
      pattern?: string;
      command?: string;
      expectExit?: number;
      criterion: 'correctness' | 'technicalQuality' | 'security' | 'efficiency' | 'troubleshooting';
      label: string;
    }>;
  };
  sealedAnswerKey: {
    actualUnderlyingIncident: string;
    chronologicalReconstruction: string[];
    correctRootCause: string;
    detailedTechnicalExplanation: string;
    requiredCommands: string[];
    expectedOutputInterpretation: string;
    modelSolution: string;
    alternativeValidSolutions: string[];
    commonIncorrectApproaches: string[];
    securityConsiderations: string[];
    rubricKeywords: string[];
    hintsByLevel: [string, string, string, string, string];
    sourceReference: string;
  };
}

export const TSI_ORGANIZATIONS = [
  {
    id: 'org-solaris',
    name: 'Solaris Grid Power',
    industry: 'Critical Energy Telemetry & SCADA Control',
    overview: 'Regional electrical substation telemetry operator running RHEL 10 edge collectors synchronized with Vanguard Core Systems.',
    keySystems: ['SCADA RHEL 10 Edge Gateways', 'Time-Series Historian', 'Substation VPN Concentrator'],
    characters: [
      { name: 'Viktor Koval', role: 'Grid Systems Architect' },
      { name: 'Rania Haddad', role: 'Lead Linux OT Engineer' },
    ],
  },
  {
    id: 'org-transit',
    name: 'Civic Transit Network',
    industry: 'Metropolitan Rail Signaling & Ticketing Infrastructure',
    overview: 'Operates fare-clearing validators, station signing proxies, and RHEL Image Mode edge controllers across 42 rail depots.',
    keySystems: ['Depot Bootc Image Nodes', 'NFSv4 Tariff Store', 'AF Wall & SSH Bastions'],
    characters: [
      { name: 'David Okafor', role: 'Depot Operations Lead' },
      { name: 'Lina Takahashi', role: 'Platform Compliance Officer' },
    ],
  },
] as const;
