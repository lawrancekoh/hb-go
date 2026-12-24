import { describe, it, expect } from 'vitest';
import { matchingService } from './matching.js';

describe('matchingService.findBestMatch', () => {
  const categories = [
    'Food:Groceries',
    'Food:Dining',
    'Food:Dining Out',
    'Transport:Public',
    'Health',
  ];

  it('matches exact case-insensitively', () => {
    expect(matchingService.findBestMatch('food:dining', categories)).toBe('Food:Dining');
  });

  it('matches child leaf part exactly', () => {
    expect(matchingService.findBestMatch('Dining', categories)).toBe('Food:Dining');
  });

  it('prefers shorter child match when child contains raw text', () => {
    expect(matchingService.findBestMatch('Din', categories)).toBe('Food:Dining');
  });

  it('prefers longer child match when raw text contains child', () => {
    expect(matchingService.findBestMatch('Weekend Dining Out Night', categories)).toBe('Food:Dining Out');
  });

  it('does not match parent-only segments ambiguously', () => {
    expect(matchingService.findBestMatch('Food', categories)).toBeNull();
  });

  it('returns null for empty inputs', () => {
    expect(matchingService.findBestMatch('', categories)).toBeNull();
    expect(matchingService.findBestMatch('Dining', [])).toBeNull();
  });
});
