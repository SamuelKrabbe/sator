import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { isFeatureNew, markFeatureShown, markFeatureUsed, subscribeWhatsNew, type NewFeatureId } from '../storage'

export function useNewBadge(featureId: NewFeatureId) {
  const isNew = useSyncExternalStore(subscribeWhatsNew, () => isFeatureNew(featureId))
  const markUsed = useCallback(() => markFeatureUsed(featureId), [featureId])

  // The 30 days run from the first time the mark is on screen, not from the release.
  useEffect(() => {
    if (isNew) markFeatureShown(featureId)
  }, [featureId, isNew])

  return { isNew, markUsed }
}
