import { privacyVersion } from './site.ts'

const key = 'checker.privacyVersion'

export function hasConsent() {
  try {
    return localStorage.getItem(key) === privacyVersion
  } catch {
    return false
  }
}

export function rememberConsent() {
  try {
    localStorage.setItem(key, privacyVersion)
  } catch {
    // Browsers with storage disabled must ask again on the next check.
  }
}

export function forgetConsent() {
  try {
    localStorage.removeItem(key)
    return true
  } catch {
    return false
  }
}

// Privacy opens in a separate tab. Also sync pages restored from the back/forward cache.
export function onConsentChange(sync: () => void) {
  window.addEventListener('storage', (e) => {
    if (e.key === key || e.key === null) sync()
  })
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) sync()
  })
}
