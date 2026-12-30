import { fetchMaintenanceCatalogue } from '#lib/services/maintenance-task.service';
import type { MaintenanceCatalogue } from '#lib/domain/maintenance-task';
import type { MaintenanceLog } from '#lib/domain/maintenance';
import { compareDesc } from 'date-fns';
import { createEntityStore } from './entity-store.svelte';

const entityStore = createEntityStore<MaintenanceLog>({
  buildPath: (vehicleId) =>
    vehicleId ? `/maintenance-logs?vehicleId=${vehicleId}` : '/maintenance-logs',
  sort: (a, b) => {
    const dateDiff = compareDesc(a.date, b.date);
    if (dateDiff !== 0) return dateDiff;
    return b.odometer - a.odometer;
  },
  errorMessage: 'Failed to fetch Maintenance Logs'
});

let catalogue = $state<MaintenanceCatalogue>();
let catalogueLoading = $state(false);
let catalogueError = $state(false);
let catalogueRequest = 0;

async function refreshCatalogue() {
  const request = ++catalogueRequest;
  catalogueLoading = true;
  try {
    const result = await fetchMaintenanceCatalogue();
    if (request === catalogueRequest) {
      catalogue = result;
      catalogueError = false;
    }
  } catch {
    if (request === catalogueRequest) catalogueError = true;
  } finally {
    if (request === catalogueRequest) catalogueLoading = false;
  }
}

export const maintenanceStore = {
  get catalogue() {
    return catalogue;
  },
  get catalogueLoading() {
    return catalogueLoading;
  },
  get catalogueError() {
    return catalogueError;
  },
  refreshCatalogue,
  get maintenanceLogs() {
    return entityStore.items;
  },
  get processing() {
    return entityStore.processing;
  },
  get error() {
    return entityStore.error;
  },
  refreshMaintenanceLogs: entityStore.refresh,
  reloadMaintenanceLogs: async () => {
    await Promise.all([entityStore.reload(), refreshCatalogue()]);
  }
};
