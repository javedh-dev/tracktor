<script lang="ts">
  import type { MaintenanceRecurrence } from '#lib/domain/maintenance-task';
  import { getDistanceUnit } from '#lib/helper/format.helper';
  import * as m from '#lib/paraglide/messages';
  import * as Field from '#ui/field';
  import { Input } from '#ui/input';
  import * as Select from '#ui/select';

  type Draft = Partial<{
    mode: MaintenanceRecurrence['mode'];
    months: number;
    noticeDays: number;
    distance: number;
    noticeDistance: number;
  }>;

  let {
    recurrence = $bindable(),
    disabled,
    invalid
  }: { recurrence: Draft; disabled: boolean; invalid: boolean } = $props();

  const modes = $derived({
    none: m.maintenance_task_recurrence_none(),
    date: m.maintenance_task_recurrence_date(),
    odometer: m.maintenance_task_recurrence_odometer(),
    either: m.maintenance_task_recurrence_either()
  });

  function selectMode(mode: string) {
    if (mode === 'none' || mode === 'date' || mode === 'odometer' || mode === 'either') {
      recurrence = { noticeDays: 0, noticeDistance: 0, ...recurrence, mode };
    }
  }
</script>

<Field.FieldSet {disabled}>
  <Field.FieldGroup>
    <Field.Field>
      <Field.FieldLabel for="maintenance-recurrence-mode">
        {m.maintenance_task_recurrence()}
      </Field.FieldLabel>
      <Select.Root type="single" value={recurrence.mode} onValueChange={selectMode} {disabled}>
        <Select.Trigger id="maintenance-recurrence-mode" class="w-full">
          {modes[recurrence.mode ?? 'none']}
        </Select.Trigger>
        <Select.Content>
          <Select.Group>
            {#each Object.entries(modes) as [value, label] (value)}
              <Select.Item {value} {label} />
            {/each}
          </Select.Group>
        </Select.Content>
      </Select.Root>
      {#if disabled}
        <Field.Description>{m.maintenance_task_past_record()}</Field.Description>
      {/if}
    </Field.Field>

    {#if recurrence.mode === 'date' || recurrence.mode === 'either'}
      <Field.FieldGroup class="grid grid-cols-2">
        <Field.Field data-invalid={invalid}>
          <Field.FieldLabel for="maintenance-interval-months">
            {m.maintenance_task_months()}
          </Field.FieldLabel>
          <Input
            id="maintenance-interval-months"
            type="number"
            min={1}
            max={1200}
            bind:value={recurrence.months}
            aria-invalid={invalid}
          />
        </Field.Field>
        <Field.Field data-invalid={invalid}>
          <Field.FieldLabel for="maintenance-notice-days">
            {m.maintenance_task_notice_days()}
          </Field.FieldLabel>
          <Input
            id="maintenance-notice-days"
            type="number"
            min={0}
            max={3650}
            bind:value={recurrence.noticeDays}
            aria-invalid={invalid}
          />
        </Field.Field>
      </Field.FieldGroup>
    {/if}

    {#if recurrence.mode === 'odometer' || recurrence.mode === 'either'}
      <Field.FieldGroup class="grid grid-cols-2">
        <Field.Field data-invalid={invalid}>
          <Field.FieldLabel for="maintenance-interval-distance">
            {m.maintenance_task_distance({ unit: getDistanceUnit() })}
          </Field.FieldLabel>
          <Input
            id="maintenance-interval-distance"
            type="number"
            min={1}
            bind:value={recurrence.distance}
            aria-invalid={invalid}
          />
        </Field.Field>
        <Field.Field data-invalid={invalid}>
          <Field.FieldLabel for="maintenance-notice-distance">
            {m.maintenance_task_notice_distance({ unit: getDistanceUnit() })}
          </Field.FieldLabel>
          <Input
            id="maintenance-notice-distance"
            type="number"
            min={0}
            bind:value={recurrence.noticeDistance}
            aria-invalid={invalid}
          />
        </Field.Field>
      </Field.FieldGroup>
    {/if}
    {#if invalid}<Field.Error>{m.maintenance_task_invalid_recurrence()}</Field.Error>{/if}
  </Field.FieldGroup>
</Field.FieldSet>
