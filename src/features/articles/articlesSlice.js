// Articles feature (public API).
//
// state.articles = {
//   ids, entities   one copy of each article. The list only has title/tags/reactions/views,
//                   the details request adds the body (upsert merges the fields).
//   list            request state of the list + ids + fromCache
//   details         request state per article id + fromCache + notFound
//   cacheVersion    increased when the connection comes back -> refetch fresh data
// }
import { createEntityAdapter, createSlice } from "@reduxjs/toolkit";
import { connectionChanged } from "../network/networkSlice";
import { idleRequest, isLatest, requestFailed, requestStarted, requestSucceeded } from "../shared/requestState";
import { fetchArticleById, fetchArticles } from "./articlesThunks";

export const articlesAdapter = createEntityAdapter();

const initialState = articlesAdapter.getInitialState({
  list: { ...idleRequest, ids: null, fromCache: false },
  details: {},
  cacheVersion: 0,
});

const articlesSlice = createSlice({
  name: "articles",
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchArticles.pending, (state, action) => {
        requestStarted(state.list, action, state.cacheVersion);
      })
      .addCase(fetchArticles.fulfilled, (state, action) => {
        if (!isLatest(state.list, action)) return;
        articlesAdapter.upsertMany(state, action.payload.posts);
        state.list.ids = action.payload.posts.map((post) => post.id);
        state.list.fromCache = action.payload.fromCache;
        requestSucceeded(state.list, action);
      })
      .addCase(fetchArticles.rejected, (state, action) => {
        if (isLatest(state.list, action)) requestFailed(state.list, action);
      })

      .addCase(fetchArticleById.pending, (state, action) => {
        const key = String(action.meta.arg.id);
        state.details[key] ??= { ...idleRequest, notFound: false, fromCache: false };
        requestStarted(state.details[key], action, state.cacheVersion);
      })
      .addCase(fetchArticleById.fulfilled, (state, action) => {
        const entry = state.details[String(action.meta.arg.id)];
        if (!isLatest(entry, action)) return;
        articlesAdapter.upsertOne(state, action.payload.article);
        entry.fromCache = action.payload.fromCache;
        entry.notFound = false;
        requestSucceeded(entry, action);
      })
      .addCase(fetchArticleById.rejected, (state, action) => {
        const entry = state.details[String(action.meta.arg.id)];
        if (!isLatest(entry, action)) return;
        requestFailed(entry, action);
        entry.notFound = Boolean(action.payload?.notFound);
      })

      .addCase(connectionChanged, (state, action) => {
        if (action.payload) state.cacheVersion += 1;
      });
  },
});

export default articlesSlice.reducer;
