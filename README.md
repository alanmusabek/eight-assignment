# Launchpad — Redux Toolkit edition

My seventh assignment (React Router + Firebase Auth + installable PWA task workspace), refactored
so that **all global state and async work go through Redux Toolkit**. TanStack Query was removed.
Every feature from the previous homeworks still works: authentication, protected routes, CRUD,
search with debounce, filters, sorting, pagination (all in the URL), the dashboard, the public-API
articles, PWA installation, service worker caching and offline mode.

**New personalized feature:** logged-in users can **star tasks** (★ on the task page); starred
tasks are listed on the profile and marked on the task cards.

## Run it

1. Copy `.env.example` to `.env.local` and fill in the Firebase values.
2. Commands:

   ```sh
   npm install
   npm run dev       # development (no service worker in dev mode)
   npm test          # 25 tests (Vitest + Testing Library)
   npm run build     # production build in dist/ (creates dist/sw.js)
   npm run preview   # serve dist/ on http://127.0.0.1:4173 — test the PWA here
   ```

**Live:** _add the deployed URL here_ (GitHub Pages serves the built `dist/` folder; the
`.github/workflows/deploy.yml` workflow can build and deploy it once the Firebase keys are added as
repository secrets, and the deployed domain is added to Firebase → Authentication → Authorized
domains).

---

## Redux Toolkit architecture

```text
src/
  app/store.js                 configureStore + 4 feature reducers, favorites persistence
  App.jsx                      <Provider store={store}>
  features/                    REDUX LOGIC (one folder per feature)
    tasks/    tasksSlice.js  tasksThunks.js  tasksSelectors.js  taskFilters.js
    articles/ articlesSlice.js  articlesThunks.js  articlesSelectors.js
    favorites/ favoritesSlice.js  favoritesSelectors.js
    network/  networkSlice.js
    shared/   requestState.js  (request status helpers, freshness, retry)
  services/                    API SERVICES (no Redux inside)
    service.js                 fake task API (localStorage + delay + random errors)
    articlesApi.js             dummyjson.com public API
    auth.js                    Firebase Authentication
    favoritesStorage.js        localStorage for favorites
  hooks/                       CUSTOM HOOKS (useSelector / useDispatch live here)
    useTasks.js  useArticles.js  useFavorites.js  useOnlineStatus.js  useDebounce.js
  components/  pages/          UI (no thunks, no state.* access)
  context/AuthContext.jsx      authentication stays in React Context
```

Pages only call custom hooks (`useTaskList`, `useTask`, `useTaskActions`, `useDashboard`,
`useArticles`, `useFavorites`, …). The hooks use `useSelector` with the selectors below and
`useDispatch` to run the thunks.

### What is in Redux — and what is not

| State | Where | Why |
| --- | --- | --- |
| Tasks, articles (server data + request status) | Redux | shared by many pages, async |
| Favorites per user | Redux (+ localStorage) | personalized, shared by details, list and profile |
| Online / offline | Redux | NavBar, "Offline copy" notice and refetch-on-reconnect use it |
| Logged-in user | **AuthContext** | Firebase already owns the session; Context is enough |
| Search / filters / sort / page | **URL** (`useSearchParams`) | links, refresh and Back must keep them |
| Search box text before debounce, form values, form errors, dashboard area, mobile menu, `actionError` | **local `useState`** | temporary UI state of one component |

### Slices (4)

| Slice | State | Handles |
| --- | --- | --- |
| `tasks` | `ids/entities` (normalized with `createEntityAdapter`), `queries` (list results per filter key), `details` (request per id), `mutation`, `cacheVersion`, `rollback` | all task thunks, `connectionChanged` |
| `articles` | `ids/entities`, `list` request, `details` per id (+ `fromCache`, `notFound`), `cacheVersion` | article thunks, `connectionChanged` |
| `favorites` | `byUser: { [uid]: [taskId] }` | `favoriteToggled`; removes ids on `deleteTask.fulfilled` |
| `network` | `online` | `connectionChanged(true/false)` |

**No duplicated state:** every task exists once in `tasks.entities`. A list page only stores the
ids (`queries[key].ids`), the dashboard uses the ids of the `"all"` query, favorites only store ids.
Updating a task once updates it everywhere.

### Thunks (`createAsyncThunk`)

| Thunk | Kind | Notes |
| --- | --- | --- |
| `fetchTasks({ filters, force })` | **list** | one cache entry per filter combination |
| `fetchAllTasks()` | list | dashboard + starred tasks |
| `fetchTaskById({ id, force })` | **details** | 404 → `notFound: true` |
| `createTask`, `updateTask`, `deleteTask`, `resetTasks` | **mutations** | |
| `toggleTaskStatus(id)` | **business operation** | complete / reopen with an *optimistic update* and rollback on error |
| `fetchArticles()`, `fetchArticleById({ id })` | list + details | public API, `fromCache` from the service worker |

Every thunk's `pending`, `fulfilled` and `rejected` actions are handled in `extraReducers`
(`addCase` for single thunks, `addMatcher(isAnyOf(...))` for groups like "every mutation").

How the requirements are covered:

- **Loading** — `status: "loading"` per request. Spinner when there is nothing to show, a small
  "updating…" when old data is on screen (the previous page stays visible while the next one loads).
- **Errors** — thunks use `rejectWithValue({ message, notFound })`, so the error stays
  serializable and keeps the `notFound` flag. Pages show the message with **Try again**.
- **Empty results** — "No tasks found" with **Clear filters**; "No starred tasks yet" on the profile.
- **Retries** — reads are retried once automatically (`withRetry`, never for 404); **Try again**
  dispatches the thunk with `force: true`. Mutations are never retried automatically (not safe).
- **Stale requests** — each request entry stores the `requestId` of the newest request. A late
  answer from an older request is ignored in `fulfilled`/`rejected` (`isLatest`). Each filter
  combination and each id has its own entry, so an answer can never show on the wrong page.
- **No unnecessary requests** — the thunk's `condition` cancels it before it starts when the
  same data is already loading or still fresh (30 s), e.g. going back to a list page or opening
  a task twice. The search key is trimmed/lower-cased, so `"Map "` and `"map"` share one request.
- **Refresh after mutations** — every successful mutation increases `tasks.cacheVersion`. All data
  loaded before is now stale, and the hooks that show task data depend on `cacheVersion`, so the
  list, details and dashboard reload what is on screen. The changed task is also written into
  `entities` immediately.
- **Reconnect** — `connectionChanged(true)` increases `cacheVersion` in `tasks` and `articles`,
  so visible data is reloaded when the internet comes back.

### Selectors

| Selector | Memoized | Used for |
| --- | --- | --- |
| `selectTaskById`, `selectTaskEntities` | (adapter) | details page, form |
| `selectTaskQuery`, `selectTaskDetailsRequest`, `selectIsSavingTask`, `selectTasksCacheVersion` | — | request state |
| `selectTasksForQuery(state, key)` | ✅ `createSelector` | ids → task objects for one list page |
| `selectDashboardStats(state, area)` | ✅ `createSelector` | totals, %, overdue, hours, breakdowns, next up |
| `selectFavoriteIds(state, uid)` | — | is a task starred |
| `selectFavoriteTasks(state, uid)` | ✅ `createSelector` | starred tasks on the profile |
| `selectArticleList`, `selectArticleById`, … | ✅ / adapter | articles pages |
| `selectIsOnline` | — | NavBar, CachedNotice |

Memoized selectors return the **same array/object** until their inputs change, so `useSelector`
does not re-render components for unrelated actions (tested in `tests/redux.test.jsx`).

### Debounce + URL

The search box keeps what you type in local state; `useDebounce` (350 ms) pushes it to the URL
only after you stop typing (with `replace`, so Back is not filled with one entry per letter).
When the URL changes from outside (Back, Clear filters) the box is updated. Filters, sorting and
pagination are still read from the URL with `filtersFromParams`.

---

## PWA (unchanged from assignment 7)

| File | Purpose |
| --- | --- |
| `public/manifest.json`, `public/icons/` | installable app (name, icons, `display: "standalone"`) |
| `src/sw.js` + `vite.config.js` plugin | service worker with the built file list and a version per build |
| `public/offline.html` | offline page with **Retry connection** |
| `src/components/UpdateBanner.jsx` | registers the SW, "New version available → Update now" |
| `src/components/CachedNotice.jsx` | "Offline copy: you are viewing saved data" |

| Requests | Strategy |
| --- | --- |
| Page loads | app shell from cache → network → `offline.html` |
| Built JS / CSS | shell cache → network |
| Images, icons, Google Fonts | cache-first (`launchpad-static`, 60 entries) |
| Public API (`dummyjson.com`) | network-first (`launchpad-api`, 30 entries), adds `X-From-Cache` |
| POST, Firebase Auth, tokens | never cached |

Tasks are stored in `localStorage`, so the task workspace (and the favorites) work offline.
Redux thunks are plain promises, so they also run while offline — no special setting is needed
(TanStack Query needed `networkMode: "always"` for this).

## Routes

| Route | Page | Access |
| --- | --- | --- |
| `/` | Home | public |
| `/about` | About | public |
| `/tasks` | Tasks list (search, filters, sort, pagination) | public |
| `/tasks/:id` | Task details | public (actions and ★ need login) |
| `/tasks/new`, `/tasks/:id/edit` | Create / edit form | **logged in** |
| `/dashboard` | Dashboard | public |
| `/articles`, `/articles/:id` | Public API list + details (offline-cached) | public |
| `/login`, `/signup` | Authentication | public |
| `/profile` | Email, UID, starred tasks, logout | **logged in** |
| `*` | 404 | public |

## Tests

`npm test` runs 25 tests: the earlier app, auth and PWA tests (each test gets a fresh store from
`makeStore()`), plus `tests/redux.test.jsx`: normalized list loading, request deduplication with
`condition`, ignoring stale responses, 404 state, invalidation after a mutation / reconnect,
optimistic toggle rollback, memoized selector stability, favorites persistence, debounced search
and starring a task.
