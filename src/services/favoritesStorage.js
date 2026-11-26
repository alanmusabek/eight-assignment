// Saves the favorites slice in localStorage, so stars survive a page refresh and work offline.
const FAVORITES_KEY = "launchpad.favorites.v1";

export function loadFavorites() {
  try {
    const saved = JSON.parse(localStorage.getItem(FAVORITES_KEY));
    return saved && typeof saved.byUser === "object" ? saved : undefined;
  } catch {
    return undefined; // nothing saved or broken JSON: start empty
  }
}

export function saveFavorites(favorites) {
  try {
    localStorage.setItem(FAVORITES_KEY, JSON.stringify(favorites));
  } catch {
    // Storage full or blocked (private mode): favorites still work until the page closes.
  }
}
