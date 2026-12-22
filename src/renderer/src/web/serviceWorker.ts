// Registers the service worker that vite-plugin-pwa generates for the web build (see
// vite.web.config.ts): it makes the page installable and keeps it working offline. Updates
// follow the plain service worker lifecycle: a new version downloads in the background and takes
// over once every window of the app is closed, so nothing here asks the user to reload.

export function registerServiceWorker(): void {
  // The dev server has no service worker; only the built site does.
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  navigator.serviceWorker
    .register('sw.js')
    // Ask the browser not to evict the cached SoundFont (32 MB) when storage runs low; Safari in
    // particular clears site data that isn't persisted. Browsers may decline; that's fine.
    .then(() => navigator.storage?.persist?.())
    .catch((err) => console.warn('Could not register the service worker:', err))
}
