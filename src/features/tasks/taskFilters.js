// Turns the URL search parameters into list filters, and filters into a cache key.

export const DEFAULT_FILTERS = {
  search: "",
  status: "All",
  area: "All",
  priority: "All",
  sort: "due",
  page: 1,
};

// The dashboard and the profile page load every task under this key.
export const ALL_TASKS_KEY = "all";

export function filtersFromParams(searchParams) {
  return {
    search: searchParams.get("search") || DEFAULT_FILTERS.search,
    status: searchParams.get("status") || DEFAULT_FILTERS.status,
    area: searchParams.get("area") || DEFAULT_FILTERS.area,
    priority: searchParams.get("priority") || DEFAULT_FILTERS.priority,
    sort: searchParams.get("sort") || DEFAULT_FILTERS.sort,
    page: Number(searchParams.get("page")) || DEFAULT_FILTERS.page,
  };
}

// One cache entry per filter combination. The search text is trimmed and lower-cased
// (the API does the same), so "Map " and "map" share one entry and one request.
export function toQueryKey({ search, status, area, priority, sort, page }) {
  return JSON.stringify([search.trim().toLowerCase(), status, area, priority, sort, Number(page)]);
}
