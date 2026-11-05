import { useEffect, useRef, useState } from 'react';
import { type ComparisonEntry } from '@/features/calculator';
import { normalizeForm, sameForm } from '../utils/formState';
import { useLanguage } from '@/i18n';
import { writeSession } from '@/lib/sessionStore';
import { warnComparisonsDropped, warnPersistenceFailed } from './persistence';

const COMPARISONS_STORAGE_KEY = 'spv-calculator-comparisons';

/**
 * Um produto contra outro: um terceiro card não cabe num veredito, então a adição
 * é bloqueada em vez de descartar a mais antiga em silêncio.
 */
export const MAX_COMPARISONS = 2;

// Leitor seguro para arrays: espalhar um valor parseado sobre um fallback serve
// para objetos e não para arrays.
const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

interface StoredArray<T> {
  entries: T[];
  /** Entradas guardadas mas ilegíveis: um descarte silencioso que o usuário precisa saber. */
  dropped: number;
}

function readArrayFromStorage<T>(key: string): StoredArray<T> {
  try {
    const raw = sessionStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!Array.isArray(parsed)) return { entries: [], dropped: raw ? 1 : 0 };
    // Campos checados por tipo, não contados: 'form' in e aceita form: null, e o card
    // lê direto através dele.
    const entries = parsed.filter(
      (e): e is T =>
        isObject(e) &&
        typeof e.id === 'string' &&
        isObject(e.form) &&
        isObject(e.result),
    );
    return { entries, dropped: parsed.length - entries.length };
  } catch {
    return { entries: [], dropped: 1 };
  }
}

export type AddResult = 'added' | 'full' | 'duplicate';

function isSameCalculation(a: ComparisonEntry, b: ComparisonEntry): boolean {
  if (a.cultivarName !== b.cultivarName || a.standardName !== b.standardName) return false;
  return sameForm(a.form, b.form);
}

/**
 * Separado para /comparison não montar useStandards nem useCultivars. O estado é por
 * instância: duas cópias montadas dessincronizam, então eleve-o se um dia precisar.
 */
export function useComparisons() {
  const { t } = useLanguage();
  const [stored] = useState(() => readArrayFromStorage<ComparisonEntry>(COMPARISONS_STORAGE_KEY));
  const [comparisons, setComparisons] = useState<ComparisonEntry[]>(
    () => stored.entries.slice(0, MAX_COMPARISONS).map((e) => ({ ...e, form: normalizeForm(e.form) })),
  );
  // Avisado uma vez por montagem, não por sessão: quem reabre a página e a encontra
  // vazia de novo merece a mesma explicação.
  const hasReportedDrop = useRef(false);

  useEffect(() => {
    if (stored.dropped === 0 || hasReportedDrop.current) return;
    hasReportedDrop.current = true;
    warnComparisonsDropped(t);
  }, [stored.dropped, t]);

  useEffect(() => {
    if (!writeSession(COMPARISONS_STORAGE_KEY, comparisons)) warnPersistenceFailed(t);
  }, [comparisons, t]);

  // Diz por que a adição foi recusada, para quem chama exibir a mensagem certa em vez
  // de reportar um sucesso que não aconteceu.
  const addComparison = (entry: ComparisonEntry): AddResult => {
    if (comparisons.length >= MAX_COMPARISONS) return 'full';
    // Um par idêntico gera um veredito de 0% e duas linhas indistinguíveis; recusar é
    // melhor que renderizar isso.
    if (comparisons.some((held) => isSameCalculation(held, entry))) return 'duplicate';
    setComparisons((prev) => (prev.length >= MAX_COMPARISONS ? prev : [...prev, entry]));
    return 'added';
  };

  const removeComparison = (id: string) => {
    setComparisons((prev) => prev.filter((entry) => entry.id !== id));
  };

  // Devolve ao lugar antigo o que um desfazer removeu. Protegido como addComparison:
  // o usuário pode ter adicionado outra entrada antes de tocar em desfazer.
  const insertComparison = (entry: ComparisonEntry, index: number) => {
    setComparisons((prev) => {
      if (prev.length >= MAX_COMPARISONS || prev.some((held) => held.id === entry.id)) return prev;
      const next = [...prev];
      next.splice(Math.min(index, next.length), 0, entry);
      return next;
    });
  };

  // Para um par aberto do histórico: troca o conjunto inteiro, seja o que for que ele tinha.
  const replaceComparisons = (entries: ComparisonEntry[]) => {
    setComparisons(entries.slice(0, MAX_COMPARISONS));
  };

  return {
    comparisons,
    isComparisonFull: comparisons.length >= MAX_COMPARISONS,
    addComparison,
    removeComparison,
    insertComparison,
    replaceComparisons,
  };
}
