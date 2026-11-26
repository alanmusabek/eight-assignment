// Small helpers shared by every feature slice that loads data.
//
// Every request in the store has the same shape:
//   { status: "idle" | "loading" | "succeeded" | "failed", error, requestId, version, fetchedAt }
//
// - requestId: the id of the newest request. An older answer that arrives later is ignored,
//   so a slow, outdated request can never overwrite newer data (stale requests).
// - version:   the slice's cacheVersion when the request started. A mutation or a reconnect
//   increases cacheVersion, which makes all data loaded before it "stale".
// - fetchedAt: when the data arrived. Data is "fresh" for STALE_TIME.

export const STALE_TIME = 30 * 1000;

export const idleRequest = { status: "idle", error: null, requestId: null, version: -1, fetchedAt: 0 };

// Used in createAsyncThunk's `condition`: returning false cancels the thunk before it starts,
// so no request is sent at all (no duplicated or unnecessary API calls).
export function shouldFetch(entry, cacheVersion, force = false) {
  // The same request is already running for the current data version.
  if (entry?.status === "loading" && entry.version === cacheVersion) return false;
  if (force) return true; // "Try again" button
  const fresh =
    entry?.status === "succeeded" && entry.version === cacheVersion && Date.now() - entry.fetchedAt < STALE_TIME;
  return !fresh;
}

// Reducer helpers (they "mutate" the Immer draft).
export function requestStarted(entry, action, cacheVersion) {
  entry.status = "loading";
  entry.error = null;
  entry.requestId = action.meta.requestId;
  entry.version = cacheVersion;
}

// true when the answer belongs to the newest request for this entry.
export function isLatest(entry, action) {
  return Boolean(entry) && entry.requestId === action.meta.requestId;
}

export function requestSucceeded(entry, action) {
  entry.status = "succeeded";
  entry.error = null;
  entry.fetchedAt = action.payload.fetchedAt;
}

export function requestFailed(entry, action) {
  entry.status = "failed";
  entry.error = action.payload ?? { message: action.error.message, notFound: false };
}

// createAsyncThunk only keeps name/message/code/stack of a thrown Error, so the
// "notFound" flag would be lost. We send a plain, serializable object instead (rejectWithValue).
export function toRejectValue(error) {
  return {
    message: error?.message || "Something went wrong. Please try again.",
    notFound: Boolean(error?.notFound),
  };
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Automatic retry for reads: tries again once after a short pause.
// "Not found" is never retried: a missing record does not appear by asking again.
export async function withRetry(request, retries = 1, delay = 400) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await request();
    } catch (error) {
      if (error?.notFound || attempt >= retries) throw error;
      await wait(delay * (attempt + 1));
    }
  }
}
