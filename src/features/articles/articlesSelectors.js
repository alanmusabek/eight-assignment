import { createSelector } from "@reduxjs/toolkit";
import { articlesAdapter } from "./articlesSlice";

const EMPTY = [];

export const { selectById: selectArticleById, selectEntities: selectArticleEntities } =
  articlesAdapter.getSelectors((state) => state.articles);

export const selectArticlesListRequest = (state) => state.articles.list;
export const selectArticleDetailsRequest = (state, id) => state.articles.details[String(id)];
export const selectArticlesCacheVersion = (state) => state.articles.cacheVersion;

// MEMOIZED: the articles of the list, in the API's order.
export const selectArticleList = createSelector(
  [selectArticleEntities, (state) => state.articles.list.ids ?? EMPTY],
  (entities, ids) => ids.map((id) => entities[id]).filter(Boolean),
);
