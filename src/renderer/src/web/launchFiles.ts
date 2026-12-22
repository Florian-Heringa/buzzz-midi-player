// Files the operating system opens the installed web app with (the manifest's file_handlers,
// desktop Chrome and Edge only). The browser hands them over through window.launchQueue, possibly
// before the app has subscribed, so they wait here. Matches the host API's takeLaunchFile (the
// file the app started with, once) and onOpenFile (files opened while it runs).

/** How long takeLaunchFile waits for the browser to deliver a launch file. */
const LAUNCH_WAIT_MS = 300

export interface LaunchFiles<T> {
  /** Called for each file the app is launched with. */
  push(file: Promise<T>): void
  /** The file the app started with, once; null if there was none. */
  take(): Promise<T | null>
  /** Files opened later; any waiting file not claimed by take() is delivered right away. */
  subscribe(listener: (file: T) => void): () => void
}

export function createLaunchFiles<T>(waitMs = LAUNCH_WAIT_MS): LaunchFiles<T> {
  const waiting: Promise<T>[] = []
  const listeners = new Set<(file: T) => void>()
  let taken = false

  const deliver = (file: Promise<T>): void => {
    file.then(
      (value) => listeners.forEach((listener) => listener(value)),
      (err) => console.warn('Could not open the launched file:', err)
    )
  }

  // A file that arrives while a take() is waiting goes to that take().
  let resolveTake: ((file: Promise<T>) => void) | null = null

  return {
    push(file) {
      if (resolveTake) {
        resolveTake(file)
        resolveTake = null
      } else if (listeners.size > 0 && taken) {
        deliver(file)
      } else {
        waiting.push(file)
      }
    },

    async take() {
      if (taken) return null
      taken = true
      // Kept in a box: resolving a promise with a promise would adopt (and await) the inner one.
      const first =
        waiting.length > 0
          ? { file: waiting.shift()! }
          : await new Promise<{ file: Promise<T> } | null>((resolve) => {
              resolveTake = (file) => resolve({ file })
              setTimeout(() => {
                if (resolveTake) {
                  resolveTake = null
                  resolve(null)
                }
              }, waitMs)
            })
      // Anything else that came in meanwhile goes to the listeners.
      if (listeners.size > 0) waiting.splice(0).forEach(deliver)
      if (!first) return null
      return first.file.catch((err: unknown) => {
        console.warn('Could not open the launched file:', err)
        return null
      })
    },

    subscribe(listener) {
      listeners.add(listener)
      if (taken) waiting.splice(0).forEach(deliver)
      return () => listeners.delete(listener)
    }
  }
}
