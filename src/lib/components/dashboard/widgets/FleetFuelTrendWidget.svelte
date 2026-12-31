<script lang="ts">
  import AreaChart from '#feature/overview/AreaChart.svelte';
  import VehicleFilterDropdown from '#dashboard/VehicleFilterDropdown.svelte';
  import { calculateFuelAmountData } from '#stores/chart.svelte';
  import { fuelLogStore } from '#stores/fuel-log.svelte';
  import { vehicleStore } from '#stores/vehicle.svelte';
  import { getLocale } from '#lib/paraglide/runtime.js';
  import { formatDate, formatFuel, getFuelUnit } from '#lib/helper/format.helper';

  let { loading }: { loading: boolean } = $props();

  // The dashboard doesn't pre-populate fuelLogStore (unlike the fuel page's
  // FuelLogList) — fetch it fleet-wide here; in-flight requests are shared,
  // so this is a no-op if another widget already triggered the same fetch.
  $effect(() => {
    fuelLogStore.refreshFuelLogs();
  });

  let selectedVehicleIds = $state<string[]>([]);

  const filteredLogs = $derived(
    selectedVehicleIds.length
      ? (fuelLogStore.fuelLogs ?? []).filter((log) => selectedVehicleIds.includes(log.vehicleId))
      : (fuelLogStore.fuelLogs ?? [])
  );

  const chartData = $derived(calculateFuelAmountData(filteredLogs));

  // One axis can only carry one unit; with mixed units show bare numbers.
  const fuelType = $derived.by(() => {
    const types = filteredLogs.map(
      (log) => vehicleStore.vehicles?.find((v) => v.id === log.vehicleId)?.fuelType ?? 'petrol'
    );
    return new Set(types.map(getFuelUnit)).size === 1 ? types[0] : null;
  });
</script>

<AreaChart
  bare
  {chartData}
  label="Fuel Used"
  title="Fleet Fuel Trend"
  color="var(--chart-1)"
  loading={loading || fuelLogStore.processing}
  valueFormatter={(value: number) => (fuelType ? formatFuel(value, fuelType) : value.toFixed(1))}
  xFormatter={(value: Date) => formatDate(value)}
  xAxisFormatter={(value: Date) => value.toLocaleDateString(getLocale(), { month: 'short' })}
>
  {#snippet filter()}
    <VehicleFilterDropdown
      vehicles={vehicleStore.vehicles ?? []}
      bind:selectedIds={selectedVehicleIds}
    />
  {/snippet}
</AreaChart>
