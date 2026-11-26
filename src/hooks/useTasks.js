// Custom hooks between the UI and Redux. Pages call these hooks; they never dispatch
// thunks or read state.tasks themselves. Each read hook:
//   1. reads its data with useSelector (through reusable selectors),
//   2. dispatches the thunk in an effect (the thunk's `condition` skips fresh or running requests),
//   3. runs again when cacheVersion changes (after a mutation or a reconnect) -> refreshed data.
import { useCallback, useEffect, useMemo, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  createTask,
  deleteTask,
  fetchAllTasks,
  fetchTaskById,
  fetchTasks,
  resetTasks,
  toggleTaskStatus,
  updateTask,
} from "../features/tasks/tasksThunks";
import {
  selectDashboardStats,
  selectIsSavingTask,
  selectTaskById,
  selectTaskDetailsRequest,
  selectTaskQuery,
  selectTasksCacheVersion,
  selectTasksForQuery,
} from "../features/tasks/tasksSelectors";
import { ALL_TASKS_KEY, toQueryKey } from "../features/tasks/taskFilters";

// Turns a request entry into what the pages need.
function requestInfo(entry, hasData) {
  const failed = entry?.status === "failed";
  return {
    isPending: !hasData && !failed, // nothing to show yet
    isFetching: entry?.status === "loading" || !entry,
    error: failed ? entry.error : null,
  };
}

// LIST: one page of tasks for the filters from the URL.
export function useTaskList(filters) {
  const dispatch = useDispatch();
  const key = toQueryKey(filters);
  const version = useSelector(selectTasksCacheVersion);
  const query = useSelector((state) => selectTaskQuery(state, key));
  const items = useSelector((state) => selectTasksForQuery(state, key));

  useEffect(() => {
    dispatch(fetchTasks({ filters }));
  }, [dispatch, key, version]); // eslint-disable-line react-hooks/exhaustive-deps -- key describes filters

  const current = useMemo(
    () => (query?.ids ? { items, total: query.total, page: query.page, totalPages: query.totalPages } : null),
    [items, query],
  );

  // Keep showing the previous page while a new filter combination loads (no empty flash).
  const previous = useRef(null);
  if (current) previous.current = current;
  const data = current ?? previous.current;

  const refetch = useCallback(() => dispatch(fetchTasks({ filters, force: true })), [dispatch, key]); // eslint-disable-line react-hooks/exhaustive-deps

  return { data, refetch, ...requestInfo(query, Boolean(data)), isFetching: query?.status === "loading" || !current };
}

// ALL TASKS: used by the dashboard and the starred tasks on the profile page.
export function useAllTasks() {
  const dispatch = useDispatch();
  const version = useSelector(selectTasksCacheVersion);
  const query = useSelector((state) => selectTaskQuery(state, ALL_TASKS_KEY));

  useEffect(() => {
    dispatch(fetchAllTasks());
  }, [dispatch, version]);

  const refetch = useCallback(() => dispatch(fetchAllTasks({ force: true })), [dispatch]);
  return { refetch, ...requestInfo(query, Boolean(query?.ids)) };
}

// Dashboard numbers for one area (memoized selector).
export function useDashboard(area) {
  const request = useAllTasks();
  const stats = useSelector((state) => selectDashboardStats(state, area));
  return { ...request, stats };
}

// DETAILS: one task. A task that was already loaded by the list is shown immediately
// (same record in the store) while fresh details load in the background.
export function useTask(id, enabled = true) {
  const dispatch = useDispatch();
  const version = useSelector(selectTasksCacheVersion);
  const request = useSelector((state) => selectTaskDetailsRequest(state, id));
  const task = useSelector((state) => (enabled ? selectTaskById(state, id) : undefined));

  useEffect(() => {
    if (enabled) dispatch(fetchTaskById({ id }));
  }, [dispatch, id, enabled, version]);

  const refetch = useCallback(() => dispatch(fetchTaskById({ id, force: true })), [dispatch, id]);
  const info = requestInfo(request, Boolean(task));
  // If we still have the task, a failed background refresh is not shown as an error.
  return { data: task, refetch, ...info, error: task ? null : info.error, isPending: enabled && info.isPending };
}

// MUTATIONS. Each function returns a promise: resolves with the result, rejects with
// { message, notFound } (unwrap), so the page can show the error next to the button.
export function useTaskActions() {
  const dispatch = useDispatch();
  const saving = useSelector(selectIsSavingTask);

  const actions = useMemo(
    () => ({
      createTask: (values) => dispatch(createTask(values)).unwrap(),
      updateTask: (id, changes) => dispatch(updateTask({ id, changes })).unwrap(),
      deleteTask: (id) => dispatch(deleteTask(id)).unwrap(),
      resetTasks: () => dispatch(resetTasks()).unwrap(),
      toggleStatus: (id) => dispatch(toggleTaskStatus(Number(id))).unwrap(),
    }),
    [dispatch],
  );

  return { ...actions, saving };
}
