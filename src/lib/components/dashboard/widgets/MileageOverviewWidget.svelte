<script lang="ts">
  import VehicleTrendChart from '#feature/overview/VehicleTrendChart.svelte';
  import VehicleFilterDropdown from '#dashboard/VehicleFilterDropdown.svelte';
  import { chartStore } from '#stores/chart.svelte';
  import { fuelLogStore } from '#stores/fuel-log.svelte';
  import { vehicleStore } from '#stores/vehicle.svelte';
  import { formatDate, formatMileage } from '#lib/helper/format.helper';
  import {
    widget_expected_mileage,
    widget_mileage_overview,
    widget_show_expected
  } from '#lib/paraglide/messages';
  import { getLocale } from '#lib/paraglide/runtime.js';
  import { Switch } from '#ui/switch';
  import { Label } from '#ui/label';

  // The dashboard doesn't pre-populate fuelLogStore (unlike the fuel page's
  // FuelLogList) — fetch it fleet-wide here; in-flight requests are shared,
  // so this is a no-op if another widget already triggered the same fetch.
  $effect(() => {
    fuelLogStore.refreshFuelLogs();
  });

  let selectedVehicleIds = $state<string[]>([]);
  let showExpected = $state(true);

  const series = $derived(
    selectedVehicleIds.length
      ? chartStore.mileageByVehicle.filter((s) => selectedVehicleIds.includes(s.vehicleId))
      : chartStore.mileageByVehicle
  );
  const hasExpected = $derived(series.some((s) => typeof s.expectedMileage === 'number'));
</script>

<VehicleTrendChart
  bare
  {series}
  title={widget_mileage_overview()}
  loading={fuelLogStore.processing}
  valueFormatter={(value, series) => formatMileage(value, series.fuelType)}
  xFormatter={(value: Date) => formatDate(value)}
  xAxisFormatter={(value: Date) => value.toLocaleDateString(getLocale(), { month: 'short' })}
  showExpected={showExpected && hasExpected}
  expectedLabel={widget_expected_mileage()}
>
  {#snippet filter()}
    {#if hasExpected}
      <div class="flex items-center gap-2">
        <Switch id="mileage-expected-toggle" bind:checked={showExpected} />
        <Label for="mileage-expected-toggle" class="text-xs whitespace-nowrap">
          {widget_show_expected()}
        </Label>
      </div>
    {/if}
    <VehicleFilterDropdown
      vehicles={vehicleStore.vehicles ?? []}
      bind:selectedIds={selectedVehicleIds}
    />
  {/snippet}
</VehicleTrendChart>
