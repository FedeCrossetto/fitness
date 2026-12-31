import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import type { NativeStackNavigationOptions } from '@react-navigation/native-stack';
import type {
  AuthStackParamList,
  HomeStackParamList,
  MentoriaWaitStackParamList,
  NutritionStackParamList,
  ProfileStackParamList,
  TrainingStackParamList,
} from '../types/navigation';
import { authColors } from '../screens/auth/authScreenTheme';
import { useTheme } from '../theme';
import { ErrorBoundary } from '../components/common';

import { LoginScreen } from '../screens/auth/LoginScreen';
import { SignUpScreen } from '../screens/auth/SignUpScreen';
import { VerifyEmailScreen } from '../screens/auth/VerifyEmailScreen';
import { ForgotPasswordScreen } from '../screens/auth/ForgotPasswordScreen';
import { PasswordResetSentScreen } from '../screens/auth/PasswordResetSentScreen';
import { EasyLoginScreen } from '../screens/auth/EasyLoginScreen';

import { HomeScreen } from '../screens/home/HomeScreen';
import { GoalsScreen } from '../screens/goals/GoalsScreen';
import { ProfileScreen } from '../screens/profile/ProfileScreen';
import { ExploreScreen } from '../screens/explore/ExploreScreen';
import { ProgramOfferScreen } from '../screens/explore/ProgramOfferScreen';
import { CommunityChatScreen } from '../screens/community/CommunityChatScreen';
import { CommunityPeopleScreen } from '../screens/community/CommunityPeopleScreen';
import { CommunityScreen } from '../screens/community/CommunityScreen';
import { MessagesScreen } from '../screens/messages/MessagesScreen';
import { SubscriptionScreen } from '../screens/subscription/SubscriptionScreen';
import { WaitPlansScreen } from '../screens/plans/PlansScreen';
import { MentoriaWaitingScreen, WaitScheduleScreen } from '../screens/evaluation/MentoriaWaitingScreen';
import { MentoriaWaitProfileScreen } from '../screens/evaluation/MentoriaWaitProfileScreen';
import { CoachChatScreen } from '../screens/coach/CoachChatScreen';
import { AchievementsScreen } from '../screens/achievements/AchievementsScreen';
import { HydrationScreen } from '../screens/progress/HydrationScreen';
import { TrainerPanelScreen } from '../screens/trainer/TrainerPanelScreen';
import { LegalPermissionsScreen } from '../screens/profile/LegalPermissionsScreen';
import { ImageConsentSettingsScreen } from '../screens/profile/ImageConsentSettingsScreen';

import { ProgramScreen } from '../screens/training/ProgramScreen';
import { WorkoutDetailScreen } from '../screens/training/WorkoutDetailScreen';
import { LiveSessionScreen } from '../screens/training/LiveSessionScreen';
import { IntervalSessionScreen } from '../screens/training/IntervalSessionScreen';
import { CardioSessionScreen } from '../screens/training/CardioSessionScreen';
import { SessionSummaryScreen } from '../screens/training/SessionSummaryScreen';
import { RoutineEditorScreen } from '../screens/training/RoutineEditorScreen';
import { CardioLogScreen } from '../screens/training/CardioLogScreen';

import { MealsDayScreen } from '../screens/nutrition/MealsDayScreen';
import { FoodDetailScreen } from '../screens/nutrition/FoodDetailScreen';
import { BarcodeScannerScreen } from '../screens/nutrition/BarcodeScannerScreen';
import { LogMealScreen } from '../screens/nutrition/LogMealScreen';
import { VoiceLogScreen } from '../screens/nutrition/VoiceLogScreen';

import { StatisticsScreen } from '../screens/progress/StatisticsScreen';
import { MeasureDetailScreen } from '../screens/progress/MeasureDetailScreen';
import { RecordsScreen } from '../screens/progress/RecordsScreen';
import { ProgressPhotosScreen } from '../screens/progress/ProgressPhotosScreen';
import { AddProgressPhotosScreen } from '../screens/progress/AddProgressPhotosScreen';
import { ProgressPhotoCompareScreen } from '../screens/progress/ProgressPhotoCompareScreen';
import { AddMeasurementsScreen } from '../screens/progress/AddMeasurementsScreen';
import { MeasurementsScreen } from '../screens/progress/MeasurementsScreen';
import { SocialInboxScreen } from '../screens/social/SocialInboxScreen';
import { FindPeopleScreen } from '../screens/social/FindPeopleScreen';
import { PeopleScreen } from '../screens/social/PeopleScreen';
import { UserProfileScreen } from '../screens/social/UserProfileScreen';
import { CompareAthletesScreen } from '../screens/social/CompareAthletesScreen';
import { SharedWorkoutScreen } from '../screens/social/SharedWorkoutScreen';
import { WorkoutCalendarScreen } from '../screens/social/WorkoutCalendarScreen';
import { YearReviewScreen } from '../screens/social/YearReviewScreen';
import { EditProfileScreen } from '../screens/profile/EditProfileScreen';
import { SettingsScreen } from '../screens/settings/SettingsScreen';
import { AccountSettingsScreen } from '../screens/settings/AccountSettingsScreen';
import { WaterSettingsScreen } from '../screens/settings/WaterSettingsScreen';
import { NotificationSettingsScreen } from '../screens/settings/NotificationSettingsScreen';
import { WorkoutSettingsScreen } from '../screens/settings/WorkoutSettingsScreen';
import { PrivacySettingsScreen } from '../screens/settings/PrivacySettingsScreen';
import { IntegrationSettingsScreen } from '../screens/settings/IntegrationSettingsScreen';
import { AppearanceSettingsScreen } from '../screens/settings/AppearanceSettingsScreen';
import { ExportDataScreen } from '../screens/settings/ExportDataScreen';

function useStackOptions(): NativeStackNavigationOptions {
  const { colors } = useTheme();
  return {
    headerShown: false,
    gestureEnabled: true,
    contentStyle: { backgroundColor: colors.background },
  };
}

const Auth = createNativeStackNavigator<AuthStackParamList>();
export function AuthStack({ first }: { first: 'EasyLogin' | 'Login' | 'SignUp' }): React.JSX.Element {
  return (
    <Auth.Navigator
      initialRouteName={first}
      screenOptions={{
        headerShown: false,
        gestureEnabled: true,
        contentStyle: { backgroundColor: authColors.background },
      }}
    >
      <Auth.Screen name="EasyLogin" component={EasyLoginScreen} />
      <Auth.Screen name="Login" component={LoginScreen} />
      <Auth.Screen name="SignUp" component={SignUpScreen} />
      <Auth.Screen name="VerifyEmail" component={VerifyEmailScreen} />
      <Auth.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
      <Auth.Screen name="PasswordResetSent" component={PasswordResetSentScreen} />
    </Auth.Navigator>
  );
}

const Home = createNativeStackNavigator<HomeStackParamList>();
export function HomeStack(): React.JSX.Element {
  const defaultOptions = useStackOptions();
  return (
    <ErrorBoundary>
    <Home.Navigator screenOptions={defaultOptions}>
      <Home.Screen name="HomeMain" component={HomeScreen} />
      <Home.Screen name="Goals" component={GoalsScreen} />
      <Home.Screen name="Messages" component={MessagesScreen} />
      <Home.Screen name="CommunityChat" component={CommunityChatScreen} />
      <Home.Screen name="Community" component={CommunityScreen} />
      <Home.Screen name="CommunityPeople" component={CommunityPeopleScreen} />
      <Home.Screen name="Subscription" component={SubscriptionScreen} />
      <Home.Screen name="CoachChat" component={CoachChatScreen} getId={({ params }) => params?.clientId ?? 'coach'} />
      <Home.Screen name="Achievements" component={AchievementsScreen} />
      <Home.Screen name="Hydration" component={HydrationScreen} />
      <Home.Screen name="WaterSettings" component={WaterSettingsScreen} />
      <Home.Screen name="TrainerPanel" component={TrainerPanelScreen} />
      <Home.Screen name="LegalPermissions" component={LegalPermissionsScreen} />
      <Home.Screen name="ImageConsentSettings" component={ImageConsentSettingsScreen} />
      <Home.Screen name="SocialInbox" component={SocialInboxScreen} />
      <Home.Screen name="FindPeople" component={FindPeopleScreen} />
      <Home.Screen name="People" component={PeopleScreen} />
      <Home.Screen name="UserProfile" component={UserProfileScreen} />
      <Home.Screen name="CompareAthletes" component={CompareAthletesScreen} />
      <Home.Screen name="SharedWorkout" component={SharedWorkoutScreen} />
      <Home.Screen name="WorkoutCalendar" component={WorkoutCalendarScreen} />
      <Home.Screen name="SessionSummary" component={SessionSummaryScreen} />
      <Home.Screen name="RoutineEditor" component={RoutineEditorScreen} />
    </Home.Navigator>
    </ErrorBoundary>
  );
}

const Training = createNativeStackNavigator<TrainingStackParamList>();
export function TrainingStack(): React.JSX.Element {
  const defaultOptions = useStackOptions();
  return (
    <ErrorBoundary>
    <Training.Navigator screenOptions={defaultOptions}>
      <Training.Screen name="Program" component={ProgramScreen} />
      <Training.Screen name="Explore" component={ExploreScreen} />
      <Training.Screen name="ProgramOffer" component={ProgramOfferScreen} />
      <Training.Screen name="WorkoutDetail" component={WorkoutDetailScreen} />
      <Training.Screen name="LiveSession" component={LiveSessionScreen} />
      <Training.Screen name="IntervalSession" component={IntervalSessionScreen} />
      <Training.Screen name="CardioSession" component={CardioSessionScreen} options={{ gestureEnabled: false }} />
      <Training.Screen name="SessionSummary" component={SessionSummaryScreen} />
      <Training.Screen name="RoutineEditor" component={RoutineEditorScreen} />
      <Training.Screen name="CardioLog" component={CardioLogScreen} />
    </Training.Navigator>
    </ErrorBoundary>
  );
}

const Nutrition = createNativeStackNavigator<NutritionStackParamList>();
export function NutritionStack(): React.JSX.Element {
  const defaultOptions = useStackOptions();
  return (
    <ErrorBoundary>
    <Nutrition.Navigator screenOptions={defaultOptions}>
      <Nutrition.Screen name="MealsDay" component={MealsDayScreen} />
      <Nutrition.Screen name="FoodDetail" component={FoodDetailScreen} options={{ presentation: 'modal' }} />
      <Nutrition.Screen name="BarcodeScanner" component={BarcodeScannerScreen} options={{ presentation: 'fullScreenModal' }} />
      <Nutrition.Screen name="VoiceLog" component={VoiceLogScreen} options={{ presentation: 'modal' }} />
      <Nutrition.Screen name="LogMeal" component={LogMealScreen} options={{ presentation: 'modal' }} />
    </Nutrition.Navigator>
    </ErrorBoundary>
  );
}

const Profile = createNativeStackNavigator<ProfileStackParamList>();
export function ProfileStack(): React.JSX.Element {
  const defaultOptions = useStackOptions();
  return (
    <ErrorBoundary>
    <Profile.Navigator screenOptions={defaultOptions}>
      <Profile.Screen name="ProfileMain" component={ProfileScreen} />
      <Profile.Screen name="EditProfile" component={EditProfileScreen} />
      <Profile.Screen name="YearReview" component={YearReviewScreen} />
      <Profile.Screen name="Settings" component={SettingsScreen} />
      <Profile.Screen name="AccountSettings" component={AccountSettingsScreen} />
      <Profile.Screen name="NotificationSettings" component={NotificationSettingsScreen} />
      <Profile.Screen name="WorkoutSettings" component={WorkoutSettingsScreen} />
      <Profile.Screen name="PrivacySettings" component={PrivacySettingsScreen} />
      <Profile.Screen name="IntegrationSettings" component={IntegrationSettingsScreen} />
      <Profile.Screen name="AppearanceSettings" component={AppearanceSettingsScreen} />
      <Profile.Screen name="ExportData" component={ExportDataScreen} />
      <Profile.Screen name="Dashboard" component={StatisticsScreen} />
      <Profile.Screen name="MeasureDetail" component={MeasureDetailScreen} />
      <Profile.Screen name="ProgressPhotos" component={ProgressPhotosScreen} />
      <Profile.Screen name="AddProgressPhotos" component={AddProgressPhotosScreen} />
      <Profile.Screen name="ProgressPhotoCompare" component={ProgressPhotoCompareScreen} />
      <Profile.Screen name="Measurements" component={MeasurementsScreen} />
      <Profile.Screen name="AddMeasurements" component={AddMeasurementsScreen} />
      <Profile.Screen name="Hydration" component={HydrationScreen} />
      <Profile.Screen name="WaterSettings" component={WaterSettingsScreen} />
      <Profile.Screen name="Records" component={RecordsScreen} />
      <Profile.Screen name="Goals" component={GoalsScreen} />
      <Profile.Screen name="Messages" component={MessagesScreen} />
      <Profile.Screen name="CommunityChat" component={CommunityChatScreen} />
      <Profile.Screen name="Community" component={CommunityScreen} />
      <Profile.Screen name="CommunityPeople" component={CommunityPeopleScreen} />
      <Profile.Screen name="CoachChat" component={CoachChatScreen} getId={({ params }) => params?.clientId ?? 'coach'} />
      <Profile.Screen name="Achievements" component={AchievementsScreen} />
      <Profile.Screen name="TrainerPanel" component={TrainerPanelScreen} />
      <Profile.Screen name="LegalPermissions" component={LegalPermissionsScreen} />
      <Profile.Screen name="ImageConsentSettings" component={ImageConsentSettingsScreen} />
      <Profile.Screen name="Subscription" component={SubscriptionScreen} />
      <Profile.Screen name="SocialInbox" component={SocialInboxScreen} />
      <Profile.Screen name="FindPeople" component={FindPeopleScreen} />
      <Profile.Screen name="People" component={PeopleScreen} />
      <Profile.Screen name="UserProfile" component={UserProfileScreen} />
      <Profile.Screen name="CompareAthletes" component={CompareAthletesScreen} />
      <Profile.Screen name="SharedWorkout" component={SharedWorkoutScreen} />
      <Profile.Screen name="WorkoutCalendar" component={WorkoutCalendarScreen} />
      <Profile.Screen name="SessionSummary" component={SessionSummaryScreen} />
      <Profile.Screen name="RoutineEditor" component={RoutineEditorScreen} />
    </Profile.Navigator>
    </ErrorBoundary>
  );
}

const MentoriaWait = createNativeStackNavigator<MentoriaWaitStackParamList>();
export function MentoriaWaitStack(): React.JSX.Element {
  const defaultOptions = useStackOptions();
  return (
    <ErrorBoundary>
    <MentoriaWait.Navigator screenOptions={defaultOptions}>
      <MentoriaWait.Screen name="Waiting" component={MentoriaWaitingScreen} />
      <MentoriaWait.Screen name="Profile" component={MentoriaWaitProfileScreen} />
      <MentoriaWait.Screen name="AccountSettings" component={AccountSettingsScreen} />
      <MentoriaWait.Screen name="Schedule" component={WaitScheduleScreen} options={{ animation: 'slide_from_bottom' }} />
      <MentoriaWait.Screen name="Plans" component={WaitPlansScreen} options={{ animation: 'slide_from_bottom' }} />
    </MentoriaWait.Navigator>
    </ErrorBoundary>
  );
}
