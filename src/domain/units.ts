import type { WeightUnit } from './types';

export const LB_PER_KG = 2.2046226218;

export function convertWeight(
  value: number,
  from: WeightUnit,
  to: WeightUnit,
): number {
  if (from === to) {
    return value;
  }
  if (from === 'lb' && to === 'kg') {
    return Math.round((value / LB_PER_KG) * 2) / 2;
  }
  return Math.round(value * LB_PER_KG);
}

export function formatWeight(
  value: number,
  from: WeightUnit,
  to: WeightUnit,
): string {
  const converted = convertWeight(value, from, to);
  return `${converted} ${to}`;
}
