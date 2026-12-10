import { requireAdmin, type AccessContext } from './access';
import { AppError } from '../exceptions/AppError';
import { Status } from '../exceptions/AppError';
import * as schema from '../db/schema/index';
import { db, writeTransaction } from '../db/index';
import { eq, inArray } from 'drizzle-orm';
import { convertMileage } from '#lib/domain/fuel/mileage';
import { requireRecord } from './service-response.helper';

export const getAppConfigs = async () => {
  return db.select().from(schema.configTable);
};

export const getAppConfigByKey = async (key: string) => {
  return requireRecord(
    await db
      .select()
      .from(schema.configTable)
      .where(eq(schema.configTable.key, key))
      .limit(1)
      .then((rows) => rows[0]),
    `No config found for key : ${key}`
  );
};

export const getConfigsByKeys = async (keys: string[]) => {
  if (keys.length === 0) return [];
  return db.select().from(schema.configTable).where(inArray(schema.configTable.key, keys));
};

/** Returns a converter from stored distance-per-fuel to the configured display format. */
export const getMileageConverter = async () => {
  const rows = await getConfigsByKeys(['mileageUnitFormat', 'unitOfDistance', 'unitOfVolume']);
  const c = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return (mileage: number | null, fuelType?: string | null) =>
    mileage === null || fuelType === 'electric'
      ? mileage
      : parseFloat(
          convertMileage(mileage, c.mileageUnitFormat, c.unitOfDistance, c.unitOfVolume).toFixed(2)
        );
};

export const updateAppConfig = async (
  access: AccessContext,
  configs: { key: string; value: string }[]
) => {
  requireAdmin(access);
  return writeTransaction(async (tx) => {
    const results = await Promise.all(
      configs.map(async (config) => {
        const { key, value } = config;

        if (!key || value === undefined) {
          throw new AppError(
            'Key and value are required for each configuration',
            Status.BAD_REQUEST
          );
        }

        const existingConfig = await tx
          .select()
          .from(schema.configTable)
          .where(eq(schema.configTable.key, key))
          .limit(1)
          .then((rows) => rows[0]);

        if (!existingConfig) {
          const [inserted] = await tx.insert(schema.configTable).values({ key, value }).returning();
          return inserted;
        }

        const [updated] = await tx
          .update(schema.configTable)
          .set({ value })
          .where(eq(schema.configTable.key, key))
          .returning();
        return updated;
      })
    );

    return results;
  });
};

/** Never return provider secrets or unclassified configuration to drivers. */
const DRIVER_CONFIG_KEYS = [
  'dateFormat',
  'weekStartDay',
  'locale',
  'timezone',
  'currency',
  'unitOfDistance',
  'unitOfVolume',
  'unitOfLpg',
  'unitOfCng',
  'mileageUnitFormat',
  'theme',
  'darkVariant',
  'customCss',
  'featureFuelLog',
  'featureMaintenance',
  'featureCompliance',
  'featureReminders',
  'featureOverview'
];

export async function getClientConfigs(access: AccessContext) {
  return access.role === 'admin' ? getAppConfigs() : getConfigsByKeys(DRIVER_CONFIG_KEYS);
}
