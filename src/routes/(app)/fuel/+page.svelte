<script lang="ts">
  import StatCard from '#dashboard/StatCard.svelte';
  import Fuel from '@lucide/svelte/icons/fuel';
  import DollarSign from '@lucide/svelte/icons/dollar-sign';
  import Route from '@lucide/svelte/icons/route';
  import Gauge from '@lucide/svelte/icons/gauge';
  import type { Vehicle } from '#lib/domain/vehicle';
  import { fuelLogStore } from '#stores/fuel-log.svelte';
  import { chartStore } from '#stores/chart.svelte';
  import { ACCENT } from '#lib/helper/accent-color.helper';
  import { formatCurrency, formatDate, formatMileage, formatFuel } from '#lib/helper/format.helper';
  import { formatFuelTotals } from '#lib/helper/unit.helper';
  import configs from '#stores/config.svelte';
  import { vehicleStore } from '#stores/vehicle.svelte';
  import VehicleTrendChart from '#feature/overview/VehicleTrendChart.svelte';
  import { getLocale } from '#lib/paraglide/runtime.js';
  import FuelLogTab from '#feature/fuel/FuelLogTab.svelte';
  import { Features } from '#lib/helper/feature.helper';
  import FeaturePageShell from '#feature/shared/FeaturePageShell.svelte';
  import {
    feature_fuel_disabled_title,
    feature_fuel_disabled_hint,
    fuel_page_title,
    fuel_page_description,
    fuel_stat_used,
    fuel_stat_spent,
    fuel_stat_avg_mileage,
    fuel_stat_entries,
    widget_fuel_consumption_trend,
    widget_mileage_overview
  } from '#lib/paraglide/messages';

  const fuelLogs = $derived(fuelLogStore.fuelLogs ?? []);
  const totalFuelUsed = $derived(
    formatFuelTotals(
      fuelLogs.map((log) => ({
        fuelAmount: log.fuelAmount,
        fuelType:
          vehicleStore.vehicles?.find((vehicle) => vehicle.id === log.vehicleId)?.fuelType ??
          'petrol'
      })),
      configs
    )
  );
  const totalCost = $derived(fuelLogs.reduce((sum, l) => sum + (l.cost || 0), 0));
  // Mean of each vehicle's distance-weighted average, not of the per-fill values.
  const avgMileage = $derived.by(() => {
    const ids = new Set(fuelLogs.map((l) => l.vehicleId).filter((id): id is string => !!id));
    const averages = (vehicleStore.vehicles ?? [])
      .filter((v) => !!v.id && ids.has(v.id))
      .map((v) => (v as Vehicle & { overallMileage?: number | null }).overallMileage)
      .filter((v): v is number => typeof v === 'number' && v > 0);
    if (averages.length === 0) return 0;
    return averages.reduce((sum, v) => sum + v, 0) / averages.length;
  });
  const totalEntries = $derived(fuelLogs.length);
</script>

<FeaturePageShell
  feature={Features.FUEL_LOG}
  title={fuel_page_title()}
  description={fuel_page_description()}
  disabledTitle={feature_fuel_disabled_title()}
  disabledHint={feature_fuel_disabled_hint()}
>
  {#snippet children(_scope)}
    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <StatCard
        icon={Fuel}
        label={fuel_stat_used()}
        value={totalFuelUsed || '--'}
        color={ACCENT.moss.gradient}
      />
      <StatCard
        icon={DollarSign}
        label={fuel_stat_spent()}
        value={totalCost > 0 ? formatCurrency(totalCost) : '--'}
        color={ACCENT.ochre.gradient}
      />
      <StatCard
        icon={Gauge}
        label={fuel_stat_avg_mileage()}
        value={avgMileage > 0 ? avgMileage.toFixed(1) : '--'}
        color={ACCENT.denim.gradient}
      />
      <StatCard
        icon={Route}
        label={fuel_stat_entries()}
        value={totalEntries}
        color={ACCENT.plum.gradient}
      />
    </div>

    <div class="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <VehicleTrendChart
        series={chartStore.fuelAmountByVehicle}
        title={widget_fuel_consumption_trend()}
        loading={fuelLogStore.processing}
        valueFormatter={(value, series) => formatFuel(value, series.fuelType)}
        xFormatter={(value: Date) => formatDate(value)}
        xAxisFormatter={(value: Date) => value.toLocaleDateString(getLocale(), { month: 'short' })}
      />
      <VehicleTrendChart
        series={chartStore.mileageByVehicle}
        title={widget_mileage_overview()}
        loading={fuelLogStore.processing}
        valueFormatter={(value, series) => formatMileage(value, series.fuelType)}
        xFormatter={(value: Date) =>
          value.toLocaleDateString(getLocale(), {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
          })}
        xAxisFormatter={(value: Date) => value.toLocaleDateString(getLocale(), { month: 'short' })}
      />
    </div>

    <FuelLogTab />
  {/snippet}
</FeaturePageShell>
