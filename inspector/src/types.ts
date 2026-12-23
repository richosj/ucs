export const DEFAULT_COLLECTION_LIMIT = 20;
export const MAX_SCAN_URLS = 50;
export const DESKTOP_VIEWPORT = {width:1440,height:1000};

export type Status = 'PASS' | 'FAIL' | 'REVIEW' | 'NA' | 'ERROR';
export type Level = 'required' | 'recommended' | 'review';

export interface RuleDefinition {
  id: string;
  title: string;
  category: string;
  level: Level;
  source: { title: string; version: string; url: string; section: string; pages?: string };
  appliesWhen: string;
  method: string;
  limitations?: string;
}

export interface Finding {
  ruleId: string;
  status: Status;
  count: number;
  summary: string;
  evidence?: string[];
  locations?: FindingLocation[];
  observations?: { candidates: number; passed: number; failed: number; review: number };
}

export interface FindingLocation {
  selector: string;
  evidence: string;
  markup: string;
  tag: string;
  id: string;
  text: string;
}

export interface UrlResult {
  url: string;
  finalUrl?: string;
  httpStatus?: number;
  title?: string;
  scannedAt: string;
  durationMs: number;
  findings: Finding[];
  error?: string;
}

export interface ScanReport {
  projectName?: string;
  id: string;
  createdAt: string;
  scope: string;
  rulesVersion: string;
  audit?: {
    chromium: string;
    guideSha256: string;
    catalog: RuleDefinition[];
  };
  results: UrlResult[];
}

export interface ReportOptions {
  mode: 'combined' | 'per-url';
  detailed: boolean;
  evidence?: boolean;
}
