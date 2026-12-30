import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  filterFns,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  type Column,
  type ColumnDef,
  type RowData,
  type Table
} from '@tanstack/svelte-table';

export const appTableFeatures = tableFeatures({
  columnFilteringFeature,
  columnVisibilityFeature,
  rowPaginationFeature,
  rowSelectionFeature,
  rowSortingFeature,
  filteredRowModel: createFilteredRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortedRowModel: createSortedRowModel(),
  filterFns,
  sortFns
});

export type AppColumnDef<TData extends RowData> = ColumnDef<typeof appTableFeatures, TData>;
export type AppTableInstance<TData extends RowData> = Table<typeof appTableFeatures, TData>;

export type VisiblePageItem = number | 'ellipsis-start' | 'ellipsis-end';

export function getVisiblePageItems<TData extends RowData>(
  table: AppTableInstance<TData>,
  maxVisiblePages = 7
): VisiblePageItem[] {
  const totalPages = table.getPageCount();
  const currentPage = table.atoms.pagination.get().pageIndex;

  if (totalPages <= maxVisiblePages) {
    return Array.from({ length: totalPages }, (_, index) => index);
  }

  const pages: VisiblePageItem[] = [0];
  const rangeStart = Math.max(1, currentPage - 1);
  const rangeEnd = Math.min(totalPages - 2, currentPage + 2);

  if (rangeStart > 1) {
    pages.push('ellipsis-start');
  }

  for (let page = rangeStart; page <= rangeEnd; page += 1) {
    pages.push(page);
  }

  if (rangeEnd < totalPages - 2) {
    pages.push('ellipsis-end');
  }

  pages.push(totalPages - 1);

  return pages;
}

export function getColumnDisplayName<TData extends RowData>(
  column: Column<typeof appTableFeatures, TData, unknown>
): string {
  const headerContent = column.columnDef.header;

  if (typeof headerContent !== 'function') {
    return column.id;
  }

  try {
    const result = headerContent({} as never);

    if (result && typeof result === 'object' && 'props' in result) {
      return ((result as { props?: { label?: string } }).props?.label || column.id) as string;
    }
  } catch {
    return column.id;
  }

  return column.id;
}
