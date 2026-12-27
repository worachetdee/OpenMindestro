// A single, atomic snapshot suits a small personal text workspace. Compare the
// revision inside the same transaction as the put, including on first launch.
export function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('openmindestro-web', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('workspace')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Close other tabs and reload.'))
  })
}

export function snapshot(db, write) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('workspace', write ? 'readwrite' : 'readonly')
    const store = tx.objectStore('workspace')
    const read = store.get('current')
    let value, failure
    read.onsuccess = () => {
      value = read.result
      if (!write) return
      if (write.revision !== (value?.revision ?? 0)) {
        failure = new Error('Another tab saved a different version. Download this copy before reloading.')
        tx.abort()
        return
      }
      value = { revision: write.revision + 1, notes: write.notes }
      store.put(value, 'current')
    }
    tx.oncomplete = () => resolve(value)
    tx.onabort = () => reject(failure || tx.error || new Error('Storage unavailable'))
  })
}

// Queue saves so slower transactions never overwrite a newer edit.
export function writer(db, revision, status) {
  let pending, running = false
  async function flush() {
    if (running) return
    running = true
    try {
      while (pending) {
        const notes = pending
        pending = null
        revision = (await snapshot(db, { revision, notes })).revision
      }
      status('Saved locally')
    } catch (error) {
      status('Unsaved', error)
    } finally {
      running = false
    }
  }
  return notes => {
    pending = notes
    status('Saving…')
    return flush()
  }
}
