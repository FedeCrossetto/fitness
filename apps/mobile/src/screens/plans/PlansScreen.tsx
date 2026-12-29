import React from 'react';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { MentoriaWaitStackParamList, RootStackParamList } from '../../types/navigation';
import { Plans } from './Plans';

/** Los planes desde adentro de la app: al llegar a un límite, desde Explorar o desde Ajustes. */
export function PlansScreen({ navigation, route }: NativeStackScreenProps<RootStackParamList, 'Plans'>): React.JSX.Element {
  return <Plans view={route.params?.view ?? 'pro'} reason={route.params?.reason} onClose={() => navigation.goBack()} />;
}

/** Mientras espera la reunión de la Mentoría puede entrar a la app gratis, con Pro o con el Plan Base. */
export function WaitPlansScreen({ navigation }: NativeStackScreenProps<MentoriaWaitStackParamList, 'Plans'>): React.JSX.Element {
  return <Plans view="pro" gate="choose" onClose={() => navigation.goBack()} />;
}
