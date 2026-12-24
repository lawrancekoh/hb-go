import { describe, it, expect } from 'vitest';
import { getToday, getCurrentTime, validateDate, validateTime } from './dateUtils.js';

describe('dateUtils', () => {
  it('formats today and current time', () => {
    expect(getToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(getCurrentTime()).toMatch(/^\d{2}:\d{2}$/);
  });

  it('validates dates within bounds and rejects future/stale/malformed dates', () => {
    expect(validateDate(getToday())).toBe(getToday());
    expect(validateDate('2099-01-01')).toBeNull();
    expect(validateDate('2010-01-01')).toBeNull();
    expect(validateDate('not-a-date')).toBeNull();
    expect(validateDate('')).toBeNull();
  });

  it('validates HH:MM time strings', () => {
    expect(validateTime('09:05')).toBe('09:05');
    expect(validateTime('23:59')).toBe('23:59');
    expect(validateTime('24:00')).toBeNull();
    expect(validateTime('12:60')).toBeNull();
    expect(validateTime('9:05')).toBeNull();
  });
});
