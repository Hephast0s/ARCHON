export type NavKey =
  | 'dashboard'
  | 'domains'
  | 'assessments'
  | 'interviews'
  | 'investigations'
  | 'daily-work'
  | 'certifications'
  | 'challenges'
  | 'labs'
  | 'ai-mentor'
  | 'analytics'
  | 'revisions'
  | 'achievements'
  | 'content'
  | 'settings';

export const NAV_LABELS: Record<'en' | 'ar', Record<NavKey, string>> = {
  en: {
    dashboard: 'Dashboard',
    domains: 'Domains',
    assessments: 'Assessments',
    interviews: 'Interviews',
    investigations: 'Investigation Center',
    'daily-work': 'Daily Work',
    certifications: 'Certifications',
    challenges: 'Challenge Library',
    labs: 'Labs',
    'ai-mentor': 'AI Mentor',
    analytics: 'Progress',
    revisions: 'Revision',
    achievements: 'Achievements',
    content: 'Content Library',
    settings: 'Settings',
  },
  ar: {
    dashboard: 'لوحة القيادة',
    domains: 'المجالات التقنية',
    assessments: 'التقييمات',
    interviews: 'محاكي المقابلات',
    investigations: 'مركز التحقيقات',
    'daily-work': 'العمل اليومي',
    certifications: 'الشهادات',
    challenges: 'مكتبة التحديات',
    labs: 'المختبرات',
    'ai-mentor': 'الموجه الذكي',
    analytics: 'التقدم والتحليلات',
    revisions: 'المراجعة الذكية',
    achievements: 'الإنجازات',
    content: 'مكتبة المحتوى',
    settings: 'الإعدادات',
  },
};

export const UI_COPY: Record<
  'en' | 'ar',
  {
    signOut: string;
    launchLab: string;
    back: string;
    startLab: string;
    resetLab: string;
    verifySubmit: string;
    terminate: string;
    workspace: string;
    domainsTitle: string;
    domainsSubtitle: string;
    achievementsTitle: string;
    achievementsSubtitle: string;
    careerProgression: string;
    filterAll: string;
    openAssessments: string;
    openChallenges: string;
  }
> = {
  en: {
    signOut: 'Sign Out',
    launchLab: 'Launch Lab',
    back: 'Back',
    startLab: 'Start Lab',
    resetLab: 'Reset Lab',
    verifySubmit: 'Verify & Submit',
    terminate: 'Terminate',
    workspace: 'Integrated Workspace',
    domainsTitle: 'Nine Approved Technical Domains',
    domainsSubtitle:
      'Structured skills, technologies, official references, and empirical mastery across the nine core infrastructure disciplines.',
    achievementsTitle: 'Achievements & Professional Progression',
    achievementsSubtitle:
      'Awarded strictly for verified technical competence, security hygiene, diagnostics, and certification readiness.',
    careerProgression: 'Professional Progression Tiers',
    filterAll: 'All',
    openAssessments: 'Assessments',
    openChallenges: 'Practical Labs',
  },
  ar: {
    signOut: 'تسجيل الخروج',
    launchLab: 'تشغيل مختبر',
    back: 'رجوع',
    startLab: 'بدء المختبر',
    resetLab: 'إعادة ضبط',
    verifySubmit: 'التحقق والإرسال',
    terminate: 'إنهاء الجلسة',
    workspace: 'مساحة العمل المتكاملة',
    domainsTitle: 'المجالات التقنية التسعة المعتمدة',
    domainsSubtitle:
      'المهارات والتقنيات والمراجع الرسمية ونسب الإتقان الفعلية عبر التخصصات التسعة المعتمدة.',
    achievementsTitle: 'الإنجازات والتدرج المهني',
    achievementsSubtitle:
      'تُمنح بناءً على الكفاءة التقنية المحققة، والنظافة الأمنية، وجودة التحقيق، والجاهزية للشهادات.',
    careerProgression: 'مسارات التدرج المهني',
    filterAll: 'الكل',
    openAssessments: 'التقييمات',
    openChallenges: 'المختبرات',
  },
};
