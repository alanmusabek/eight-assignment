// Favorites feature (personalized): every logged-in user can star tasks.
//
// state.favorites = { byUser: { [uid]: [taskId, ...] } }
// Only task ids are stored; the task data itself lives once in state.tasks.
// The store saves this slice to localStorage (see app/store.js).
import { createSlice } from "@reduxjs/toolkit";
import { deleteTask } from "../tasks/tasksThunks";

const favoritesSlice = createSlice({
  name: "favorites",
  initialState: { byUser: {} },
  reducers: {
    favoriteToggled(state, action) {
      const { uid, taskId } = action.payload;
      const ids = state.byUser[uid] ?? [];
      state.byUser[uid] = ids.includes(taskId) ? ids.filter((id) => id !== taskId) : [...ids, taskId];
    },
  },
  extraReducers: (builder) => {
    // A deleted task is removed from everyone's favorites.
    builder.addCase(deleteTask.fulfilled, (state, action) => {
      for (const uid of Object.keys(state.byUser)) {
        state.byUser[uid] = state.byUser[uid].filter((id) => id !== action.payload.id);
      }
    });
  },
});

export const { favoriteToggled } = favoritesSlice.actions;
export default favoritesSlice.reducer;
