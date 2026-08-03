import { Finding } from '../rules/types';

/**
 * Format findings as markdown.
 * Example:
 * mcs-guard: 3 behavioural changes, 2 blocking
 *
 * ✗ BLOCK  Topic `RefundRequest` is now unreachable
 * ✗ BLOCK  Variable `orderId` read before assignment
 *          on path Greeting → ReturnsIntake → LookupOrder
 * ⚠ WARN   New routing ambiguity: `TrackOrder` and `ReturnsIntake`
 *          share trigger phrase "where is my order"
 * ✓        1 golden conversation still passing, 1 new path uncovered
 */
export function formatMarkdown(findings: Finding[]): string {
  // Count by severity
  const errorCount = findings.filter(f => f.severity === 'error').length;

  // Header
  let output = `mcs-guard: ${findings.length} behavioural changes, ${errorCount} blocking\n\n`;

  // We'll group by severity for output, but the demo shows each finding with an icon.
  // We'll output in the order: errors, warnings, info.
  const formatFinding = (f: Finding): string => {
    const icon = f.severity === 'error' ? '✗' : f.severity === 'warning' ? '⚠' : '✓';
    const severityLabel = f.severity === 'error' ? 'BLOCK' : f.severity === 'warning' ? 'WARN' : 'INFO';
    // We don't have a path in the Finding yet, but we can add it later.
    // For now, just the message.
    return `${icon} ${severityLabel.padEnd(5)}  ${f.message}`;
  };

  // Errors
  const errorFindings = findings.filter(f => f.severity === 'error');
  if (errorFindings.length > 0) {
    output += errorFindings.map(formatFinding).join('\n') + '\n\n';
  }

  // Warnings
  const warningFindings = findings.filter(f => f.severity === 'warning');
  if (warningFindings.length > 0) {
    output += warningFindings.map(formatFinding).join('\n') + '\n\n';
  }

  // Info
  const infoFindings = findings.filter(f => f.severity === 'info');
  if (infoFindings.length > 0) {
    output += infoFindings.map(formatFinding).join('\n') + '\n\n';
  }

  return output.trim();
}

/**
 * Format findings as JSON.
 * We'll output an array of finding objects.
 */
export function formatJSON(findings: Finding[]): string {
  return JSON.stringify(findings, null, 2);
}