import { describe, expect, it } from 'vitest';
import { computeAverageMileage, convertMileage } from '#lib/domain/fuel/mileage';

const log = (odometer: number, fuelAmount: number) => ({
  filled: true,
  missedLast: false,
  odometer,
  fuelAmount
});

describe('average mileage (#288)', () => {
  // windows: 100 km / 5 L (20 km/L) and 100 km / 10 L (10 km/L)
  const logs = [log(0, 40), log(100, 5), log(200, 10)];

  it('weights by distance instead of averaging per-window ratios', () => {
    expect(computeAverageMileage(logs)).toBeCloseTo(13.33, 2); // 200 km / 15 L, not (20+10)/2
  });

  it('gives the same value in every unit once converted', () => {
    const kmPerL = computeAverageMileage(logs)!;
    const lPer100 = convertMileage(kmPerL, 'fuel-per-distance', 'km', 'liter');
    expect(lPer100).toBeCloseTo(7.5, 2); // 15 L per 200 km
    expect((1 / lPer100) * 100).toBeCloseTo(kmPerL, 2);
  });

  it('leaves distance-per-fuel unchanged', () => {
    expect(convertMileage(12, 'distance-per-fuel', 'km', 'liter')).toBe(12);
  });
});
