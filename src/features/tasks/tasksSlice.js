// Tasks feature: the task records and the state of every request about them.
//
// state.tasks = {
//   ids, entities   one normalized copy of each task (createEntityAdapter), shared by the
//                   list, the details page, the dashboard and the starred tasks: no duplicates
//   queries         list results by filter key: { ids, total, page, totalPages, ...request }
//   details         details request state by task id: { notFound, ...request }
//   mutation        the running create / update / delete / reset / toggle: { status, error, taskId }
//   cacheVersion    increased after every successful change -> all loaded data becomes stale
//   rollback        previous status of each running optimistic toggle, by requestId
// }
import { createEntityAdapter, createSlice, isAnyOf } from "@reduxjs/toolkit";
import { connectionChanged } from "../network/networkSlice";
import {
  idleRequest,
  isLatest,
  requestFailed,
  requestStarted,
  requestSucceeded,
} from "../shared/requestState";
import { ALL_TASKS_KEY, toQueryKey } from "./taskFilters";
import {
  createTask,
  deleteTask,
  fetchAllTasks,
  fetchTaskById,
  fetchTasks,
  resetTasks,
  toggleTaskStatus,
  updateTask,
} from "./tasksThunks";

export const tasksAdapter = createEntityAdapter();

const MAX_CACHED_QUERIES = 20;

const initialState = tasksAdapter.getInitialState({
  queries: {},
  details: {},
  mutation: { status: "idle", error: null, taskId: null },
  cacheVersion: 0,
  rollback: {},
});

const mutations = [createTask, updateTask, deleteTask, resetTasks, toggleTaskStatus];

const queryKeyOf = (action) =>
  action.type.startsWith(fetchAllTasks.typePrefix) ? ALL_TASKS_KEY : toQueryKey(action.meta.arg.filters);

const detailsKeyOf = (action) => String(action.meta.arg.id);

function taskIdOf(action) {
  const arg = action.meta.arg;
  if (typeof arg === "number" || typeof arg === "string") return Number(arg); // delete, toggle
  if (arg && "id" in arg) return Number(arg.id); // update
  return null; // create, reset
}

// Keeps the list cache small: forgets the oldest filter combinations.
function pruneQueries(state, keepKey) {
  const keys = Object.keys(state.queries).filter((key) => key !== keepKey && key !== ALL_TASKS_KEY);
  if (keys.length < MAX_CACHED_QUERIES) return;
  keys
    .filter((key) => state.queries[key].status !== "loading")
    .sort((a, b) => state.queries[a].fetchedAt - state.queries[b].fetchedAt)
    .slice(0, keys.length - MAX_CACHED_QUERIES + 1)
    .forEach((key) => delete state.queries[key]);
}

const tasksSlice = createSlice({
  name: "tasks",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    // ---------- details ----------
    builder
      .addCase(fetchTaskById.pending, (state, action) => {
        const key = detailsKeyOf(action);
        state.details[key] ??= { ...idleRequest, notFound: false };
        requestStarted(state.details[key], action, state.cacheVersion);
      })
      .addCase(fetchTaskById.fulfilled, (state, action) => {
        const entry = state.details[detailsKeyOf(action)];
        if (!isLatest(entry, action)) return; // an older request finished late: ignore it
        tasksAdapter.upsertOne(state, action.payload.task);
        entry.notFound = false;
        requestSucceeded(entry, action);
      })
      .addCase(fetchTaskById.rejected, (state, action) => {
        const entry = state.details[detailsKeyOf(action)];
        if (!isLatest(entry, action)) return;
        requestFailed(entry, action);
        entry.notFound = Boolean(action.payload?.notFound);
        if (entry.notFound) tasksAdapter.removeOne(state, Number(action.meta.arg.id));
      });

    // ---------- single mutations ----------
    builder
      // Optimistic update: remember the old status and show the new one right away...
      .addCase(toggleTaskStatus.pending, (state, action) => {
        const task = state.entities[action.meta.arg];
        state.rollback[action.meta.requestId] = task.status;
        task.status = task.status === "Completed" ? "Planned" : "Completed";
      })
      // ...the server agreed: forget the old status...
      .addCase(toggleTaskStatus.fulfilled, (state, action) => {
        delete state.rollback[action.meta.requestId];
      })
      // ...or the server failed: put the old status back.
      .addCase(toggleTaskStatus.rejected, (state, action) => {
        const task = state.entities[action.meta.arg];
        if (task) task.status = state.rollback[action.meta.requestId];
        delete state.rollback[action.meta.requestId];
      })
      .addCase(deleteTask.fulfilled, (state, action) => {
        tasksAdapter.removeOne(state, action.payload.id);
        delete state.details[String(action.payload.id)];
      })
      // Back online: reload what is on screen.
      .addCase(connectionChanged, (state, action) => {
        if (action.payload) state.cacheVersion += 1;
      });

    // ---------- list + "all tasks" (same logic, different key) ----------
    builder
      .addMatcher(isAnyOf(fetchTasks.pending, fetchAllTasks.pending), (state, action) => {
        const key = queryKeyOf(action);
        state.queries[key] ??= { ...idleRequest, ids: null, total: 0, page: 1, totalPages: 1 };
        requestStarted(state.queries[key], action, state.cacheVersion);
      })
      .addMatcher(isAnyOf(fetchTasks.fulfilled, fetchAllTasks.fulfilled), (state, action) => {
        const key = queryKeyOf(action);
        const entry = state.queries[key];
        if (!isLatest(entry, action)) return;

        if (key === ALL_TASKS_KEY) {
          // The full list: also forgets tasks that do not exist any more.
          tasksAdapter.setAll(state, action.payload.items);
          entry.total = action.payload.items.length;
        } else {
          tasksAdapter.upsertMany(state, action.payload.items);
          entry.total = action.payload.total;
          entry.page = action.payload.page;
          entry.totalPages = action.payload.totalPages;
        }
        entry.ids = action.payload.items.map((task) => task.id);
        requestSucceeded(entry, action);
        pruneQueries(state, key);
      })
      .addMatcher(isAnyOf(fetchTasks.rejected, fetchAllTasks.rejected), (state, action) => {
        const entry = state.queries[queryKeyOf(action)];
        if (isLatest(entry, action)) requestFailed(entry, action); // old data (ids) is kept
      });

    // ---------- every mutation ----------
    builder
      .addMatcher(isAnyOf(createTask.fulfilled, updateTask.fulfilled, toggleTaskStatus.fulfilled), (state, action) => {
        tasksAdapter.upsertOne(state, action.payload);
      })
      .addMatcher(isAnyOf(...mutations.map((thunk) => thunk.pending)), (state, action) => {
        state.mutation = { status: "loading", error: null, taskId: taskIdOf(action) };
      })
      // After any change, everything loaded before is stale. Pages that show task data
      // depend on cacheVersion, so they refetch what they display (refresh affected data).
      .addMatcher(isAnyOf(...mutations.map((thunk) => thunk.fulfilled)), (state) => {
        state.mutation = { status: "idle", error: null, taskId: null };
        state.cacheVersion += 1;
      })
      .addMatcher(isAnyOf(...mutations.map((thunk) => thunk.rejected)), (state, action) => {
        state.mutation = {
          status: "failed",
          error: action.payload ?? { message: action.error.message },
          taskId: taskIdOf(action),
        };
      });
  },
});

export default tasksSlice.reducer;
