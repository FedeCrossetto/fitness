import { create } from 'zustand';
import { InteractionManager } from 'react-native';
import { todayISO } from '../lib/dates';

export type ToastKind = 'success' | 'error' | 'info';

export interface ToastData {
  id: number;
  kind: ToastKind;
  message: string;
}

interface UiState {
  addMenuVisible: boolean;
  toast: ToastData | null;
  /** Fecha activa en el strip del home (YYYY-MM-DD, hora local). */
  activeDate: string;
  /** true mientras se muestra el overlay de "trofeo del día" recién ganado. */
  celebrateTrophy: boolean;
  /** Cuántas metas tenía el día que se acaba de completar (para el texto). */
  celebrateGoalCount: number;

  openAddMenu: () => void;
  closeAddMenu: () => void;
  showToast: (kind: ToastKind, message: string) => void;
  hideToast: () => void;
  setActiveDate: (date: string) => void;
  resetActiveDate: () => void;
  triggerTrophyCelebration: (goalCount: number) => void;
  dismissTrophyCelebration: () => void;
}

let toastSeq = 0;
let toastTimer: ReturnType<typeof setTimeout> | null = null;
/** Fecha (YYYY-MM-DD) cuyo trofeo ya se festejó — evita repetir el overlay el
 * mismo día. Muchas pantallas resincronizan metas al enfocarse/volver de
 * background, y sin esto cualquiera de ellas podría relanzar la celebración. */
let celebratedDate: string | null = null;

export const useUiStore = create<UiState>((set) => ({
  addMenuVisible: false,
  toast: null,
  activeDate: todayISO(),
  celebrateTrophy: false,
  celebrateGoalCount: 0,

  openAddMenu: () => set({ addMenuVisible: true }),
  closeAddMenu: () => set({ addMenuVisible: false }),

  showToast: (kind, message) => {
    if (toastTimer) clearTimeout(toastTimer);
    toastSeq += 1;
    set({ toast: { id: toastSeq, kind, message } });
    toastTimer = setTimeout(() => set({ toast: null }), 3000);
  },

  hideToast: () => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: null });
  },

  setActiveDate: (date) => set({ activeDate: date }),
  resetActiveDate: () => set({ activeDate: todayISO() }),

  // Se difiere al siguiente tick libre en vez de mostrarse en el acto: si la
  // meta se completa justo cuando otra pantalla-modal se está cerrando (ej.
  // "Registrar comida" haciendo goBack()), abrir este overlay (un <Modal/>
  // nativo) en el mismo tick que esa transición choca dos presentaciones
  // nativas a la vez — en iOS eso puede colgar o cerrar la app sin error en
  // JS. Mismo problema que resuelve afterSheetDismiss() en fotos de progreso.
  triggerTrophyCelebration: (goalCount) => {
    // Una sola celebración por día: sin este guard, cualquier resincronización
    // de metas (al enfocar una pantalla, al volver de background, etc.) podría
    // relanzar el overlay una y otra vez.
    const today = todayISO();
    if (celebratedDate === today) return;
    celebratedDate = today;

    // Se difiere al siguiente tick libre en vez de mostrarse en el acto: si la
    // meta se completa justo cuando otra pantalla-modal se está cerrando (ej.
    // "Registrar comida" haciendo goBack()), abrir este overlay (un <Modal/>
    // nativo) en el mismo tick que esa transición choca dos presentaciones
    // nativas a la vez — en iOS eso puede colgar o cerrar la app sin error en
    // JS. Mismo problema que resuelve afterSheetDismiss() en fotos de progreso.
    InteractionManager.runAfterInteractions(() => {
      setTimeout(() => set({ celebrateTrophy: true, celebrateGoalCount: goalCount }), 300);
    });
  },
  dismissTrophyCelebration: () => set({ celebrateTrophy: false }),
}));
