// Public API (dummyjson.com) reads. The service worker caches these answers (network-first).
import { createAsyncThunk } from "@reduxjs/toolkit";
import { getArticle, getArticles } from "../../services/articlesApi";
import { shouldFetch, toRejectValue, withRetry } from "../shared/requestState";

// LIST.  dispatch(fetchArticles()) / dispatch(fetchArticles({ force: true }))
export const fetchArticles = createAsyncThunk(
  "articles/fetchList",
  async (_arg, { rejectWithValue }) => {
    try {
      const { data, fromCache } = await withRetry(() => getArticles());
      return { posts: data.posts, fromCache, fetchedAt: Date.now() };
    } catch (error) {
      return rejectWithValue(toRejectValue(error));
    }
  },
  {
    condition: (arg, { getState }) => {
      const { list, cacheVersion } = getState().articles;
      return shouldFetch(list, cacheVersion, arg?.force);
    },
  },
);

// DETAILS.  dispatch(fetchArticleById({ id }))
export const fetchArticleById = createAsyncThunk(
  "articles/fetchById",
  async ({ id }, { rejectWithValue }) => {
    try {
      const { data, fromCache } = await withRetry(() => getArticle(id));
      return { article: data, fromCache, fetchedAt: Date.now() };
    } catch (error) {
      return rejectWithValue(toRejectValue(error));
    }
  },
  {
    condition: ({ id, force }, { getState }) => {
      const { details, cacheVersion } = getState().articles;
      return shouldFetch(details[String(id)], cacheVersion, force);
    },
  },
);
