import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { layout, useTheme } from '../../theme';
import { ScreenHeader } from '../../components/common';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';

export function SettingsPage({ title, children }: { title: string; children: React.ReactNode }): React.JSX.Element {
  const { colors } = useTheme();
  const paddingBottom = useTabBarScrollPadding();
  return (
    <View style={[styles.flex, { backgroundColor: colors.background }]}>
      <ScreenHeader title={title} />
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, { paddingBottom }]}>
        {children}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({ flex: { flex: 1 }, content: { paddingHorizontal: layout.screenPadding } });
