<script lang="ts">
  import { fromAction } from 'svelte/attachments';
  import { withBase } from '#lib/utils';
  import * as Field from '#ui/field';
  import { Input as TextInput } from '#ui/input';
  import * as Select from '#ui/select';
  import { fetchMaintenanceCatalogue } from '#lib/services/maintenance-task.service';
  import {
    maintenanceRecurrenceSchema,
    maintenanceTaskSchema,
    type MaintenanceCatalogue,
    type MaintenanceRecurrence
  } from '#lib/domain/maintenance-task';
  import MaintenanceRecurrenceFields from './MaintenanceRecurrenceFields.svelte';
  import * as Form from '#ui/form/index.js';
  import FormLabel from '#appui/FormLabel.svelte';
  import Input from '#appui/input.svelte';
  import { Textarea } from '#ui/textarea';
  import { formatDate, parseDate } from '#lib/helper/format.helper';
  import { maintenanceFormSchema } from '#lib/domain/maintenance';
  import configs from '#stores/config.svelte';
  import Banknote from '@lucide/svelte/icons/banknote';
  import Hammer from '@lucide/svelte/icons/hammer';
  import CircleGauge from '@lucide/svelte/icons/circle-gauge';
  import Calendar1 from '@lucide/svelte/icons/calendar-1';
  import SubmitButton from '#appui/SubmitButton.svelte';
  import { toast } from 'svelte-sonner';
  import { maintenanceStore } from '#stores/maintenance.svelte';
  import { saveMaintenanceLogWithAttachment } from '#lib/services/maintenance.service';
  import { createSheetForm } from '#lib/composables/sheet-form.svelte';
  import { sheetStore } from '#stores/sheet.svelte';
  import { FileDropZone, AutocompleteInput } from '#lib/components/app';
  import { getServiceCenterSuggestions } from '#lib/services/autocomplete.service';
  import { page } from '$app/state';
  import { vehicleStore } from '#stores/vehicle.svelte';
  import { readVehicleScope } from '#lib/scope/vehicle-scope.svelte';
  import VehicleSelectField from '#feature/shared/VehicleSelectField.svelte';
  import * as m from '#lib/paraglide/messages';

  let { data } = $props();

  let serviceCenterSuggestions = $state<string[]>([]);
  let loadingSuggestions = $state(false);
  let catalogue = $state<MaintenanceCatalogue>();
  let catalogueError = $state(false);
  let taskChoice = $state('none');
  let taskName = $state('');
  let taskDescription = $state('');
  let recurrence = $state<Partial<MaintenanceRecurrence>>({ mode: 'none' });
  let recurrenceError = $state(false);
  let taskNameError = $state(false);

  const existingAttachmentUrl = $derived(
    data?.attachment ? withBase(`/api/files/${data.attachment}`) : undefined
  );

  const sf = createSheetForm({
    schema: maintenanceFormSchema(configs.dateFormat),
    onUpdated: async ({ form: f }) => {
      if (f.valid) {
        const inlineTask =
          taskChoice === 'new'
            ? maintenanceTaskSchema.safeParse({ name: taskName, description: taskDescription })
            : undefined;
        taskNameError = inlineTask?.success === false;
        if (taskNameError) return;

        const hasTask = Boolean(catalogue && taskChoice !== 'none');
        const settings =
          hasTask && !recurrenceLocked
            ? maintenanceRecurrenceSchema.safeParse(recurrence)
            : undefined;
        recurrenceError = settings?.success === false;
        if (recurrenceError) return;

        sf.processing = true;
        saveMaintenanceLogWithAttachment(
          {
            ...f.data,
            date: parseDate(f.data.date),
            maintenanceTaskId:
              catalogue && taskChoice !== 'none' && taskChoice !== 'new'
                ? taskChoice
                : catalogue
                  ? null
                  : undefined,
            newTask: inlineTask?.data,
            recurrence: settings?.data
          },
          sf.attachment,
          sf.removeExistingAttachment
        ).then((res) => {
          if (res.status == 'OK') {
            toast.success(data?.id ? m.maintenance_toast_updated() : m.maintenance_toast_saved());
            sf.attachment = undefined;
            sheetStore.closeSheet(maintenanceStore.reloadMaintenanceLogs);
          } else {
            toast.error(`${m.maintenance_toast_error_prefix()}${res.error}`);
          }
          sf.processing = false;
        });
      } else {
        toast.error(`${m.maintenance_form_error_fix()} ${JSON.stringify(f.errors)}`);
      }
    }
  });

  const { form, enhance } = sf;
  const formData: any = sf.formData;

  const formVehicleId = $derived($formData.vehicleId as string);
  const activeSchedule = $derived(
    catalogue?.schedules.find(
      (schedule) => schedule.vehicleId === formVehicleId && schedule.taskId === taskChoice
    )
  );
  const recurrenceLocked = $derived(
    Boolean(
      data?.id && activeSchedule?.completionLogId && activeSchedule.completionLogId !== data.id
    )
  );

  const taskOptions = $derived(catalogue?.tasks ?? []);

  $effect(() => {
    // Reset the draft when the task or vehicle changes, even for an unassigned task.
    if (taskChoice && formVehicleId) {
      recurrence = { ...(activeSchedule?.recurrence ?? { mode: 'none' }) };
      recurrenceError = false;
    }
  });

  const scope = $derived(readVehicleScope(page.url, vehicleStore.vehicles));
  const suppliedVehicleId = $derived(data?.vehicleId || (scope.isFleet ? '' : scope.vehicleId));

  $effect(() => {
    sf.resetAttachment();
    if (data?.id) {
      formData.set({ ...data, date: formatDate(data.date), attachment: null });
    }
    taskChoice = data?.maintenanceTaskId ?? 'none';
    if (suppliedVehicleId) sf.setVehicleId(suppliedVehicleId);
  });

  $effect(() => {
    fetchMaintenanceCatalogue()
      .then((result) => (catalogue = result))
      .catch(() => (catalogueError = true));
  });

  $effect(() => {
    loadingSuggestions = true;
    getServiceCenterSuggestions().then((suggestions) => {
      serviceCenterSuggestions = suggestions;
      loadingSuggestions = false;
    });
  });
</script>

<form id="maintenance-form" {@attach fromAction(enhance)} onsubmit={(e) => e.preventDefault()}>
  <fieldset class="flex flex-col gap-4" disabled={sf.processing}>
    {#if !suppliedVehicleId}
      <VehicleSelectField {form} {formData} vehicles={vehicleStore.vehicles ?? []} />
    {/if}
    {#if formVehicleId && catalogue}
      <Field.FieldGroup>
        <Field.Field>
          <Field.FieldLabel for="maintenance-task-choice">
            {m.maintenance_task_label()}
          </Field.FieldLabel>
          <Select.Root type="single" bind:value={taskChoice}>
            <Select.Trigger id="maintenance-task-choice" class="w-full">
              {taskChoice === 'new'
                ? m.maintenance_task_add()
                : (taskOptions.find((task) => task.id === taskChoice)?.name ??
                  m.maintenance_task_none())}
            </Select.Trigger>
            <Select.Content>
              <Select.Group>
                <Select.Item value="none" label={m.maintenance_task_none()} />
                {#each taskOptions as task (task.id)}
                  <Select.Item value={task.id} label={task.name} />
                {/each}
                <Select.Item value="new" label={m.maintenance_task_add()} />
              </Select.Group>
            </Select.Content>
          </Select.Root>
        </Field.Field>
        {#if taskChoice === 'new'}
          <Field.Field data-invalid={taskNameError}>
            <Field.FieldLabel for="maintenance-inline-task-name">
              {m.maintenance_task_name()}
            </Field.FieldLabel>
            <TextInput
              id="maintenance-inline-task-name"
              maxlength={100}
              bind:value={taskName}
              aria-invalid={taskNameError}
            />
            {#if taskNameError}<Field.Error>{m.maintenance_task_invalid_name()}</Field.Error>{/if}
          </Field.Field>
          <Field.Field>
            <Field.FieldLabel for="maintenance-inline-task-description">
              {m.maintenance_task_description()}
            </Field.FieldLabel>
            <Textarea
              id="maintenance-inline-task-description"
              maxlength={500}
              bind:value={taskDescription}
            />
          </Field.Field>
        {/if}
        {#if taskChoice !== 'none'}
          <MaintenanceRecurrenceFields
            bind:recurrence
            disabled={recurrenceLocked}
            invalid={recurrenceError}
          />
        {/if}
      </Field.FieldGroup>
    {:else if catalogueError}
      <p class="text-muted-foreground text-sm" role="status">{m.maintenance_tasks_load_error()}</p>
    {/if}
    <Form.Field {form} name="attachment" class="w-full">
      <Form.Control>
        <FormLabel description={m.maintenance_form_attachment_desc()}>
          {m.maintenance_form_attachment_label()}
        </FormLabel>
        <FileDropZone
          bind:file={sf.attachment}
          existingFileUrl={existingAttachmentUrl}
          bind:removeExisting={sf.removeExistingAttachment}
          variant="attachment"
          accept="application/pdf,image/*"
        />
      </Form.Control>
    </Form.Field>
    <Form.Field {form} name="date" class="w-full">
      <Form.Control>
        {#snippet children({ props })}
          <FormLabel description={m.maintenance_form_date_desc()}>
            {m.maintenance_form_date_label()}
          </FormLabel>
          <Input {...props} bind:value={$formData.date} icon={Calendar1} type="calendar" disabled />
        {/snippet}
      </Form.Control>
      <Form.FieldErrors />
    </Form.Field>
    <Form.Field {form} name="odometer" class="w-full">
      <Form.Control>
        {#snippet children({ props })}
          <FormLabel description={m.maintenance_form_odometer_desc()}>
            {m.maintenance_form_odometer_label()}
          </FormLabel>
          <Input {...props} bind:value={$formData.odometer} icon={CircleGauge} type="number" />
        {/snippet}
      </Form.Control>
      <Form.FieldErrors />
    </Form.Field>

    <Form.Field {form} name="serviceCenter" class="w-full">
      <Form.Control>
        {#snippet children({ props })}
          <FormLabel description={m.maintenance_form_service_center_desc()}>
            {m.maintenance_form_service_center_label()}
          </FormLabel>
          <AutocompleteInput
            {...props}
            bind:value={$formData.serviceCenter}
            icon={Hammer}
            suggestions={serviceCenterSuggestions}
            loading={loadingSuggestions}
          />
        {/snippet}
      </Form.Control>
      <Form.FieldErrors />
    </Form.Field>

    <Form.Field {form} name="cost" class="w-full">
      <Form.Control>
        {#snippet children({ props })}
          <FormLabel description={m.maintenance_form_cost_desc()}>
            {m.maintenance_form_cost_label()}
          </FormLabel>
          <Input {...props} bind:value={$formData.cost} icon={Banknote} type="number" step=".001" />
        {/snippet}
      </Form.Control>
      <Form.FieldErrors />
    </Form.Field>

    <Form.Field {form} name="notes" class="w-full">
      <Form.Control>
        {#snippet children({ props })}
          <FormLabel description={m.maintenance_form_notes_desc()}>
            {m.maintenance_form_notes_label()}
          </FormLabel>
          <Textarea
            {...props}
            placeholder={m.maintenance_form_notes_placeholder()}
            class="resize-none"
            bind:value={$formData.notes}
          />
        {/snippet}
      </Form.Control>
      <Form.FieldErrors />
    </Form.Field>
    <SubmitButton processing={sf.processing} class="w-full">{m.common_submit()}</SubmitButton>
  </fieldset>
</form>
