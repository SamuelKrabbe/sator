import { useSyncExternalStore } from 'react'
import { getInstallSnapshot, subscribeInstall, type InstallSnapshot } from './installPrompt'

export function useInstall(): InstallSnapshot {
  return useSyncExternalStore(subscribeInstall, getInstallSnapshot)
}
