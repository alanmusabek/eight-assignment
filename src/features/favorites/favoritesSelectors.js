import { createSelector } from "@reduxjs/toolkit";
import { selectTaskEntities } from "../tasks/tasksSelectors";

const EMPTY = [];

export const selectFavoriteIds = (state, uid) => (uid && state.favorites.byUser[uid]) || EMPTY;

// MEMOIZED: the starred tasks of one user (only tasks that still exist).
export const selectFavoriteTasks = createSelector(
  [selectTaskEntities, selectFavoriteIds],
  (entities, ids) => ids.map((id) => entities[id]).filter(Boolean),
);
