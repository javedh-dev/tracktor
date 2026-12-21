<script lang="ts" generics="TData, TValue">
  import {
    getCoreRowModel,
    getFilteredRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    type ColumnDef,
    type ColumnFiltersState,
    type PaginationState,
    type RowSelectionState,
    type SortingState,
    type Table as TanstackTable,
    type VisibilityState
  } from '@tanstack/table-core';
  import { onMount, type Snippet } from 'svelte';
  import { applyUpdater, getColumnDisplayName, getVisiblePageItems } from '#helper/table.helper';
  import { createSvelteTable, FlexRender } from '#ui/data-table/index.js';
  import * as Table from '#ui/table/index.js';
  import LabelWithIcon from '#appui/LabelWithIcon.svelte';
  import CircleSlash2 from '@lucide/svelte/icons/circle-slash-2';
  import Columns3 from '@lucide/svelte/icons/columns-3';
  import ChevronDownIcon from '@lucide/svelte/icons/chevron-down';
  import ArrowRight from '@lucide/svelte/icons/arrow-right';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import Search from '@lucide/svelte/icons/search';
  import Button from '#ui/button/button.svelte';
  import * as DropdownMenu from '#ui/dropdown-menu';
  import * as Select from '#ui/select';
  import Badge from '#ui/badge/badge.svelte';
  import Input from '#appui/input.svelte';
  import * as m from '#lib/paraglide/messages';

  const PAGE_SIZE_OPTIONS = ['5', '10', '15', '25', '50', '100'];

  type DataTableProps<TData, TValue> = {
    /** Stable identifier used to remember the page size for this table. */
    tableId: string;
    columns: ColumnDef<TData, TValue>[];
    data: TData[];
    /** Replaces the default search+columns row with a caller-supplied toolbar. */
    toolbar?: Snippet<[TanstackTable<TData>]>;
    /** Enables click-to-select rows by returning a stable id per row (e.g. `(r) => r.id`). */
    getRowId?: (row: TData) => string | null | undefined;
    /** Id of the currently selected row; bind to render a details panel outside this component. */
    selectedId?: string | null | undefined;
  };
  let pageSize = $state('10');
  let {
    tableId,
    columns,
    data,
    toolbar,
    getRowId,
    selectedId = $bindable<string | null | undefined>(null)
  }: DataTableProps<TData, TValue> = $props();
  let pagination = $derived<PaginationState>({
    pageIndex: 0,
    pageSize: Number(pageSize)
  });
  let sorting = $state<SortingState>([]);
  let columnFilters = $state<ColumnFiltersState>([]);
  let rowSelection = $state<RowSelectionState>({});
  let columnVisibility = $state<VisibilityState>({});

  const pageSizeStorageKey = $derived(`tracktor:table-page-size:${tableId}`);

  onMount(() => {
    try {
      const savedPageSize = localStorage.getItem(pageSizeStorageKey);
      if (savedPageSize !== null && PAGE_SIZE_OPTIONS.includes(savedPageSize)) {
        pageSize = savedPageSize;
      }
    } catch {
      // Storage may be blocked by the browser.
    }
  });

  function changePageSize(value: string) {
    if (!PAGE_SIZE_OPTIONS.includes(value)) return;
    pageSize = value;

    try {
      localStorage.setItem(pageSizeStorageKey, value);
    } catch {
      // Keep the current selection even if storage is unavailable.
    }
  }

  const table = createSvelteTable({
    get data() {
      return data;
    },
    get columns() {
      return columns;
    },
    state: {
      get pagination() {
        return pagination;
      },
      get sorting() {
        return sorting;
      },
      get columnVisibility() {
        return columnVisibility;
      },
      get rowSelection() {
        return rowSelection;
      },
      get columnFilters() {
        return columnFilters;
      }
    },
    getCoreRowModel: getCoreRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    onPaginationChange: (updater) => (pagination = applyUpdater(updater, pagination)),
    onSortingChange: (updater) => (sorting = applyUpdater(updater, sorting)),
    onColumnFiltersChange: (updater) => (columnFilters = applyUpdater(updater, columnFilters)),
    onColumnVisibilityChange: (updater) =>
      (columnVisibility = applyUpdater(updater, columnVisibility)),
    onRowSelectionChange: (updater) => (rowSelection = applyUpdater(updater, rowSelection))
  });

  const visiblePages = $derived(getVisiblePageItems(table));
</script>

<div id="app-table-container">
  {#if !data}
    <div class="flex h-24 flex-col items-center justify-center">
      <LabelWithIcon icon={CircleSlash2} iconClass="h-4 w-4" label={m.common_no_data_available()} />
    </div>
  {:else}
    {#if toolbar}
      {@render toolbar(table)}
    {:else}
      <div class="mb-4 flex flex-row items-center justify-between gap-2">
        <Input
          placeholder={m.common_search()}
          value={(table.getColumn('notes')?.getFilterValue() as string) ?? ''}
          oninput={(e) => table.getColumn('notes')?.setFilterValue(e.currentTarget.value)}
          onchange={(e) => {
            table.getColumn('notes')?.setFilterValue(e.currentTarget.value);
          }}
          icon={Search}
          class="bg-background/60 h-full max-w-sm"
        />
        <DropdownMenu.Root>
          <DropdownMenu.Trigger>
            {#snippet child({ props })}
              <Button variant="outline" size="sm" {...props}>
                <Columns3 />
                <span class="inline">{m.common_columns()}</span>
                <ChevronDownIcon />
              </Button>
            {/snippet}
          </DropdownMenu.Trigger>
          <DropdownMenu.Content align="center">
            {#each table
              .getAllColumns()
              .filter((col: any) => typeof col.accessorFn !== 'undefined' && col.getCanHide()) as column (column.id)}
              <DropdownMenu.CheckboxItem
                class="capitalize"
                checked={column.getIsVisible()}
                onCheckedChange={(value) => column.toggleVisibility(!!value)}
              >
                {getColumnDisplayName(column)}
              </DropdownMenu.CheckboxItem>
            {/each}
          </DropdownMenu.Content>
        </DropdownMenu.Root>
      </div>
    {/if}
    <div class="rounded-t-md border text-sm">
      <Table.Root>
        <Table.Header>
          {#each table.getHeaderGroups() as headerGroup (headerGroup.id)}
            <Table.Row>
              {#each headerGroup.headers as header (header.id)}
                <Table.Head colspan={header.colSpan}>
                  {#if !header.isPlaceholder}
                    <FlexRender
                      content={header.column.columnDef.header}
                      context={header.getContext()}
                    />
                  {/if}
                </Table.Head>
              {/each}
            </Table.Row>
          {/each}
        </Table.Header>
        <Table.Body class="bg-background/50">
          {#each table.getRowModel().rows as row (row.id)}
            <Table.Row
              data-state={row.getIsSelected() && 'selected'}
              class={getRowId
                ? `cursor-pointer ${getRowId(row.original) === selectedId ? 'bg-muted/60' : ''}`
                : ''}
              onclick={() => {
                if (!getRowId) return;
                const id = getRowId(row.original);
                selectedId = selectedId === id ? null : id;
              }}
            >
              {#each row.getVisibleCells() as cell (cell.id)}
                <Table.Cell>
                  <FlexRender content={cell.column.columnDef.cell} context={cell.getContext()} />
                </Table.Cell>
              {/each}
            </Table.Row>
          {:else}
            <Table.Row class="f">
              <Table.Cell colspan={columns.length} class="h-24">
                <LabelWithIcon
                  icon={CircleSlash2}
                  iconClass="h-4 w-4"
                  style="justify-center"
                  label={m.common_no_records_found()}
                />
              </Table.Cell>
            </Table.Row>
          {/each}
        </Table.Body>
      </Table.Root>
    </div>
    <div class="flex items-center justify-between space-x-2 pt-4">
      <div class="flex flex-row items-center space-x-2">
        <Button
          variant="outline"
          size="icon-sm"
          onclick={() => table.previousPage()}
          disabled={!table.getCanPreviousPage()}
          class="cursor-pointer"
        >
          <ArrowLeft />
        </Button>
        {#each visiblePages as pageItem}
          {#if typeof pageItem === 'number'}
            <Badge
              variant="outline"
              onclick={() => table.setPageIndex(pageItem)}
              class={`hover:bg-primary hover:text-background hidden cursor-pointer lg:inline-block ${
                table.getState().pagination.pageIndex === pageItem
                  ? 'bg-primary text-background'
                  : ''
              }`}
            >
              {pageItem + 1}
            </Badge>
          {:else}
            <span class="hidden px-2 lg:inline-block">...</span>
          {/if}
        {/each}
        <Button
          variant="outline"
          size="icon-sm"
          onclick={() => table.nextPage()}
          disabled={!table.getCanNextPage()}
          class="cursor-pointer"
        >
          <ArrowRight />
        </Button>
      </div>
      <div class="flex flex-row items-center gap-4 text-sm">
        {m.common_rows_per_page()}
        <Select.Root type="single" value={pageSize} onValueChange={changePageSize}>
          <Select.Trigger size="sm">{pageSize}</Select.Trigger>
          <Select.Content>
            {#each PAGE_SIZE_OPTIONS as rowsPerPage, index}
              <Select.Item value={rowsPerPage} id={index.toString()}>
                {rowsPerPage}
              </Select.Item>
            {/each}
          </Select.Content>
        </Select.Root>
      </div>
    </div>
  {/if}
</div>
