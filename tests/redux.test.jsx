import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it } from "vitest";
import App from "../src/App";
import { makeStore } from "../src/app/store";
import tasksReducer from "../src/features/tasks/tasksSlice";
import {
  createTask,
  deleteTask,
  fetchAllTasks,
  fetchTaskById,
  fetchTasks,
  toggleTaskStatus,
} from "../src/features/tasks/tasksThunks";
import { selectDashboardStats, selectTaskById, selectTasksForQuery } from "../src/features/tasks/tasksSelectors";
import { DEFAULT_FILTERS, toQueryKey } from "../src/features/tasks/taskFilters";
import { favoriteToggled } from "../src/features/favorites/favoritesSlice";
import { selectFavoriteTasks } from "../src/features/favorites/favoritesSelectors";
import { connectionChanged } from "../src/features/network/networkSlice";
import { setSimulation } from "../src/services/service";

const firstPageKey = toQueryKey(DEFAULT_FILTERS);

it("loads a page of tasks into normalized state", async () => {
  const store = makeStore();
  await store.dispatch(fetchTasks({ filters: DEFAULT_FILTERS }));

  const { tasks } = store.getState();
  expect(tasks.queries[firstPageKey]).toMatchObject({ status: "succeeded", total: 18, totalPages: 3 });
  expect(tasks.ids).toHaveLength(6);
  expect(selectTasksForQuery(store.getState(), firstPageKey).map((task) => task.id)).toEqual(tasks.queries[firstPageKey].ids);
});

it("does not send a request again while the data is fresh", async () => {
  const store = makeStore();
  await store.dispatch(fetchTasks({ filters: DEFAULT_FILTERS }));
  const second = await store.dispatch(fetchTasks({ filters: DEFAULT_FILTERS }));
  expect(second.meta.condition).toBe(true); // skipped by `condition`, nothing was dispatched

  const forced = await store.dispatch(fetchTasks({ filters: DEFAULT_FILTERS, force: true }));
  expect(forced.type).toBe(fetchTasks.fulfilled.type); // "Try again" always sends a request
});

it("ignores an older request that finishes after a newer one", () => {
  const arg = { id: 1 };
  let state = tasksReducer(undefined, fetchTaskById.pending("old", arg));
  state = tasksReducer(state, fetchTaskById.pending("new", arg));
  state = tasksReducer(state, fetchTaskById.fulfilled({ task: { id: 1, name: "New" }, fetchedAt: 1 }, "new", arg));
  state = tasksReducer(state, fetchTaskById.fulfilled({ task: { id: 1, name: "Old" }, fetchedAt: 2 }, "old", arg));

  expect(state.entities[1].name).toBe("New");
  expect(state.details["1"]).toMatchObject({ status: "succeeded", requestId: "new" });
});

it("stores 'not found' for a missing task", async () => {
  const store = makeStore();
  await store.dispatch(fetchTaskById({ id: 999 }));
  expect(store.getState().tasks.details["999"]).toMatchObject({ status: "failed", notFound: true });
});

it("marks cached data stale after a mutation and on reconnect", async () => {
  const store = makeStore();
  await store.dispatch(fetchAllTasks());
  await store.dispatch(createTask({ name: "Brand new", status: "Planned", area: "Design", priority: "Low", dueDate: "2026-12-01", estimate: 1 }));
  expect(store.getState().tasks.cacheVersion).toBe(1);

  // The "all tasks" entry is stale now, so the next dispatch really loads again.
  const again = await store.dispatch(fetchAllTasks());
  expect(again.type).toBe(fetchAllTasks.fulfilled.type);
  expect(store.getState().tasks.queries.all.total).toBe(19);

  store.dispatch(connectionChanged(true));
  expect(store.getState().tasks.cacheVersion).toBe(2);
});

it("rolls back the optimistic status change when the server fails", async () => {
  const store = makeStore();
  await store.dispatch(fetchTaskById({ id: 2 }));
  expect(selectTaskById(store.getState(), 2).status).toBe("In progress");

  setSimulation({ errorChance: 1 }); // every request fails
  const promise = store.dispatch(toggleTaskStatus(2));
  expect(selectTaskById(store.getState(), 2).status).toBe("Completed"); // shown immediately
  const result = await promise;

  expect(result.type).toBe(toggleTaskStatus.rejected.type);
  expect(selectTaskById(store.getState(), 2).status).toBe("In progress"); // put back
  expect(store.getState().tasks.mutation.status).toBe("failed");
});

it("memoized selectors return the same object until their input changes", async () => {
  const store = makeStore();
  await store.dispatch(fetchAllTasks());

  const first = selectDashboardStats(store.getState(), "All");
  store.dispatch(favoriteToggled({ uid: "u1", taskId: 1 })); // unrelated to tasks
  expect(selectDashboardStats(store.getState(), "All")).toBe(first);
  expect(first.total).toBe(18);
  expect(selectDashboardStats(store.getState(), "Design").total).toBe(6);
});

it("keeps favorites per user, saves them and removes deleted tasks", async () => {
  const store = makeStore();
  await store.dispatch(fetchAllTasks());
  store.dispatch(favoriteToggled({ uid: "u1", taskId: 3 }));
  store.dispatch(favoriteToggled({ uid: "u1", taskId: 4 }));
  store.dispatch(favoriteToggled({ uid: "u2", taskId: 4 }));

  expect(selectFavoriteTasks(store.getState(), "u1").map((task) => task.id)).toEqual([3, 4]);
  expect(JSON.parse(localStorage.getItem("launchpad.favorites.v1")).byUser.u2).toEqual([4]);

  await store.dispatch(deleteTask(4));
  expect(store.getState().favorites.byUser).toEqual({ u1: [3], u2: [] });
  expect(makeStore().getState().favorites.byUser.u1).toEqual([3]); // loaded back after a refresh
});

it("debounces the search box and keeps the search in the URL", async () => {
  const user = userEvent.setup();
  window.location.hash = "/tasks";
  render(<App store={makeStore()} />);
  await screen.findByText(/tasks found/);

  await user.type(screen.getByLabelText("Search tasks"), "wire");
  expect(window.location.hash).not.toContain("search="); // not yet: the user is still typing

  await waitFor(() => expect(window.location.hash).toContain("search=wire"));
  expect(await screen.findByText("Create the first wireframes")).toBeInTheDocument();
  expect(await screen.findByText("1 tasks found")).toBeInTheDocument();
});

it("lets a logged-in user star a task and shows it on the profile", async () => {
  const user = userEvent.setup();
  window.location.hash = "/login";
  render(<App store={makeStore()} />);
  await user.click(await screen.findByRole("button", { name: "Continue with Google" }));
  await screen.findByText("google@example.com");
  expect(await screen.findByText(/No starred tasks yet/)).toBeInTheDocument();

  window.location.hash = "/tasks/3";
  await user.click(await screen.findByRole("button", { name: "☆ Star" }));
  expect(screen.getByRole("button", { name: "★ Starred" })).toBeInTheDocument();

  window.location.hash = "/profile";
  expect(await screen.findByRole("link", { name: "Build the color palette" })).toBeInTheDocument();
});
