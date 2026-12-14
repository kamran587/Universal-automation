export interface FlowSpec {
  file: string;
  fileName: string;
  title: string;
  description: string;
  tests: string[];
}

export interface TestAttachment {
  name: string;
  contentType: string;
  url: string | null;
}

export interface TestResultItem {
  id: string;
  suite: string;
  file: string;
  title: string;
  status: 'passed' | 'failed' | 'timedOut' | 'skipped' | 'flaky';
  durationMs: number;
  error: string | null;
  errorStack: string | null;
  attachments: TestAttachment[];
}

export interface RunRecord {
  id: string;
  startedAt: string;
  finishedAt: string;
  target: string;
  targetUrl?: string;
  headed: boolean;
  exitCode: number | null;
  durationMs: number;
  summary: {
    total: number;
    passed: number;
    failed: number;
    skipped: number;
    flaky: number;
  };
  tests: TestResultItem[];
  hasHtmlReport: boolean;
}

export interface LogEntry {
  ts: string;
  stream: 'stdout' | 'stderr';
  line: string;
}

export interface AuditIssue {
  severity: 'critical' | 'high' | 'medium' | 'low';
  category: 'Functional' | 'UI / Layout' | 'Console / JS' | 'API / Network' | 'Broken Links' | 'Accessibility';
  viewport?: string;
  message: string;
  detail: string;
  url?: string;
}

export interface UrlAuditPageResult {
  url: string;
  finalUrl: string;
  pageTitle: string;
  pageType: string;
  status: 'passed' | 'bugs-found' | 'blocked' | 'failed';
  blockedReason: string | null;
  healthScore: number;
  loadTimeMs: number;
  durationMs: number;
  linksChecked: number;
  actionsRun: string[];
  desktopScreenshotUrl: string | null;
  mobileScreenshotUrl: string | null;
  byCategory: Record<string, number>;
  issues: AuditIssue[];
}

export interface UrlAuditReport {
  id: string;
  startedAt: string;
  finishedAt: string;
  options: {
    checkMobile?: boolean;
    checkLinks?: boolean;
    runFunctionalProbes?: boolean;
    includeThirdParty?: boolean;
    headed?: boolean;
  };
  summary: {
    totalUrls: number;
    passedUrls: number;
    buggyUrls: number;
    blockedUrls: number;
    totalIssues: number;
    criticalCount: number;
    highCount: number;
    avgScore: number;
  };
  pages: UrlAuditPageResult[];
}
