import { apiClient } from '#lib/helper/api.helper';
import type { MaintenanceCatalogue, MaintenanceTaskDetails } from '#lib/domain/maintenance-task';
import type { ApiResponse } from '#lib/response';

export async function fetchMaintenanceCatalogue() {
  const { data } = await apiClient.get<ApiResponse<MaintenanceCatalogue>>('/maintenance-tasks');
  return data.data;
}

export async function saveMaintenanceTask(
  task: MaintenanceTaskDetails & { vehicleId?: string },
  id?: string
) {
  if (id) {
    await apiClient.put(`/maintenance-tasks/${id}`, task);
  } else {
    await apiClient.post('/maintenance-tasks', task);
  }
}

export async function deleteMaintenanceTask(id: string) {
  await apiClient.delete(`/maintenance-tasks/${id}`);
}
