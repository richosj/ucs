import rulesData from '../rules/krds-rules.json' with { type: 'json' };
import type { Finding, RuleDefinition, Status } from './types.js';

export const rules = rulesData as RuleDefinition[];
export const RULESET_VERSION = 'KRDS 2025.08 / 조항별 자동 점검 2.13.0';
const skipDestination = 'KRDS-SKIP-DESTINATION';

export function usesLegacySkipLevel(version: string) {
  const [,major,minor,patch] = /(?:^|\s)(\d+)\.(\d+)\.(\d+)$/.exec(version) ?? [];
  return Number(major) < 2 || (major === '2' && (Number(minor) < 10 || (minor === '10' && Number(patch) < 3)));
}

export function summarizeRequired(findings: Finding[], version = RULESET_VERSION, catalog = rules) {
  const requiredIds = new Set(catalog.filter(rule => rule.level === 'required').map(rule => rule.id));
  const legacy = usesLegacySkipLevel(version);
  return summarize(findings.filter(finding => requiredIds.has(finding.ruleId) && !(legacy && finding.ruleId === skipDestination)));
}

export function summarize(findings: Finding[]) {
  const counts: Record<Status, number> = { PASS: 0, FAIL: 0, REVIEW: 0, NA: 0, ERROR: 0 };
  for (const f of findings) counts[f.status] += f.count;
  const decided = counts.PASS + counts.FAIL;
  const applicable = decided + counts.REVIEW;
  const evaluated = applicable + counts.ERROR;
  return {
    counts,
    complianceRate: decided ? Math.round((counts.PASS / decided) * 1000) / 10 : null,
    nonComplianceRate: decided ? Math.round((counts.FAIL / decided) * 1000) / 10 : null,
    automationRate: applicable ? Math.round((decided / applicable) * 1000) / 10 : null,
    evaluated
  };
}
