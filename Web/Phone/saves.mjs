// Slot data always comes from the game's own serializer. Never store downloaded code or credentials.
const SLOT_NAMES = new Set(['auto', 'last-choice', 'quick', 'manual-1', 'manual-2', 'manual-3'])
const MAX_BYTES = 8 * 1024 * 1024
const MAX_FILE = Math.ceil(MAX_BYTES / 3) * 4 + 1024

function slotName(name) {
  if (!SLOT_NAMES.has(name)) throw new Error('Unknown save slot')
  return name
}

function checkBytes(data) {
  if (!(data instanceof Uint8Array) || !data.length || data.length > MAX_BYTES)
    throw new Error('Save must contain 1 byte to 8 MiB of game data')
}

function encode(data) {
  let binary = ''
  for (let i = 0; i < data.length; i += 16384) {
    binary += String.fromCharCode(...data.subarray(i, i + 16384))
  }
  return btoa(binary)
}

async function checksum(data) {
  const digest = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(digest), x => x.toString(16).padStart(2, '0')).join('')
}

export async function exportFile(data, format) {
  checkBytes(data)
  const bytes = data.slice()
  const item = { format, version: 1, byteLength: bytes.length,
    sha256: await checksum(bytes), data: encode(bytes) }
  return new Blob([JSON.stringify(item)], { type: 'application/json' })
}

export async function readFile(file, format) {
  if (!file || !file.size || file.size > MAX_FILE) throw new Error('Backup is empty or too large')
  let item, data
  try {
    item = JSON.parse(await file.text())
    if (item?.format !== format || item.version !== 1 || typeof item.data !== 'string')
      throw new Error()
    data = Uint8Array.from(atob(item.data), c => c.charCodeAt(0))
    checkBytes(data)
  } catch {
    throw new Error('Choose a compatible Glass Harbor backup')
  }
  if (item.byteLength !== data.length || item.sha256 !== await checksum(data))
    throw new Error('Backup is damaged. Existing progress is unchanged.')
  return data
}

// Invoke on a deliberate player gesture. Refusal is normal and never prevents play.
export async function requestPersistence(storage = navigator.storage) {
  try {
    if (await storage?.persisted?.()) return true
    return Boolean(await storage?.persist?.())
  } catch { return false }
}

export class SaveBank {
  constructor(validate, format = 'glass-harbor-game') {
    if (typeof validate !== 'function') throw new Error('A save validator is required')
    this.validate = validate
    this.format = format
    this.db = null
    this.queue = Promise.resolve()
  }
  open() {
    if (this.db) return this.db
    this.db = new Promise((resolve, reject) => {
      const req = indexedDB.open(this.format + '-slots', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('saves')
      req.onsuccess = () => {
        const db = req.result
        db.onversionchange = () => { db.close(); this.db = null }
        resolve(db)
      }
      req.onerror = () => reject(req.error)
      req.onblocked = () => reject(new Error('Close other Glass Harbor tabs to update storage'))
    }).catch(error => { this.db = null; throw error })
    return this.db
  }
  async read(name, previous = false) {
    const key = (previous ? 'prior-' : '') + slotName(name)
    await this.queue
    const db = await this.open()
    const value = await new Promise((resolve, reject) => {
      const tx = db.transaction('saves', 'readonly')
      const req = tx.objectStore('saves').get(key)
      tx.oncomplete = () => resolve(req.result)
      tx.onabort = () => reject(tx.error)
    })
    if (value === undefined) return null
    checkBytes(value)
    if (!await this.validate(value)) throw new Error('Save is incompatible with this build')
    return value
  }
  write(name, data, keepPrevious = false) {
    slotName(name)
    checkBytes(data)
    // Copy now. A view into linear memory can become invalid on heap growth.
    const bytes = data.slice()
    const write = this.queue.then(async () => {
      if (!await this.validate(bytes)) throw new Error('Invalid save. Existing progress is unchanged.')
      const db = await this.open()
      await new Promise((resolve, reject) => {
        const tx = db.transaction('saves', 'readwrite')
        const store = tx.objectStore('saves')
        if (keepPrevious) {
          const old = store.get(name)
          old.onsuccess = () => {
            if (old.result !== undefined) store.put(old.result, 'prior-' + name)
          }
        }
        store.put(bytes, name)
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error || new Error('Save aborted'))
      })
    })
    this.queue = write.catch(() => {})
    return write
  }
  async exportSlot(name) {
    const data = await this.read(name)
    if (!data) throw new Error('This slot is empty')
    return exportFile(data, this.format)
  }
  async importSlot(name, file, confirmReplace) {
    slotName(name)
    const data = await readFile(file, this.format)
    if (!await this.validate(data)) throw new Error('This backup is incompatible with the game')
    if (!await confirmReplace(name)) return false
    await this.write(name, data, true)
    return true
  }
}
