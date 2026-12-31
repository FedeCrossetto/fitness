import { createNavigationContainerRef } from '@react-navigation/native';
import type { HomeStackParamList, RootStackParamList } from '../types/navigation';

export const navigationRef = createNavigationContainerRef();

type NavFn = (name: string, params: object, options: { pop: boolean }) => void;

/** Con la app recién abierta hay que esperar al logo y a la carga: insiste hasta 12 segundos. */
function retryNavigate(fn: () => void, attempt = 0): void {
  if (navigationRef.isReady()) {
    fn();
  } else if (attempt < 40) {
    setTimeout(() => retryNavigate(fn, attempt + 1), 300);
  }
}

/** Abre una pantalla de una pestaña, esté donde esté el usuario (Nutrición va por encima de las pestañas). */
function openInTab(tab: 'HomeTab' | 'TrainingTab' | 'ProfileTab', screen: string, params?: object): void {
  retryNavigate(() =>
    (navigationRef.navigate as unknown as NavFn)('Tabs', { screen: tab, params: { screen, params, initial: false } }, { pop: true }),
  );
}

/** Muestra los planes por encima de la app. */
export function openPlans(params?: RootStackParamList['Plans']): void {
  retryNavigate(() => (navigationRef.navigate as unknown as NavFn)('Plans', params ?? {}, { pop: true }));
}

/** Vuelve de la pantalla de planes a donde se estaba. */
export function closePlans(): void {
  const route = navigationRef.isReady() ? (navigationRef.getCurrentRoute() as { name: string } | undefined) : undefined;
  if (route?.name === 'Plans' && navigationRef.canGoBack()) navigationRef.goBack();
}

export const navigateToCoachChat = (client?: HomeStackParamList['CoachChat']): void => openInTab('HomeTab', 'CoachChat', client);
export const navigateToCommunityChat = (group: HomeStackParamList['CommunityChat']): void => openInTab('HomeTab', 'CommunityChat', group);
export const navigateToTraining = (): void => openInTab('TrainingTab', 'Program');
export const navigateToSubscription = (): void => openInTab('HomeTab', 'Subscription');
export const navigateToAchievements = (): void => openInTab('ProfileTab', 'Achievements');
export const navigateToProgress = (): void => openInTab('ProfileTab', 'Dashboard');
export const navigateToHydration = (): void => openInTab('HomeTab', 'Hydration');
export const navigateToSocial = (): void => openInTab('ProfileTab', 'SocialInbox');
