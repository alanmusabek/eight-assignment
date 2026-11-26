// Asynchronous task operations. They call the API service (services/service.js) and the
// tasks slice handles their pending / fulfilled / rejected actions in extraReducers.
import { createAsyncThunk } from "@reduxjs/toolkit";
import * as api from "../../services/service";
import { shouldFetch, toRejectValue, withRetry } from "../shared/requestState";
import { ALL_TASKS_KEY, toQueryKey } from "./taskFilters";

// ---------- Reads (cached, deduplicated, retried once) ----------

// 1. LIST: one page of tasks for the given filters.  dispatch(fetchTasks({ filters, force }))
export const fetchTasks = createAsyncThunk(
  "tasks/fetchList",
  async ({ filters }, { rejectWithValue }) => {
    try {
      const result = await withRetry(() => api.getTasks(filters));
      return { ...result, fetchedAt: Date.now() };
    } catch (error) {
      return rejectWithValue(toRejectValue(error));
    }
  },
  {
    // Skip the request when the same page is already loading or still fresh.
    condition: ({ filters, force }, { getState }) => {
      const { queries, cacheVersion } = getState().tasks;
      return shouldFetch(queries[toQueryKey(filters)], cacheVersion, force);
    },
  },
);

// Every task, for the dashboard and the starred tasks on the profile page.
export const fetchAllTasks = createAsyncThunk(
  "tasks/fetchAll",
  async (_arg, { rejectWithValue }) => {
    try {
      const items = await withRetry(() => api.getAllTasks());
      return { items, fetchedAt: Date.now() };
    } catch (error) {
      return rejectWithValue(toRejectValue(error));
    }
  },
  {
    condition: (arg, { getState }) => {
      const { queries, cacheVersion } = getState().tasks;
      return shouldFetch(queries[ALL_TASKS_KEY], cacheVersion, arg?.force);
    },
  },
);

// 2. DETAILS: one task.  dispatch(fetchTaskById({ id, force }))
export const fetchTaskById = createAsyncThunk(
  "tasks/fetchById",
  async ({ id }, { rejectWithValue }) => {
    try {
      const task = await withRetry(() => api.getTask(id));
      return { task, fetchedAt: Date.now() };
    } catch (error) {
      return rejectWithValue(toRejectValue(error));
    }
  },
  {
    condition: ({ id, force }, { getState }) => {
      const { details, cacheVersion } = getState().tasks;
      return shouldFetch(details[String(id)], cacheVersion, force);
    },
  },
);

// ---------- Mutations (never retried automatically: they are not safe to repeat) ----------

function mutation(type, request) {
  return createAsyncThunk(type, async (arg, { rejectWithValue }) => {
    try {
      return await request(arg);
    } catch (error) {
      return rejectWithValue(toRejectValue(error));
    }
  });
}

export const createTask = mutation("tasks/create", (values) => api.createTask(values));
export const updateTask = mutation("tasks/update", ({ id, changes }) => api.updateTask(id, changes));
export const deleteTask = mutation("tasks/delete", async (id) => {
  await api.deleteTask(id);
  return { id: Number(id) };
});
export const resetTasks = mutation("tasks/reset", () => api.resetTasks());

// 3. BUSINESS OPERATION: complete / reopen a task.
// The new status is shown immediately (optimistic update in the pending reducer). If the server
// fails, the rejected reducer puts the previous status back.
export const toggleTaskStatus = createAsyncThunk(
  "tasks/toggleStatus",
  async (id, { getState, rejectWithValue }) => {
    const current = getState().tasks.entities[id];
    // The optimistic update has already flipped the status, so this is the target status.
    try {
      return await api.updateTask(id, { status: current.status });
    } catch (error) {
      return rejectWithValue(toRejectValue(error));
    }
  },
  {
    // Do not start a second change of the same task while one is running.
    condition: (id, { getState }) => {
      const { entities, mutation: running } = getState().tasks;
      return Boolean(entities[id]) && !(running.status === "loading" && running.taskId === Number(id));
    },
  },
);
