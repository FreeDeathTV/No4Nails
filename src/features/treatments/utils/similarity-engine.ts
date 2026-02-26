import type { Treatment } from '@/lib/types/treatment-types';

function normalise(value: string) {
  return value.trim().toLowerCase();
}

function isExactMatch(treatment: Treatment, name: string, shorthand: string) {
  const targetName = normalise(name);
  const targetShorthand = normalise(shorthand);
  const treatmentName = normalise(treatment.name);
  const treatmentShorthand = normalise(treatment.shorthand ?? '');
  if (treatmentName === targetName) return true;
  if (treatmentShorthand && treatmentShorthand === targetShorthand) return true;
  return false;
}

function toPence(value: unknown) {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim().length > 0) {
    const parsed = Number(value);
    if (!Number.isNaN(parsed)) return Math.round(parsed);
  }
  return 0;
}

export function findTreatmentConflicts(
  treatments: Treatment[],
  name: string,
  shorthand: string,
  category: string | null,
  duration: number,
  price: number
):
  | { type: 'exact'; existing: Treatment }
  | { type: 'similar'; existing: Treatment[] }
  | null {
  const exact = treatments.find(t => isExactMatch(t, name, shorthand));
  if (exact) {
    return { type: 'exact', existing: exact };
  }
  if (!category) {
    return null;
  }
  const targetName = normalise(name);
  const lowerCategory = category;
  const targetDuration = duration;
  const targetPrice = price;
  const similar: Treatment[] = [];
  for (const treatment of treatments) {
    const treatmentName = normalise(treatment.name);
    const nameContains =
      treatmentName.includes(targetName) || targetName.includes(treatmentName);
    if (!nameContains) {
      continue;
    }
    if (treatment.category !== lowerCategory) {
      continue;
    }
    const treatmentDuration = treatment.service_duration_minutes ?? 0;
    const durationDiff = Math.abs(treatmentDuration - targetDuration);
    if (durationDiff > 10) {
      continue;
    }
    const treatmentPrice = toPence(treatment.price_default);
    const priceDiff = Math.abs(treatmentPrice - targetPrice);
    if (priceDiff > 200) {
      continue;
    }
    similar.push(treatment);
  }
  if (similar.length > 0) {
    return { type: 'similar', existing: similar };
  }
  return null;
}

