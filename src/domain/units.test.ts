import { describe, expect, it } from 'vitest';
import { convertWeight } from './units';

describe('convertWeight', () => {
  it('returns the original value unchanged when source and target units match', () => {
    expect(convertWeight(135, 'lb', 'lb')).toBe(135);
    expect(convertWeight(62.5, 'kg', 'kg')).toBe(62.5);
    expect(convertWeight(47.3, 'lb', 'lb')).toBe(47.3);
  });

  it('converts zero cleanly in both directions', () => {
    expect(convertWeight(0, 'lb', 'kg')).toBe(0);
    expect(convertWeight(0, 'kg', 'lb')).toBe(0);
  });

  it('converts lb to kg rounded to the nearest 0.5 kg', () => {
    expect(convertWeight(135, 'lb', 'kg')).toBe(61);
    expect(convertWeight(225, 'lb', 'kg')).toBe(102);
    expect(convertWeight(45, 'lb', 'kg')).toBe(20.5);
    expect(convertWeight(50, 'lb', 'kg')).toBe(22.5);
    expect(convertWeight(100, 'lb', 'kg')).toBe(45.5);
  });

  it('converts kg to lb rounded to the nearest 1 lb', () => {
    expect(convertWeight(60, 'kg', 'lb')).toBe(132);
    expect(convertWeight(100, 'kg', 'lb')).toBe(220);
    expect(convertWeight(20, 'kg', 'lb')).toBe(44);
    expect(convertWeight(22.5, 'kg', 'lb')).toBe(50);
  });
});
