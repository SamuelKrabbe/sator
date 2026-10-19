import { CHANGELOG } from './changelog'

export type NewFeatureId = 'history' | 'plantTarget'

export const NEW_FEATURE_IDS: readonly NewFeatureId[] = ['history', 'plantTarget']
export const NEW_FEATURE_TTL_MS = 30 * 24 * 60 * 60 * 1000

const SEEN_KEY = 'whatsNewSeen'
const FEATURES_KEY = 'newFeatures'
const LEGAL_KEY = 'legalAcceptance'

interface FeatureRecord {
  firstShownAt: number
  used: boolean
}

type FeatureRecords = Partial<Record<NewFeatureId, FeatureRecord>>

const listeners = new Set<() => void>()

// The account trigger, its panel and the badges all read the same two keys.
export function subscribeWhatsNew(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

function notify(): void {
  listeners.forEach((listener) => listener())
}

function readFeatures(): FeatureRecords {
  const raw = localStorage.getItem(FEATURES_KEY)
  if (raw === null) return {}
  try {
    const parsed: unknown = JSON.parse(raw)
    return typeof parsed === 'object' && parsed !== null ? (parsed as FeatureRecords) : {}
  } catch (error) {
    console.warn('Could not read which features are new; starting the list again:', error)
    return {}
  }
}

function writeFeature(id: NewFeatureId, record: FeatureRecord): void {
  try {
    const features = readFeatures()
    features[id] = record
    localStorage.setItem(FEATURES_KEY, JSON.stringify(features))
  } catch (error) {
    console.warn('Could not remember a new feature:', error)
    return
  }
  notify()
}

// The terms gate sits in front of the whole app, so by the time any screen mounts every
// seller has accepted them. Only the launch before that, which this runs in, can still
// tell a seller who never saw the old app from one who did.
export function settleFirstRun(): void {
  try {
    if (localStorage.getItem(SEEN_KEY) !== null) return
    if (localStorage.getItem(LEGAL_KEY) !== null) return
    localStorage.setItem(SEEN_KEY, CHANGELOG[0].id)
    const features: FeatureRecords = {}
    for (const id of NEW_FEATURE_IDS) features[id] = { firstShownAt: Date.now(), used: true }
    localStorage.setItem(FEATURES_KEY, JSON.stringify(features))
  } catch (error) {
    console.warn('Could not settle what is new for this seller:', error)
  }
}

export function isUnseen(newestId: string): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) !== newestId
  } catch (error) {
    console.warn('Could not tell whether there is news; showing none:', error)
    return false
  }
}

export function writeSeen(id: string): void {
  try {
    localStorage.setItem(SEEN_KEY, id)
  } catch (error) {
    console.warn('Could not remember that the news was read:', error)
    return
  }
  notify()
}

export function isFeatureNew(id: NewFeatureId, now: number = Date.now()): boolean {
  try {
    const record = readFeatures()[id]
    if (!record) return true
    return !record.used && now - record.firstShownAt < NEW_FEATURE_TTL_MS
  } catch (error) {
    console.warn('Could not tell whether a feature is new; showing none:', error)
    return false
  }
}

// Only the first call counts: the 30 days run from when the seller first saw the mark.
export function markFeatureShown(id: NewFeatureId, now: number = Date.now()): void {
  try {
    if (readFeatures()[id]) return
  } catch (error) {
    console.warn('Could not remember a new feature:', error)
    return
  }
  writeFeature(id, { firstShownAt: now, used: false })
}

export function markFeatureUsed(id: NewFeatureId, now: number = Date.now()): void {
  let firstShownAt = now
  try {
    firstShownAt = readFeatures()[id]?.firstShownAt ?? now
  } catch (error) {
    console.warn('Could not remember a new feature:', error)
    return
  }
  writeFeature(id, { firstShownAt, used: true })
}
