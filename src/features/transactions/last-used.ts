/** Remembers the last account and payment method on this device to speed up quick entries. */
const KEY = 'grana:last-used'

type LastUsed = { accountId?: string; paymentMethod?: string }

export function readLastUsed(): LastUsed {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as LastUsed
  } catch {
    return {}
  }
}

export function writeLastUsed(values: LastUsed) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ ...readLastUsed(), ...values }))
  } catch {
    // Storage unavailable (private mode): just don't remember.
  }
}
