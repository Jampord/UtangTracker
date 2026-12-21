const SAVED_CACHES = ['pages-v1', 'static-v1'];
const WAIT_MS = 2000;

function askWorkerToClear(worker: ServiceWorker): Promise<void> {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(resolve, WAIT_MS);
    channel.port1.onmessage = () => {
      clearTimeout(timer);
      resolve();
    };
    worker.postMessage({ type: 'clear' }, [channel.port2]);
  });
}

/** Deletes the pages and files the service worker saved, so the next person on this phone can't read them. Never throws. */
export async function clearSavedPages(): Promise<void> {
  try {
    const worker = 'serviceWorker' in navigator ? (await navigator.serviceWorker.getRegistration())?.active : null;
    if (worker) await askWorkerToClear(worker);
    if (typeof caches !== 'undefined') await Promise.all(SAVED_CACHES.map((name) => caches.delete(name)));
  } catch {
    // Signing in or out must still go ahead.
  }
}
