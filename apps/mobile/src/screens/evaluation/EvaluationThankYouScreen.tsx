import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { spacing } from '../../theme';
import { authColors } from '../auth/authScreenTheme';
import { AuthButton } from '../auth/authUi';
import { EvaluationProcessCard } from './EvaluationProcessCard';

/** Confirmación final, mismo contenido que alegerezcoach.com/es/evaluacion/gracias. */
export function EvaluationThankYouScreen({ onDone }: { onDone: () => void }): React.JSX.Element {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.flex}>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl }]}
        showsVerticalScrollIndicator={false}
      >
        <EvaluationProcessCard
          title="¡SOLICITUD ENVIADA!"
          subtitle="Gracias por confiar en mí. 💚"
          intro="Recibí tu solicitud correctamente. Estoy muy contento de que hayas dado este paso."
        />
        <AuthButton label="Continuar" onPress={onDone} fullWidth style={styles.cta} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: authColors.background },
  content: { paddingHorizontal: spacing.xl, alignItems: 'center' },
  cta: { alignSelf: 'stretch' },
});
