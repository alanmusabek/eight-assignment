import { useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useAuth } from "../context/AuthContext";
import { favoriteToggled } from "../features/favorites/favoritesSlice";
import { selectFavoriteIds, selectFavoriteTasks } from "../features/favorites/favoritesSelectors";
import { useAllTasks } from "./useTasks";

// Stars of the logged-in user. Guests have no favorites (canStar = false).
export function useFavorites() {
  const { user } = useAuth();
  const uid = user?.uid;
  const dispatch = useDispatch();
  const ids = useSelector((state) => selectFavoriteIds(state, uid));

  const isStarred = useCallback((taskId) => ids.includes(Number(taskId)), [ids]);
  const toggleStar = useCallback(
    (taskId) => {
      if (uid) dispatch(favoriteToggled({ uid, taskId: Number(taskId) }));
    },
    [dispatch, uid],
  );

  return { ids, isStarred, toggleStar, canStar: Boolean(uid) };
}

// The starred tasks with their data (loads all tasks once, then uses the cache).
export function useFavoriteTasks() {
  const { user } = useAuth();
  const request = useAllTasks();
  const tasks = useSelector((state) => selectFavoriteTasks(state, user?.uid));
  return { ...request, tasks };
}
