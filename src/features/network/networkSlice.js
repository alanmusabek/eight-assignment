import { createSlice } from "@reduxjs/toolkit";

// Online / offline state of the browser. It is global: the NavBar, the "Offline copy" notice
// and the data slices (which refetch after a reconnect) all need it.
const networkSlice = createSlice({
  name: "network",
  initialState: { online: typeof navigator === "undefined" ? true : navigator.onLine },
  reducers: {
    connectionChanged(state, action) {
      state.online = action.payload;
    },
  },
});

export const { connectionChanged } = networkSlice.actions;
export default networkSlice.reducer;

export const selectIsOnline = (state) => state.network.online;
