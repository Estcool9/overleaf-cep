// The few browser-extension functions that PhiTeX Instant uses, for pages of this site:
// settings in localStorage, its files under /instant/, and messages inside the page.
;(() => {
  const PREFIX = 'instant:'
  const VERSION = '@VERSION@'
  const changed = []
  const heard = []
  const read = key => {
    const value = localStorage.getItem(PREFIX + key)
    return value === null ? undefined : JSON.parse(value)
  }
  const keys = () =>
    Object.keys(localStorage)
      .filter(key => key.startsWith(PREFIX))
      .map(key => key.slice(PREFIX.length))
  const tell = changes => {
    for (const listener of changed) listener(changes, 'local')
  }
  const write = (key, value) => {
    const oldValue = read(key)
    if (value === undefined) localStorage.removeItem(PREFIX + key)
    else localStorage.setItem(PREFIX + key, JSON.stringify(value))
    if (JSON.stringify(oldValue) !== JSON.stringify(value)) {
      tell({ [key]: { oldValue, newValue: value } })
    }
  }
  window.addEventListener('storage', event => {
    if (event.key?.startsWith(PREFIX)) {
      const parse = value => (value === null ? undefined : JSON.parse(value))
      tell({
        [event.key.slice(PREFIX.length)]: {
          oldValue: parse(event.oldValue),
          newValue: parse(event.newValue),
        },
      })
    }
  })

  const local = {
    async get(wanted) {
      const defaults =
        wanted && typeof wanted === 'object' && !Array.isArray(wanted)
          ? wanted
          : {}
      const names =
        wanted == null
          ? keys()
          : typeof wanted === 'string'
            ? [wanted]
            : Array.isArray(wanted)
              ? wanted
              : Object.keys(wanted)
      const found = { ...defaults }
      for (const name of names) {
        const value = read(name)
        if (value !== undefined) found[name] = value
      }
      return found
    },
    async set(values) {
      for (const [key, value] of Object.entries(values)) write(key, value)
    },
    async remove(names) {
      for (const name of [names].flat()) write(name, undefined)
    },
    async clear() {
      for (const name of keys()) write(name, undefined)
    },
  }

  // Nothing is "new" on a first visit, and the folders of the project list are Overleaf's own here.
  if (read('installed') === undefined) {
    localStorage.setItem(PREFIX + 'installed', JSON.stringify(VERSION))
    localStorage.setItem(PREFIX + 'newsSeen', JSON.stringify(VERSION))
  }

  // Its "Not now" is forgotten at each load: no card unless asked for in its settings.
  // The terms are still shown when ⚡ is clicked.
  if (read('tipOff') === undefined) {
    localStorage.setItem(PREFIX + 'tipOff', 'true')
  }

  window.chrome ??= {}
  window.chrome.storage = {
    local,
    onChanged: { addListener: listener => changed.push(listener) },
  }
  window.chrome.runtime = {
    id: 'instant',
    getURL: path => new URL('/instant/' + path, location.origin).href,
    getManifest: () => ({ version: VERSION, version_name: VERSION }),
    onMessage: { addListener: listener => heard.push(listener) },
    sendMessage: message =>
      new Promise(resolve => {
        const waiting = heard
          .map(listener => listener(message, {}, resolve))
          .includes(true)
        if (!waiting) resolve(undefined)
      }),
  }
})()
