// The Redux store. Every feature slice is registered here.
import { combineReducers, configureStore } from "@reduxjs/toolkit";
import tasksReducer from "../features/tasks/tasksSlice";
import articlesReducer from "../features/articles/articlesSlice";
import favoritesReducer from "../features/favorites/favoritesSlice";
import networkReducer from "../features/network/networkSlice";
import { loadFavorites, saveFavorites } from "../services/favoritesStorage";

const rootReducer = combineReducers({
  tasks: tasksReducer,
  articles: articlesReducer,
  favorites: favoritesReducer,
  network: networkReducer,
});

// A function, so tests can create a fresh, empty store for every test.
export function makeStore() {
  const favorites = loadFavorites();
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: favorites ? { favorites } : undefined,
    // configureStore adds redux-thunk and, in development, the immutability and
    // serializability checks plus Redux DevTools support.
  });

  // Save favorites whenever that slice changes (Immer gives a new object only on changes).
  let lastFavorites = store.getState().favorites;
  store.subscribe(() => {
    const { favorites: current } = store.getState();
    if (current !== lastFavorites) {
      lastFavorites = current;
      saveFavorites(current);
    }
  });

  return store;
}

export const store = makeStore();
