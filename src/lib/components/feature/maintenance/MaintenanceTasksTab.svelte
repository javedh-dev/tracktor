<script lang="ts">
  import Plus from '@lucide/svelte/icons/plus';
  import { toast } from 'svelte-sonner';
  import Button from '#ui/button/button.svelte';
  import { Badge } from '#ui/badge';
  import * as Dialog from '#ui/dialog';
  import * as Field from '#ui/field';
  import { Input } from '#ui/input';
  import * as Select from '#ui/select';
  import * as Table from '#ui/table';
  import { Textarea } from '#ui/textarea';
  import DeleteConfirmation from '#appui/DeleteConfirmation.svelte';
  import StoreResourceState from '#appui/StoreResourceState.svelte';
  import TableSkeleton from '#appui/TableSkeleton.svelte';
  import {
    maintenanceTaskSchema,
    type MaintenanceSchedule,
    type MaintenanceTask
  } from '#lib/domain/maintenance-task';
  import { formatDate, formatDistance, getDistanceUnit } from '#lib/helper/format.helper';
  import * as m from '#lib/paraglide/messages';
  import {
    deleteMaintenanceTask,
    saveMaintenanceTask
  } from '#lib/services/maintenance-task.service';
  import { maintenanceStore } from '#stores/maintenance.svelte';
  import { sheetStore } from '#stores/sheet.svelte';
  import { vehicleStore } from '#stores/vehicle.svelte';
  import MaintenanceForm from './MaintenanceForm.svelte';
  import MaintenanceLogList from './MaintenanceLogList.svelte';

  let { vehicleId }: { vehicleId?: string } = $props();

  let selected = $state<{ taskId: string; vehicleId: string }>();
  let editorOpen = $state(false);
  let deleteOpen = $state(false);
  let submitting = $state(false);
  let editingId = $state<string>();
  let name = $state('');
  let description = $state('');
  let assignedVehicleId = $state('');
  let formError = $state('');

  const catalogue = $derived(maintenanceStore.catalogue);
  const logs = $derived(maintenanceStore.maintenanceLogs ?? []);
  const vehicles = $derived(vehicleStore.vehicles ?? []);

  const rows = $derived.by(() => {
    const tasks = new Map(catalogue?.tasks.map((task) => [task.id, task]));
    const lastByTaskAndVehicle = new Map<string, (typeof logs)[number]>();
    for (const log of logs) {
      if (!log.maintenanceTaskId) continue;
      const key = `${log.maintenanceTaskId}:${log.vehicleId}`;
      if (!lastByTaskAndVehicle.has(key)) lastByTaskAndVehicle.set(key, log);
    }
    return (catalogue?.schedules ?? [])
      .filter((schedule) => !vehicleId || schedule.vehicleId === vehicleId)
      .flatMap((schedule) => {
        const task = tasks.get(schedule.taskId);
        if (!task) return [];
        const key = `${schedule.taskId}:${schedule.vehicleId}`;
        return [{ key, task, schedule, last: lastByTaskAndVehicle.get(key) }];
      })
      .sort((a, b) => a.task.name.localeCompare(b.task.name));
  });

  const detail = $derived(
    rows.find(
      ({ schedule }) =>
        schedule.taskId === selected?.taskId && schedule.vehicleId === selected?.vehicleId
    )
  );

  const statusLabels = $derived({
    none: m.maintenance_task_recurrence_none(),
    upcoming: m.maintenance_task_upcoming(),
    due: m.maintenance_task_due(),
    overdue: m.maintenance_task_overdue()
  });

  function vehicleName(id: string) {
    const vehicle = vehicles.find((entry) => entry.id === id);
    return vehicle
      ? [`${vehicle.make} ${vehicle.model}`, vehicle.licensePlate].filter(Boolean).join(' · ')
      : id;
  }

  function showEditor(task?: MaintenanceTask) {
    editingId = task?.id;
    name = task?.name ?? '';
    description = task?.description ?? '';
    assignedVehicleId = task ? 'none' : (vehicleId ?? '');
    formError = '';
    editorOpen = true;
  }

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    if (submitting) return;
    const parsed = maintenanceTaskSchema.safeParse({ name, description });
    if (!parsed.success) {
      formError = m.maintenance_task_invalid_name();
      return;
    }
    if (!editingId && !assignedVehicleId) {
      formError = m.common_select_placeholder({ name: m.form_vehicle_label() });
      return;
    }

    submitting = true;
    formError = '';
    try {
      await saveMaintenanceTask(
        { ...parsed.data, vehicleId: assignedVehicleId === 'none' ? undefined : assignedVehicleId },
        editingId
      );
      editorOpen = false;
      await maintenanceStore.reloadMaintenanceLogs();
    } catch {
      formError = m.maintenance_tasks_save_error();
    } finally {
      submitting = false;
    }
  }

  async function removeTask(task: MaintenanceTask) {
    if (submitting) return;
    submitting = true;
    try {
      await deleteMaintenanceTask(task.id);
      selected = undefined;
      await maintenanceStore.refreshCatalogue();
    } catch {
      toast.error(m.maintenance_tasks_delete_error());
    } finally {
      submitting = false;
      deleteOpen = false;
    }
  }

  function addRecord(schedule: MaintenanceSchedule) {
    sheetStore.openSheet(MaintenanceForm, m.maintenance_add_action(), '', {
      vehicleId: schedule.vehicleId,
      maintenanceTaskId: schedule.taskId
    });
  }
</script>

<div class="flex flex-col gap-4">
  <div class="flex justify-end">
    <Button variant="outline" onclick={() => showEditor()} disabled={vehicles.length === 0}>
      <Plus data-icon="inline-start" />
      {m.maintenance_task_add()}
    </Button>
  </div>

  <StoreResourceState
    processing={maintenanceStore.catalogueLoading}
    error={maintenanceStore.catalogueError ? m.maintenance_tasks_load_error() : undefined}
    data={rows}
    emptyMessage={m.maintenance_tasks_empty()}
  >
    {#snippet skeleton()}
      <TableSkeleton containerId="maintenance-tasks-skeleton" />
    {/snippet}
    <Table.Root>
      <Table.Header>
        <Table.Row>
          <Table.Head>{m.maintenance_task_label()}</Table.Head>
          <Table.Head>{m.col_vehicle()}</Table.Head>
          <Table.Head>{m.maintenance_task_last_completed()}</Table.Head>
          <Table.Head>{m.maintenance_task_next_due()}</Table.Head>
          <Table.Head>{m.maintenance_task_status()}</Table.Head>
        </Table.Row>
      </Table.Header>
      <Table.Body>
        {#each rows as { key, task, schedule, last } (key)}
          <Table.Row data-state={detail?.key === key ? 'selected' : undefined}>
            <Table.Cell>
              <Button
                variant="link"
                class="h-auto p-0"
                onclick={() => (selected = schedule)}
                aria-pressed={detail?.key === key}
              >
                {task.name}
              </Button>
            </Table.Cell>
            <Table.Cell>{vehicleName(schedule.vehicleId)}</Table.Cell>
            <Table.Cell>
              {#if last}
                <div>{formatDate(last.date)}</div>
                <div>{formatDistance(last.odometer)}</div>
              {:else}—{/if}
            </Table.Cell>
            <Table.Cell>
              {#if schedule.nextDate}<div>{formatDate(schedule.nextDate)}</div>{/if}
              {#if schedule.nextOdometer !== null}<div>
                  {formatDistance(schedule.nextOdometer)}
                </div>{/if}
              {#if schedule.nextDate === null && schedule.nextOdometer === null}—{/if}
            </Table.Cell>
            <Table.Cell>
              <Badge variant={schedule.status === 'overdue' ? 'destructive' : 'secondary'}>
                {statusLabels[schedule.status]}
              </Badge>
            </Table.Cell>
          </Table.Row>
        {/each}
      </Table.Body>
    </Table.Root>
  </StoreResourceState>

  {#if detail}
    {@const { task, schedule } = detail}
    {@const recurrence = schedule.recurrence}
    <section class="flex flex-col gap-4" aria-label={m.maintenance_task_history()}>
      <div class="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 class="text-lg font-semibold">{task.name} · {vehicleName(schedule.vehicleId)}</h2>
          {#if task.description}<p class="text-muted-foreground text-sm">{task.description}</p>{/if}
        </div>
        <div class="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onclick={() => addRecord(schedule)}>
            {m.maintenance_add_action()}
          </Button>
          <Button variant="outline" size="sm" onclick={() => showEditor(task)}>
            {m.maintenance_task_edit()}
          </Button>
          {#if !logs.some((log) => log.maintenanceTaskId === task.id)}
            <Button variant="outline" size="sm" onclick={() => (deleteOpen = true)}>
              {m.maintenance_menu_delete()}
            </Button>
          {/if}
          <Button variant="ghost" size="sm" onclick={() => (selected = undefined)}>
            {m.common_close()}
          </Button>
        </div>
      </div>
      <dl class="flex flex-wrap gap-x-6 gap-y-2 text-sm">
        <div>
          <dt class="text-muted-foreground">{m.maintenance_task_recurrence()}</dt>
          <dd>
            {recurrence.mode === 'date'
              ? m.maintenance_task_recurrence_date()
              : recurrence.mode === 'odometer'
                ? m.maintenance_task_recurrence_odometer()
                : recurrence.mode === 'either'
                  ? m.maintenance_task_recurrence_either()
                  : m.maintenance_task_recurrence_none()}
          </dd>
        </div>
        {#if 'months' in recurrence}
          <div>
            <dt class="text-muted-foreground">{m.maintenance_task_months()}</dt>
            <dd>{recurrence.months}</dd>
          </div>
          <div>
            <dt class="text-muted-foreground">{m.maintenance_task_notice_days()}</dt>
            <dd>{recurrence.noticeDays}</dd>
          </div>
        {/if}
        {#if 'distance' in recurrence}
          <div>
            <dt class="text-muted-foreground">
              {m.maintenance_task_distance({ unit: getDistanceUnit() })}
            </dt>
            <dd>{recurrence.distance.toLocaleString()}</dd>
          </div>
          <div>
            <dt class="text-muted-foreground">
              {m.maintenance_task_notice_distance({ unit: getDistanceUnit() })}
            </dt>
            <dd>{recurrence.noticeDistance.toLocaleString()}</dd>
          </div>
        {/if}
      </dl>
      <h3 class="font-medium">{m.maintenance_task_history()}</h3>
      {#if detail.last}
        {#key detail.key}
          <MaintenanceLogList
            filter={(log) =>
              log.maintenanceTaskId === schedule.taskId && log.vehicleId === schedule.vehicleId}
          />
        {/key}
      {:else}
        <p class="text-muted-foreground text-sm">{m.maintenance_task_no_records()}</p>
      {/if}
    </section>
    {#key task.id}
      <DeleteConfirmation bind:open={deleteOpen} onConfirm={() => removeTask(task)} />
    {/key}
  {/if}
</div>

<Dialog.Root bind:open={editorOpen}>
  <Dialog.Content>
    <Dialog.Header>
      <Dialog.Title>
        {editingId ? m.maintenance_task_edit() : m.maintenance_task_add()}
      </Dialog.Title>
    </Dialog.Header>
    <form class="flex flex-col gap-4" onsubmit={submit}>
      <Field.FieldGroup>
        <Field.Field>
          <Field.FieldLabel for="maintenance-task-name">
            {m.maintenance_task_name()}
          </Field.FieldLabel>
          <Input id="maintenance-task-name" required maxlength={100} bind:value={name} />
        </Field.Field>
        <Field.Field>
          <Field.FieldLabel for="maintenance-task-description">
            {m.maintenance_task_description()}
          </Field.FieldLabel>
          <Textarea id="maintenance-task-description" maxlength={500} bind:value={description} />
        </Field.Field>
        <Field.Field>
          <Field.FieldLabel for="maintenance-task-vehicle">
            {editingId ? m.maintenance_task_assign_vehicle() : m.form_vehicle_label()}
          </Field.FieldLabel>
          <Select.Root type="single" bind:value={assignedVehicleId}>
            <Select.Trigger id="maintenance-task-vehicle" class="w-full">
              {assignedVehicleId && assignedVehicleId !== 'none'
                ? vehicleName(assignedVehicleId)
                : editingId
                  ? m.maintenance_task_no_assignment()
                  : m.common_select_placeholder({ name: m.form_vehicle_label() })}
            </Select.Trigger>
            <Select.Content>
              <Select.Group>
                {#if editingId}
                  <Select.Item value="none" label={m.maintenance_task_no_assignment()} />
                {/if}
                {#each vehicles as vehicle (vehicle.id)}
                  {#if vehicle.id}
                    <Select.Item value={vehicle.id} label={vehicleName(vehicle.id)} />
                  {/if}
                {/each}
              </Select.Group>
            </Select.Content>
          </Select.Root>
        </Field.Field>
        {#if formError}<Field.Error>{formError}</Field.Error>{/if}
      </Field.FieldGroup>
      <Dialog.Footer>
        <Button type="submit" disabled={submitting}>{m.common_submit()}</Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
