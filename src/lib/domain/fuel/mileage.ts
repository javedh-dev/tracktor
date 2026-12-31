export type FuelLogInput = {
  filled: boolean;
  missedLast: boolean;
  odometer: number | null;
  fuelAmount: number | null;
};

export function computeLatestOdometer(
  baseOdometer: number | null,
  maxFuelOdometer: number | null,
  maxMaintenanceOdometer: number | null
): number {
  const values = [baseOdometer, maxFuelOdometer, maxMaintenanceOdometer].filter(
    (v): v is number => v !== null && v > 0
  );
  return values.length > 0 ? Math.max(...values) : 0;
}

type MileageResult = {
  distance: number;
  totalFuel: number;
};

function findMileageWindows(fuelLogs: FuelLogInput[]): Map<number, MileageResult> {
  const results = new Map<number, MileageResult>();

  for (let index = 0; index < fuelLogs.length; index++) {
    const log = fuelLogs[index]!;
    if (
      index === 0 ||
      !log.filled ||
      log.missedLast ||
      log.odometer === null ||
      log.fuelAmount === null
    ) {
      continue;
    }

    let startIndex = -1;
    for (let i = index - 1; i >= 0; i--) {
      if (fuelLogs[i]?.filled && fuelLogs[i]?.odometer !== null) {
        startIndex = i;
        break;
      }
      if (fuelLogs[i]?.missedLast) {
        break;
      }
    }

    if (startIndex === -1) continue;

    const startLog = fuelLogs[startIndex]!;
    const distance = log.odometer - startLog.odometer!;
    if (distance <= 0) continue;

    let totalFuel = 0;
    for (let i = startIndex + 1; i <= index; i++) {
      const amount = fuelLogs[i]!.fuelAmount;
      if (amount !== null) totalFuel += amount;
    }
    if (totalFuel === 0) continue;

    results.set(index, { distance, totalFuel });
  }

  return results;
}

// Distance-weighted: total distance / total fuel. A mean of per-window ratios would
// change with the unit, because the mean of reciprocals is not the reciprocal of the mean.
export function computeAverageMileage(fuelLogs: FuelLogInput[]): number | null {
  const windows = [...findMileageWindows(fuelLogs).values()];
  if (windows.length === 0) return null;

  const distance = windows.reduce((sum, w) => sum + w.distance, 0);
  const fuel = windows.reduce((sum, w) => sum + w.totalFuel, 0);
  return parseFloat((distance / fuel).toFixed(2));
}

/** Converts distance-per-fuel (the stored basis) to the configured display format. */
export function convertMileage(
  distancePerFuel: number,
  format: string | undefined,
  distanceUnit: string | undefined,
  volumeUnit: string | undefined
): number {
  if (format === 'fuel-per-distance') return (1 / distancePerFuel) * 100;
  if (format === 'uk-mpg' && distanceUnit === 'mile' && volumeUnit === 'liter') {
    return distancePerFuel * 4.546;
  }
  return distancePerFuel;
}

/** Converts the configured display format back to the stored distance-per-fuel basis. */
export function convertMileageToStorage(
  displayMileage: number,
  format: string | undefined,
  distanceUnit: string | undefined,
  volumeUnit: string | undefined
): number {
  if (format === 'fuel-per-distance') return 100 / displayMileage;
  if (format === 'uk-mpg' && distanceUnit === 'mile' && volumeUnit === 'liter') {
    return displayMileage / 4.546;
  }
  return displayMileage;
}

export function getMileageDomainWithExpected(
  values: Array<number | null | undefined>,
  expectedValues: Array<number | null | undefined>
): [number, number] | undefined {
  const isFiniteNumber = (value: number | null | undefined): value is number =>
    typeof value === 'number' && Number.isFinite(value);
  const expected = expectedValues.filter(isFiniteNumber);
  if (!expected.length) return undefined;
  const actual = values.filter(isFiniteNumber);
  return [0, Math.max(...actual, ...expected)];
}

export function computeTotalDistance(fuelLogs: FuelLogInput[]): number {
  const windows = [...findMileageWindows(fuelLogs).values()];
  return windows.reduce((sum, w) => sum + w.distance, 0);
}

export function computeMileagePerWindow(fuelLogs: FuelLogInput[]): (number | null)[] {
  const windows = findMileageWindows(fuelLogs);
  return fuelLogs.map((_, index) => {
    const w = windows.get(index);
    return w ? parseFloat((w.distance / w.totalFuel).toFixed(2)) : null;
  });
}
