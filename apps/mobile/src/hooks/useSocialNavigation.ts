import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { SocialStackParamList } from '../types/navigation';

/** Navega dentro de la pestaña actual (Inicio o Perfil tienen las mismas pantallas sociales). */
export function useSocialNavigation(): NativeStackNavigationProp<SocialStackParamList> {
  return useNavigation<NativeStackNavigationProp<SocialStackParamList>>();
}
