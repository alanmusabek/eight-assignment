import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { connectionChanged, selectIsOnline } from "../features/network/networkSlice";

// true when the browser is online, false when offline (from the Redux store).
export function useOnlineStatus() {
  return useSelector(selectIsOnline);
}

// Mounted once (RootLayout): copies the browser's online/offline events into the store.
// Coming back online increases cacheVersion in the data slices, so visible data is refetched.
export function useNetworkListener() {
  const dispatch = useDispatch();

  useEffect(() => {
    const goOnline = () => dispatch(connectionChanged(true));
    const goOffline = () => dispatch(connectionChanged(false));
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, [dispatch]);
}
