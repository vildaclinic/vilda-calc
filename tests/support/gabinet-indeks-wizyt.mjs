// Run inside the browser with frame.evaluate(). Observing a missing cache must not create one.
export async function readStoredRecentVisitIndex(userId = window.VildaVault.getCurrentUser().userId) {
  const name = 'vilda_recent_visits_v1_' + userId;
  if (!(await indexedDB.databases()).some(db => db.name === name)) return undefined;
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
    request.onupgradeneeded = () => { request.transaction.abort(); };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction('meta', 'readonly');
      const request = tx.objectStore('meta').get('recent-visit-index-v1');
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally { db.close(); }
}
