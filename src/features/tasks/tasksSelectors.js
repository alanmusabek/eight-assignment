// Reusable selectors for the tasks feature. Components never read state.tasks directly.
import { createSelector } from "@reduxjs/toolkit";
import { AREAS, PRIORITIES, STATUSES } from "../../services/settings";
import { tasksAdapter } from "./tasksSlice";
import { ALL_TASKS_KEY } from "./taskFilters";

const EMPTY = [];

// Plain selectors (from the entity adapter and the request state)
export const {
  selectById: selectTaskById,
  selectEntities: selectTaskEntities,
} = tasksAdapter.getSelectors((state) => state.tasks);

export const selectTaskQuery = (state, key) => state.tasks.queries[key];
export const selectTaskDetailsRequest = (state, id) => state.tasks.details[String(id)];
export const selectTasksCacheVersion = (state) => state.tasks.cacheVersion;
export const selectTaskMutation = (state) => state.tasks.mutation;
export const selectIsSavingTask = (state) => state.tasks.mutation.status === "loading";

const selectQueryIds = (state, key) => state.tasks.queries[key]?.ids ?? EMPTY;

// MEMOIZED 1: the task objects of one cached list page, in the server's order.
// Returns the same array until the ids or the task records change, so the list does not
// re-render for unrelated state changes.
export const selectTasksForQuery = createSelector(
  [selectTaskEntities, selectQueryIds],
  (entities, ids) => ids.map((id) => entities[id]).filter(Boolean),
);

export const selectAllTasks = (state) => selectTasksForQuery(state, ALL_TASKS_KEY);

// MEMOIZED 2: dashboard statistics for one work area ("All" = every area).
// Recalculated only when the tasks or the area change.
export const selectDashboardStats = createSelector(
  [selectAllTasks, (state, area) => area],
  (allTasks, area) => {
    const tasks = area === "All" ? allTasks : allTasks.filter((task) => task.area === area);
    const today = new Date().toISOString().slice(0, 10);
    const open = tasks.filter((task) => task.status !== "Completed");
    const completed = tasks.length - open.length;
    const countBy = (field, values) =>
      values.map((value) => ({ label: value, count: tasks.filter((task) => task[field] === value).length }));

    return {
      total: tasks.length,
      completedPercent: tasks.length ? Math.round((completed / tasks.length) * 100) : 0,
      open: open.length,
      overdue: open.filter((task) => task.dueDate < today).length,
      hours: tasks.reduce((sum, task) => sum + task.estimate, 0),
      upcoming: [...open].sort((a, b) => a.dueDate.localeCompare(b.dueDate)).slice(0, 5),
      byStatus: countBy("status", STATUSES),
      byPriority: countBy("priority", PRIORITIES),
      byArea: countBy("area", AREAS),
    };
  },
);
