import { sqliteTable as table } from 'drizzle-orm/sqlite-core';
import * as t from 'drizzle-orm/sqlite-core';
import { timestamps } from './audit';

export const vehicleTable = table('vehicles', {
  id: t
    .text()
    .primaryKey()
    .$defaultFn(() => crypto.randomUUID()),
  make: t.text().notNull(),
  model: t.text().notNull(),
  year: t.integer().notNull(),
  licensePlate: t.text(),
  vin: t.text(),
  color: t.text(),
  odometer: t.integer(),
  expectedMileage: t.real(),
  image: t.text(),
  fuelType: t
    .text({
      enum: ['petrol', 'diesel', 'electric', 'lpg', 'cng']
    })
    .notNull()
    .default('petrol'),
  vehicleType: t
    .text({
      enum: [
        'car',
        'motorcycle',
        'scooter',
        'truck',
        'van',
        'bus',
        'farm_vehicle',
        'yacht',
        'rv',
        'other'
      ]
    })
    .notNull()
    .default('car'),
  customFields: t.text(),
  ...timestamps
});
