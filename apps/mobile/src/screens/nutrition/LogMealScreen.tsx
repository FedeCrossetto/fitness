import React, { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { NutritionStackParamList } from '../../types/navigation';
import { layout, radius, spacing, typography, Colors, useThemedStyles, useTheme } from '../../theme';
import { hapticSelect, hapticSuccess } from '../../lib/haptics';
import { defaultMealTypeForNow, mealLabelKey, MEAL_TYPES } from '../../lib/meals';
import { AppText, Button, IconButton } from '../../components/common';
import { useAuthStore } from '../../stores/authStore';
import { useNutritionStore } from '../../stores/nutritionStore';
import { useGoalsStore } from '../../stores/goalsStore';
import { useUiStore } from '../../stores/uiStore';
import { useTranslation } from '../../stores/i18nStore';
import { uploadPrivateImage } from '../../services/storage';
import type { MealType } from '../../types/database';

type Props = NativeStackScreenProps<NutritionStackParamList, 'LogMeal'>;

/** Registro rápido de comida con foto: elegir el tipo de comida, sacar/elegir
 * una foto, describirla en texto y guardar — sin estimación de calorías por
 * IA. Guardar acá completa la meta de "comidas registradas" del día. */
export function LogMealScreen({ navigation }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const session = useAuthStore((s) => s.session);
  const userId = session?.user.id;
  const addMeal = useNutritionStore((s) => s.addMeal);

  const [mealType, setMealType] = useState<MealType>(defaultMealTypeForNow());
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const takePhoto = useCallback(async () => {
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== 'granted') {
      useUiStore.getState().showToast('error', 'Necesitamos permiso de cámara para sacar la foto.');
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (!result.canceled && result.assets[0]) {
      hapticSelect();
      setPhotoUri(result.assets[0].uri);
    }
  }, []);

  const pickFromLibrary = useCallback(async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (!result.canceled && result.assets[0]) {
      hapticSelect();
      setPhotoUri(result.assets[0].uri);
    }
  }, []);

  const onSave = useCallback(async () => {
    if (!userId || !photoUri || saving) return;
    setSaving(true);
    try {
      const path = await uploadPrivateImage('meal-photos', userId, photoUri, `meal-${Date.now()}`);
      const ok = await addMeal(userId, {
        mealType,
        title: description.trim() || t.nutrition[mealLabelKey(mealType)],
        macroSource: 'manual',
        portionGrams: null,
        kcal: 0,
        protein: 0,
        carbs: 0,
        fat: 0,
        photoUrl: path,
        isIncluded: true,
      });
      if (!ok) {
        useUiStore.getState().showToast('error', 'No pudimos guardar la comida.');
        return;
      }
      // addMeal ya dispara su propio resync de la meta de comidas, pero sin
      // esperarlo (fire-and-forget) — si navegamos antes de que termine,
      // "Metas de hoy" puede recargar y leer el conteo viejo (la comida
      // recién insertada, completada = false) y pisar el estado ya correcto.
      // Lo esperamos acá para que la meta quede asentada antes de volver.
      await useGoalsStore.getState().syncMealsGoal(userId);
      hapticSuccess();
      useUiStore.getState().showToast('success', 'Comida registrada');
      navigation.goBack();
    } catch {
      useUiStore.getState().showToast('error', 'No pudimos subir la foto. Probá de nuevo.');
    } finally {
      setSaving(false);
    }
  }, [userId, photoUri, saving, addMeal, mealType, description, t, navigation]);

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={[styles.header, { paddingTop: insets.top + spacing.md }]}>
        <IconButton icon="close" onPress={() => navigation.goBack()} accessibilityLabel="Cerrar" />
        <AppText variant="h3" color={colors.text.primary} style={styles.headerTitle}>
          Registrar comida
        </AppText>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.typeRow}>
          {MEAL_TYPES.map((type) => {
            const active = type === mealType;
            return (
              <Pressable
                key={type}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => {
                  hapticSelect();
                  setMealType(type);
                }}
                style={[
                  styles.typePill,
                  { borderColor: active ? colors.primary.default : colors.border.default },
                  active && { backgroundColor: colors.primary.default },
                ]}
              >
                <AppText variant="body13SemiBold" color={active ? colors.primary.onText : colors.text.secondary}>
                  {t.nutrition[mealLabelKey(type)]}
                </AppText>
              </Pressable>
            );
          })}
        </ScrollView>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={photoUri ? 'Cambiar foto' : 'Sacar foto'}
          onPress={() => void takePhoto()}
          style={[styles.photoBox, { borderColor: `${colors.primary.default}55` }]}
        >
          {photoUri ? (
            <>
              <Image source={{ uri: photoUri }} style={StyleSheet.absoluteFillObject} contentFit="cover" transition={150} />
              <View style={styles.photoChangeBadge}>
                <Ionicons name="camera-outline" size={14} color="#fff" />
                <AppText variant="caps11" color="#fff">Cambiar foto</AppText>
              </View>
            </>
          ) : (
            <View style={styles.photoEmpty}>
              <Ionicons name="camera-outline" size={28} color={colors.primary.default} />
              <AppText variant="body14Medium" color={colors.text.primary}>
                Tocá para sacar una foto
              </AppText>
            </View>
          )}
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => void pickFromLibrary()}
          style={styles.galleryLink}
        >
          <Ionicons name="images-outline" size={16} color={colors.text.secondary} />
          <AppText variant="body13Medium" color={colors.text.secondary}>
            Elegir de la galería
          </AppText>
        </Pressable>

        <AppText variant="caps12" color={colors.text.tertiary} style={styles.sectionLabel}>
          Descripción
        </AppText>
        <TextInput
          value={description}
          onChangeText={setDescription}
          placeholder="¿Qué comiste? Ej: Pollo con arroz y ensalada"
          placeholderTextColor={colors.text.disabled}
          multiline
          style={[styles.descInput, { borderColor: colors.border.subtle, color: colors.text.primary }]}
        />

        <Button
          label={saving ? 'Guardando…' : 'Añadir'}
          icon="checkmark"
          loading={saving}
          disabled={!photoUri}
          onPress={() => void onSave()}
          fullWidth
          style={styles.cta}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: layout.screenPadding,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  headerTitle: { flex: 1, textAlign: 'center' },
  headerSpacer: { width: layout.minHitTarget },
  content: { paddingHorizontal: layout.screenPadding, paddingBottom: spacing.xl },
  typeRow: { gap: spacing.xs, paddingBottom: spacing.md },
  typePill: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1.5,
  },
  photoBox: {
    aspectRatio: 4 / 3,
    borderRadius: radius.xl,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    backgroundColor: colors.surface.base,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photoEmpty: { alignItems: 'center', gap: spacing.sm },
  photoChangeBadge: {
    position: 'absolute',
    bottom: spacing.sm,
    right: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xxs,
  },
  galleryLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.sm,
    marginTop: spacing.xs,
  },
  sectionLabel: { marginTop: spacing.md, marginBottom: spacing.xs },
  descInput: {
    minHeight: 90,
    borderRadius: radius.lg,
    borderWidth: 1,
    padding: spacing.md,
    fontFamily: typography.body14.fontFamily,
    fontSize: 15,
    textAlignVertical: 'top',
  },
  cta: { marginTop: spacing.lg },
});
