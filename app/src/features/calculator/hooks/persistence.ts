import { toaster } from '@/components/ui';
import { claimPersistenceWarning } from '@/lib/sessionStore';
import type { DictKey } from '@/i18n';

type Translate = (key: DictKey, params?: Record<string, string | number>) => string;

// Warning, not error: nothing is lost yet. The user keeps working, and the
// message says what to do before the reload that would cost them the work.
export function warnPersistenceFailed(t: Translate): void {
  if (!claimPersistenceWarning()) return;
  toaster.create({
    title: t('common.storageFailedTitle'),
    description: t('common.storageFailedDescription'),
    type: 'warning',
    duration: 8000,
    closable: true,
  });
}

// A separate message: here the loss already happened, so telling the user to
// avoid a reload would be pointless advice.
export function warnComparisonsDropped(t: Translate): void {
  toaster.create({
    title: t('comparison.recoveryFailedTitle'),
    description: t('comparison.recoveryFailedDescription'),
    type: 'warning',
    duration: 8000,
    closable: true,
  });
}
