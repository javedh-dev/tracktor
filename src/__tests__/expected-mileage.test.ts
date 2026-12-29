import { describe, expect, it } from 'vitest';
import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { migrate } from 'drizzle-orm/libsql/migrator';
import {
  convertMileage,
  convertMileageToStorage,
  getMileageDomainWithExpected
} from '#lib/domain/fuel/mileage';
import { vehicleSchema } from '#lib/domain/vehicle';

const baseVehicle = {
  id: null,
  make: 'Test',
  model: 'C1',
  year: 2024,
  licensePlate: null,
  vin: null,
  color: null,
  odometer: null,
  fuelType: 'petrol',
  vehicleType: 'car'
} as const;

describe('expected mileage (#287)', () => {
  it('round-trips fuel-per-distance values through the stored basis', () => {
    const stored = convertMileageToStorage(6.4, 'fuel-per-distance', 'kilometer', 'liter');
    expect(stored).toBeCloseTo(15.625, 4);
    expect(convertMileage(stored, 'fuel-per-distance', 'kilometer', 'liter')).toBeCloseTo(6.4, 2);
  });

  it('round-trips UK mpg values through the stored basis', () => {
    const stored = convertMileageToStorage(40, 'uk-mpg', 'mile', 'liter');
    expect(convertMileage(stored, 'uk-mpg', 'mile', 'liter')).toBeCloseTo(40, 2);
  });

  it('accepts an omitted, null, or positive target and rejects non-positive values', () => {
    expect(vehicleSchema.safeParse(baseVehicle).success).toBe(true);
    expect(vehicleSchema.safeParse({ ...baseVehicle, expectedMileage: null }).success).toBe(true);
    expect(vehicleSchema.safeParse({ ...baseVehicle, expectedMileage: 6.4 }).success).toBe(true);
    expect(vehicleSchema.safeParse({ ...baseVehicle, expectedMileage: 0 }).success).toBe(false);
    expect(vehicleSchema.safeParse({ ...baseVehicle, expectedMileage: -1 }).success).toBe(false);
  });

  it('extends the chart domain only when a visible target requires it', () => {
    expect(getMileageDomainWithExpected([8, 12], [6.4])).toEqual([0, 12]);
    expect(getMileageDomainWithExpected([8, 12], [30])).toEqual([0, 30]);
    expect(getMileageDomainWithExpected([8, 12], [null, undefined])).toBeUndefined();
  });

  it('adds and persists the target through the real migrations', async () => {
    const client = createClient({ url: ':memory:' });
    const db = drizzle(client);
    try {
      await migrate(db, { migrationsFolder: 'src/server/db/migrations' });
      const columns = await client.execute("PRAGMA table_info('vehicles')");
      expect(columns.rows.some((column) => column.name === 'expected_mileage')).toBe(true);

      await client.execute({
        sql: 'INSERT INTO vehicles (id, make, model, year, expected_mileage, created_at, updated_at) VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)',
        args: ['vehicle-1', 'Test', 'C1', 2024, 15.625]
      });
      await migrate(db, { migrationsFolder: 'src/server/db/migrations' });
      const result = await client.execute(
        "SELECT expected_mileage FROM vehicles WHERE id = 'vehicle-1'"
      );
      expect(result.rows[0].expected_mileage).toBe(15.625);
    } finally {
      client.close();
    }
  });
});
