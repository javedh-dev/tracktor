<script lang="ts">
  import type { LayoutProps } from './$types';
  import * as Sidebar from '#ui/sidebar/index.js';
  import AppSidebar from '#layout/AppSidebar.svelte';
  import AppSheet from '#layout/AppSheet.svelte';
  import Notifications from '#layout/Notifications.svelte';
  import FuelLogForm from '#feature/fuel/FuelLogForm.svelte';
  import { Button } from '#ui/button/index.js';
  import { configStore } from '#lib/stores/config.svelte';
  import { vehicleStore } from '#stores/vehicle.svelte';
  import { authStore } from '#stores/auth.svelte';
  import { sheetStore } from '#stores/sheet.svelte';
  import { env } from '#lib/config/env';
  import Fuel from '@lucide/svelte/icons/fuel';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import { demo_banner, fuel_add_title } from '#lib/paraglide/messages';

  let { data, children }: LayoutProps = $props();

  let sidebarOpen = $state(true);

  $effect.pre(() => {
    if (data.rawConfigs) {
      configStore.setConfigs(data.rawConfigs);
    }
    if (data.vehicles) {
      vehicleStore.setVehicles(data.vehicles);
    }
    if (data.user) {
      authStore.user = data.user;
      authStore.isLoggedIn = true;
    }
  });

  let demoMode = env.DEMO_MODE;
</script>

<Sidebar.SidebarProvider bind:open={sidebarOpen}>
  <AppSidebar appVersion={data.appVersion} />
  <Sidebar.SidebarInset>
    <div
      id="app-topbar"
      class="bg-background sticky top-0 z-20 flex flex-wrap items-center gap-2 border-y px-4 py-2"
    >
      <Sidebar.SidebarTrigger />
      {#if demoMode}
        <div
          id="demo-mode-banner"
          class="bg-warning/10 text-warning flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium"
        >
          <TriangleAlert class="size-3.5 shrink-0" />
          <span>{demo_banner()}</span>
        </div>
      {/if}
      <div class="flex flex-1 items-center justify-end gap-2">
        <Notifications />
        {#if configStore.configs.featureFuelLog === true && vehicleStore.vehicles?.length}
          <Button
            variant="ghost"
            size="icon-lg"
            aria-haspopup="dialog"
            aria-label={fuel_add_title()}
            title={fuel_add_title()}
            onclick={() => sheetStore.openSheet(FuelLogForm, fuel_add_title())}
          >
            <Fuel aria-hidden="true" />
          </Button>
        {/if}
      </div>
    </div>
    <div id="app-content" class="mx-auto w-full flex-1 p-4 lg:container lg:p-6">
      {@render children()}
    </div>
  </Sidebar.SidebarInset>
</Sidebar.SidebarProvider>

<AppSheet />
