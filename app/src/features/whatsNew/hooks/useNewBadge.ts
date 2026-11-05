import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { isFeatureNew, markFeatureShown, markFeatureUsed, subscribeWhatsNew, type NewFeatureId } from '../storage'

export function useNewBadge(featureId: NewFeatureId) {
  const isNew = useSyncExternalStore(subscribeWhatsNew, () => isFeatureNew(featureId))
  const markUsed = useCallback(() => markFeatureUsed(featureId), [featureId])

  // Os 30 dias contam da primeira vez que a marca aparece na tela, não do lançamento.
  useEffect(() => {
    if (isNew) markFeatureShown(featureId)
  }, [featureId, isNew])

  return { isNew, markUsed }
}
