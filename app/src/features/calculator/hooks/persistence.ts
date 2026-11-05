import { toaster } from '@/components/ui';
import { claimPersistenceWarning } from '@/lib/sessionStore';
import type { DictKey } from '@/i18n';

type Translate = (key: DictKey, params?: Record<string, string | number>) => string;

/**
 * Aviso, não erro: nada se perdeu ainda. O usuário continua, e a mensagem diz o que fazer
 * antes do reload que lhe custaria o trabalho.
 */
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

/**
 * Mensagem à parte: aqui a perda já aconteceu, então pedir para evitar um reload seria
 * conselho inútil.
 */
export function warnComparisonsDropped(t: Translate): void {
  toaster.create({
    title: t('comparison.recoveryFailedTitle'),
    description: t('comparison.recoveryFailedDescription'),
    type: 'warning',
    duration: 8000,
    closable: true,
  });
}
