import { describe, expect, it } from 'vitest';
import {
  aiStatusMeta,
  formatBytes,
  formatDate,
  formatLineRange,
  gradeFor,
  parseApiDate,
  pluralize,
  scoreHex,
  scoreLabel,
} from './format';

describe('score helpers', () => {
  it('maps overall scores to the documented A–F thresholds', () => {
    expect(gradeFor(100)).toBe('A');
    expect(gradeFor(90)).toBe('A');
    expect(gradeFor(89)).toBe('B');
    expect(gradeFor(80)).toBe('B');
    expect(gradeFor(79)).toBe('C');
    expect(gradeFor(70)).toBe('C');
    expect(gradeFor(69)).toBe('D');
    expect(gradeFor(60)).toBe('D');
    expect(gradeFor(59)).toBe('F');
    expect(gradeFor(0)).toBe('F');
  });

  it('returns a matching colour for each score band', () => {
    expect(scoreHex(95)).toBe('#10b981');
    expect(scoreHex(85)).toBe('#6366f1');
    expect(scoreHex(75)).toBe('#f59e0b');
    expect(scoreHex(65)).toBe('#f97316');
    expect(scoreHex(20)).toBe('#ef4444');
  });

  it('labels score bands', () => {
    expect(scoreLabel(92)).toBe('Excellent');
    expect(scoreLabel(84)).toBe('Good');
    expect(scoreLabel(71)).toBe('Fair');
    expect(scoreLabel(62)).toBe('Needs work');
    expect(scoreLabel(10)).toBe('At risk');
  });
});

describe('parseApiDate', () => {
  it('treats timezone-less API timestamps as UTC', () => {
    const date = parseApiDate('2026-01-15T10:30:00');
    expect(date).not.toBeNull();
    expect(date.toISOString()).toBe('2026-01-15T10:30:00.000Z');
  });

  it('keeps timestamps that already carry a timezone', () => {
    const date = parseApiDate('2026-01-15T10:30:00+02:00');
    expect(date.toISOString()).toBe('2026-01-15T08:30:00.000Z');
  });

  it('handles fractional seconds and Z suffixes', () => {
    const date = parseApiDate('2026-01-15T10:30:00.123456Z');
    expect(date.toISOString()).toBe('2026-01-15T10:30:00.123Z');
  });

  it('returns null for missing or invalid values', () => {
    expect(parseApiDate(null)).toBeNull();
    expect(parseApiDate('')).toBeNull();
    expect(parseApiDate('not-a-date')).toBeNull();
  });
});

describe('formatting helpers', () => {
  it('formats line ranges', () => {
    expect(formatLineRange(null, null)).toBe('General');
    expect(formatLineRange(12, null)).toBe('Line 12');
    expect(formatLineRange(12, 12)).toBe('Line 12');
    expect(formatLineRange(12, 18)).toBe('Lines 12–18');
  });

  it('formats byte counts', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.0 KB');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.0 MB');
    expect(formatBytes(null)).toBe('—');
  });

  it('pluralises counts', () => {
    expect(pluralize(1, 'finding')).toBe('1 finding');
    expect(pluralize(3, 'finding')).toBe('3 findings');
    expect(pluralize(2, 'class', 'classes')).toBe('2 classes');
  });

  it('maps AI statuses to readable labels', () => {
    expect(aiStatusMeta('completed').label).toBe('AI reviewed');
    expect(aiStatusMeta('mock').label).toBe('Demo AI');
    expect(aiStatusMeta('unavailable').label).toBe('Static only');
    expect(aiStatusMeta('unknown').label).toBe('Pending');
  });

  it('never throws on an empty date', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate(undefined)).toBe('—');
  });
});
