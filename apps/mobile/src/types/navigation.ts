import type { NavigatorScreenParams } from '@react-navigation/native';
import type { Measure } from '../lib/measures';
import type { RoutineDraft } from '../services/routines';
import type { MealType, PhotoPosition } from './database';

export type AuthStackParamList = {
  EasyLogin: undefined;
  Login: { code?: string; prefillEmail?: string; prefillError?: string } | undefined;
  SignUp: { code?: string } | undefined;
  VerifyEmail: { email: string; password?: string };
  ForgotPassword: { email?: string } | undefined;
  PasswordResetSent: { email: string };
  Onboarding: undefined;
};

export type HomeStackParamList = {
  HomeMain: undefined;
  Goals: undefined;
  Messages: undefined;
  CommunityChat: { communityId: string; communityName?: string; communityAvatarUrl?: string | null; /** Es la de quienes tienen plan: el nombre de arriba lleva a su pantalla. */ auto?: boolean };
  Community: undefined;
  CommunityPeople: undefined;
  Subscription: undefined;
  /** Sin parámetros: la charla con mi entrenador. El entrenador pasa el alumno. */
  CoachChat: { clientId: string; name: string | null; avatarUrl?: string | null } | undefined;
  Achievements: undefined;
  Hydration: undefined;
  WaterSettings: undefined;
  TrainerPanel: undefined;
  LegalPermissions: undefined;
  ImageConsentSettings: undefined;
} & SocialStackParamList;

/** Pantallas de personas y entrenamientos: están en Inicio y en Perfil, para volver siempre a donde se estaba. */
export type SocialStackParamList = {
  SocialInbox: undefined;
  FindPeople: { tab?: 'search' | 'contacts' } | undefined;
  People: { kind: 'followers' | 'following' | 'requests' | 'blocked'; userId?: string };
  UserProfile: { userId: string };
  CompareAthletes: { userId: string; name: string };
  /** comment: abrir listo para escribir un comentario. */
  SharedWorkout: { logId: string; comment?: boolean };
  WorkoutCalendar: undefined;
  SessionSummary: { logId: string; edit?: boolean };
  RoutineEditor: RoutineEditorParams;
};

/** Cliente nuevo que eligió Mentoría 1-1 y todavía no fue activado por el
 * entrenador — ver RootNavigator/services/evaluationGate.ts. */
export type MentoriaWaitStackParamList = {
  Waiting: undefined;
  Profile: undefined;
  AccountSettings: undefined;
  Schedule: undefined;
  /** Usar la app gratis o con Pro mientras espera la reunión. */
  Plans: undefined;
};

export type PlansView = 'coach' | 'pro';
/** Límite de la versión gratis que llevó a la pantalla de planes. */
export type PlansReason = 'routines' | 'copy' | 'charts' | 'measurements' | 'photos' | 'nutrition' | 'chat';

type RoutineEditorParams = { workoutId?: string; draft?: RoutineDraft } | undefined;

export type TrainingStackParamList = {
  Program: undefined;
  Explore: undefined;
  ProgramOffer: { id: string; title: string };
  WorkoutDetail: { workoutId: string; dayTitle?: string };
  LiveSession: undefined;
  /** Sin parámetros crea una rutina; `draft` arranca con un entrenamiento ya hecho. */
  RoutineEditor: RoutineEditorParams;
  IntervalSession: { workoutId: string; workoutTitle: string };
  CardioSession: undefined;
  SessionSummary: { logId: string; edit?: boolean };
  CardioLog: {
    activity?: string;
    durationMin?: number;
    /** Sesión del plan que se está registrando. */
    workout?: { id: string; title: string };
    /** Actividad de Strava que se muestra como referencia (solo la ve el alumno). */
    stravaId?: number;
  } | undefined;
};

export type NutritionStackParamList = {
  /** add = abrir el buscador de alimentos al entrar. */
  MealsDay: { add?: boolean } | undefined;
  FoodDetail: {
    mealType: MealType;
    foodId?: string;
    trainerFoodId?: string;
    barcode?: string;
    mealLogId?: string;
    /** create = nuevo alimento en Creados; edit = editar alimento creado */
    entryMode?: 'create' | 'edit';
    initialName?: string;
    /** Calorías dichas por voz, para el plato entero. */
    initialKcal?: number;
    voiceTranscript?: string;
  };
  BarcodeScanner: { mealType: MealType };
  VoiceLog: { mealType: MealType };
  LogMeal: undefined;
};

/** Pestaña Perfil: el perfil, el progreso, la parte social y los ajustes. */
export type ProfileStackParamList = Omit<HomeStackParamList, 'HomeMain'> & ProgressStackParamList & {
  ProfileMain: undefined;
  EditProfile: undefined;
  YearReview: { year: number };
  Settings: undefined;
  AccountSettings: undefined;
  NotificationSettings: undefined;
  WorkoutSettings: undefined;
  PrivacySettings: undefined;
  IntegrationSettings: undefined;
  AppearanceSettings: undefined;
  ExportData: undefined;
};

export type ProgressStackParamList = {
  Dashboard: undefined;
  MeasureDetail: { measure?: Measure } | undefined;
  ProgressPhotos: undefined;
  AddProgressPhotos: undefined;
  ProgressPhotoCompare: { position?: PhotoPosition };
  Measurements: undefined;
  AddMeasurements: undefined;
  Hydration: undefined;
  WaterSettings: undefined;
  Records: undefined;
};

export type MainTabsParamList = {
  HomeTab: NavigatorScreenParams<HomeStackParamList>;
  TrainingTab: NavigatorScreenParams<TrainingStackParamList>;
  AddTab: undefined;
  NutritionTab: NavigatorScreenParams<NutritionStackParamList>;
  ProfileTab: NavigatorScreenParams<ProfileStackParamList>;
};

export type RootStackParamList = {
  Tabs: NavigatorScreenParams<MainTabsParamList>;
  Plans: { view?: PlansView; reason?: PlansReason } | undefined;
};

export type AddMenuAction = 'meal' | 'water' | 'weight' | 'photo' | 'workout';

export type ProgressPhotoParams = { position: PhotoPosition };
