import React from 'react';
import { Pressable } from 'react-native';
import { useNavigation, type NavigationProp } from '@react-navigation/native';
import { MyAvatar } from './MyAvatar';
import { useTranslation } from '../../stores/i18nStore';
import type { MainTabsParamList } from '../../types/navigation';

interface HeaderAvatarProps {
  size?: number;
}

/** Avatar del usuario logueado con anillo de marca para headers de pantallas principales. */
export function HeaderAvatar({ size = 44 }: HeaderAvatarProps): React.JSX.Element {
  const navigation = useNavigation<NavigationProp<MainTabsParamList>>();
  const { t } = useTranslation();

  return (
    <Pressable
      onPress={() => navigation.navigate('ProfileTab', { screen: 'ProfileMain', pop: true })}
      accessibilityRole="button"
      accessibilityLabel={t.nav.my_profile}
    >
      <MyAvatar size={size} ring />
    </Pressable>
  );
}
