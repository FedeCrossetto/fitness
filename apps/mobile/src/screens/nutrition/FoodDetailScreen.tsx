import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { signedUrl, uploadPrivateImage } from '../../services/storage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { layout, radius, spacing, Colors, useThemedStyles, useTheme } from '../../theme';
import {
  AppText,
  Button,
  Card,
  CardSkeleton,
  Chip,
  IconButton,
  Input,
  Skeleton,
} from '../../components/common';
import { FoodIconPicker, DEFAULT_FOOD_ICON_KEY } from '../../components/nutrition/FoodIconPicker';
import { MacroFields } from '../../components/nutrition/MacroFields';
import { MealTypePicker } from '../../components/nutrition/MealTypePicker';
import { FoodIconThumb } from '../../components/nutrition/FoodIconThumb';
import { isFoodIconKey, type FoodIconKey } from '../../components/nutrition/foodIconCatalog';
import {
  DEFAULT_SERVING_UNIT,
  defaultPortionAmount,
  formatPortionAmount,
  isServingUnit,
  hasStoredMacros,
  macroReferenceLabel,
  macrosForServing,
  macrosToStored,
  parsePortionAmount,
  QUICK_PORTIONS_BY_UNIT,
  quickPortionLabel,
  roundMacro,
  sanitizePortionInput,
  SERVING_UNITS,
  type ServingUnit,
  type StoredMacros,
} from '@reset-fitness/shared';
import { hapticSuccess, hapticWarning } from '../../lib/haptics';
import { storedMacrosFromPer100, validateFoodForm } from '../../lib/foodFormValidation';
import { isTodayDate } from '../../lib/dates';
import { mealLabelKey } from '../../lib/meals';
import { decimal, decimalText } from '../../lib/number';
import { fetchProductByBarcode, type OffProduct } from '../../services/openFoodFacts';
import { consumeScanProductCache } from '../../services/scanProductCache';
import { useAuthStore } from '../../stores/authStore';
import { pickPhoto } from '../../services/pickPhoto';
import { useHasCoach } from '../../stores/accessStore';
import { useNutritionStore } from '../../stores/nutritionStore';
import { currentTexts, useTranslation } from '../../stores/i18nStore';
import { useUiStore } from '../../stores/uiStore';
import type { FoodRow, MacroSource, MealType, TrainerFoodRow } from '../../types/database';
import type { NutritionStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<NutritionStackParamList, 'FoodDetail'>;

type OffStatus = 'idle' | 'loading' | 'error' | 'notfound' | 'done';

type FoodMacroFields = Pick<
  FoodRow,
  'kcal_100g' | 'protein_g_100g' | 'carbs_g_100g' | 'fat_g_100g' | 'default_serving_grams' | 'serving_unit'
>;

function applyStoredFoodMacros(
  food: FoodMacroFields,
  setters: {
    setPer100: (value: StoredMacros | null) => void;
    setPortion: (value: string) => void;
    setPortionUnit: (value: ServingUnit) => void;
  },
): void {
  const stored: StoredMacros = {
    kcal: food.kcal_100g,
    protein: food.protein_g_100g,
    carbs: food.carbs_g_100g,
    fat: food.fat_g_100g,
  };
  if (!hasStoredMacros(stored)) {
    setters.setPer100(null);
    return;
  }
  const unit = isServingUnit(food.serving_unit) ? food.serving_unit : DEFAULT_SERVING_UNIT;
  const amount = food.default_serving_grams ?? defaultPortionAmount(unit);
  setters.setPer100(stored);
  setters.setPortion(formatPortionAmount(amount, unit));
  setters.setPortionUnit(unit);
}

function applyOffProduct(
  product: OffProduct,
  setters: {
    setOffProduct: (p: OffProduct) => void;
    setName: (n: string) => void;
    setPer100: (p: StoredMacros) => void;
    setPortion: (v: string) => void;
    setOffStatus: (s: OffStatus) => void;
  },
): void {
  setters.setOffProduct(product);
  setters.setName(product.productName);
  setters.setPer100({
    kcal: product.kcal100g,
    protein: product.protein100g,
    carbs: product.carbs100g,
    fat: product.fat100g,
  });
  if (product.servingGrams !== null && product.servingGrams > 0) {
    setters.setPortion(String(product.servingGrams));
  }
  setters.setOffStatus('done');
}

export function FoodDetailScreen({ navigation, route }: Props): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t, i18n } = useTranslation();

  const insets = useSafeAreaInsets();
  const { mealType, foodId, trainerFoodId, barcode, mealLogId, entryMode, initialName, initialKcal, voiceTranscript } =
    route.params;

  const session = useAuthStore((s) => s.session);
  const userId = session?.user.id;
  const hasCoach = useHasCoach();

  const dayMeals = useNutritionStore((s) => s.meals);
  const loadMyFoods = useNutritionStore((s) => s.loadMyFoods);
  const loadTrainerCatalog = useNutritionStore((s) => s.loadTrainerCatalog);
  const saveFood = useNutritionStore((s) => s.saveFood);
  const updateFood = useNutritionStore((s) => s.updateFood);
  const deleteFood = useNutritionStore((s) => s.deleteFood);
  const submitFoodForApproval = useNutritionStore((s) => s.submitFoodForApproval);
  const addMeal = useNutritionStore((s) => s.addMeal);
  const updateMeal = useNutritionStore((s) => s.updateMeal);
  const deleteMeal = useNutritionStore((s) => s.deleteMeal);

  const isEdit = mealLogId !== undefined;
  /** Crear alimento propio (solapa Creados) → solicitud al entrenador. */
  const isCatalogCreate =
    !isEdit && entryMode === 'create' && foodId === undefined && trainerFoodId === undefined;
  /** Editar alimento creado por el usuario. */
  const isCatalogEdit = !isEdit && entryMode === 'edit' && foodId !== undefined;
  /** Registrar porción en el día (desayuno, almuerzo, etc.). */
  const isAddToMeal = !isCatalogCreate && !isCatalogEdit;

  const activeDate = useUiStore((s) => s.activeDate);
  const readOnlyMeal = (isEdit || isAddToMeal) && !isTodayDate(activeDate);

  useEffect(() => {
    if (isAddToMeal && !isEdit && !isTodayDate(activeDate)) {
      useUiStore.getState().showToast('info', t.nutrition.readonly_day_hint);
      navigation.goBack();
    }
  }, [isAddToMeal, isEdit, activeDate, navigation, t.nutrition.readonly_day_hint]);

  // Modo edición: semilla inicial desde el registro existente (sin efecto, sin flash).
  const editMeal = mealLogId ? dayMeals.find((m) => m.id === mealLogId) ?? null : null;

  const [name, setName] = useState(
    editMeal?.title ?? editMeal?.product_display_name ?? initialName ?? '',
  );
  const [portion, setPortion] = useState(() => {
    if (editMeal?.portion_grams != null) return String(editMeal.portion_grams);
    return initialKcal ? '1' : '100';
  });
  const [portionUnit, setPortionUnit] = useState<ServingUnit>(() => {
    if (editMeal?.portion_unit && isServingUnit(editMeal.portion_unit)) return editMeal.portion_unit;
    // Lo dictado ('milanesa con puré, 600 calorías') es por plato, no por 100 g.
    return initialKcal ? 'unit' : DEFAULT_SERVING_UNIT;
  });
  /** Macros del alimento por 100 g, por 100 ml o por unidad. */
  const [per100, setPer100] = useState<StoredMacros | null>(
    initialKcal ? { kcal: initialKcal, protein: null, carbs: null, fat: null } : null,
  );
  /** Totales a mano, cuando no hay un alimento del cual calcularlos. */
  const [manual, setManual] = useState<StoredMacros>({
    kcal: editMeal?.energy_kcal ?? null,
    protein: editMeal?.protein_g ?? null,
    carbs: editMeal?.carbs_g ?? null,
    fat: editMeal?.fat_g ?? null,
  });
  const [meal, setMeal] = useState<MealType>(editMeal?.meal_type ?? mealType);
  const [offProduct, setOffProduct] = useState<OffProduct | null>(null);
  const [offStatus, setOffStatus] = useState<OffStatus>(barcode !== undefined ? 'loading' : 'idle');
  const [selectedFood, setSelectedFood] = useState<FoodRow | null>(null);
  const [selectedTrainerFood, setSelectedTrainerFood] = useState<TrainerFoodRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [catalogEditLoaded, setCatalogEditLoaded] = useState(false);
  const offAlertShown = useRef<'notfound' | 'error' | null>(null);
  const [iconKey, setIconKey] = useState<FoodIconKey>(() => {
    if (editMeal?.icon_key && isFoodIconKey(editMeal.icon_key)) return editMeal.icon_key;
    return DEFAULT_FOOD_ICON_KEY;
  });

  // Foto de la comida (opcional) — se sube apenas se elige, para no perderla
  // si el usuario navega antes de guardar. `mealPhotoPath` es lo que se
  // manda en photoUrl al guardar (null = sin foto / se quitó).
  const [mealPhotoPath, setMealPhotoPath] = useState<string | null>(editMeal?.photo_url ?? null);
  const [mealPhotoPreviewUrl, setMealPhotoPreviewUrl] = useState<string | null>(null);
  const [uploadingMealPhoto, setUploadingMealPhoto] = useState(false);

  useEffect(() => {
    if (!mealPhotoPath) { setMealPhotoPreviewUrl(null); return; }
    let cancelled = false;
    void (async () => {
      const url = await signedUrl('meal-photos', mealPhotoPath);
      if (!cancelled) setMealPhotoPreviewUrl(url);
    })();
    return () => { cancelled = true; };
  }, [mealPhotoPath]);

  const uploadMealPhoto = useCallback(async (uri: string) => {
    if (!userId) return;
    setUploadingMealPhoto(true);
    try {
      const path = await uploadPrivateImage('meal-photos', userId, uri, `meal-${Date.now()}`);
      setMealPhotoPath(path);
    } catch {
      useUiStore.getState().showToast('error', currentTexts().nutrition.photo_error);
    } finally {
      setUploadingMealPhoto(false);
    }
  }, [userId]);

  const pickMealPhoto = useCallback(async () => {
    const uri = await pickPhoto(t.nutrition.meal_photo, { quality: 0.6 });
    if (uri) await uploadMealPhoto(uri);
  }, [uploadMealPhoto, t]);

  const remotePhoto = offProduct?.imageUrl ?? null;
  const showIconPicker = isCatalogCreate || isCatalogEdit;

  const scanAgain = useCallback(() => {
    navigation.replace('BarcodeScanner', { mealType: meal });
  }, [navigation, meal]);

  const applyOff = useCallback((product: OffProduct) => {
    applyOffProduct(product, { setOffProduct, setName, setPer100, setPortion, setOffStatus });
  }, []);

  // Modo barcode: buscar en Open Food Facts
  const loadOff = async () => {
    if (barcode === undefined) return;
    const cached = consumeScanProductCache(barcode);
    if (cached) {
      applyOff(cached);
      return;
    }
    try {
      setOffStatus('loading');
      const product = await fetchProductByBarcode(barcode);
      if (!product) {
        setOffStatus('notfound');
        return;
      }
      applyOff(product);
    } catch {
      setOffStatus('error');
    }
  };

  useEffect(() => {
    if (barcode === undefined) return;
    let cancelled = false;
    const cached = consumeScanProductCache(barcode);
    if (cached) {
      applyOff(cached);
      return;
    }
    void (async () => {
      try {
        const product = await fetchProductByBarcode(barcode);
        if (cancelled) return;
        if (!product) {
          setOffStatus('notfound');
          return;
        }
        applyOff(product);
      } catch {
        if (!cancelled) setOffStatus('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [barcode, applyOff]);

  useEffect(() => {
    if (barcode === undefined) return;
    if (offStatus === 'notfound' && offAlertShown.current !== 'notfound') {
      offAlertShown.current = 'notfound';
      Alert.alert(t.nutrition.scan_not_found_title, t.nutrition.scan_not_found_message, [
        { text: t.nutrition.scan_again, onPress: scanAgain },
        { text: t.nutrition.manual_entry, onPress: () => {
          setOffStatus('idle');
          setOffProduct(null);
          setPer100(null);
        } },
      ]);
    } else if (offStatus === 'error' && offAlertShown.current !== 'error') {
      offAlertShown.current = 'error';
      Alert.alert(t.nutrition.scan_error_title, t.nutrition.scan_error_message, [
        { text: t.ui.retry, onPress: () => void loadOff() },
        { text: t.nutrition.scan_again, onPress: scanAgain },
        { text: t.ui.cancel, style: 'cancel' },
      ]);
    } else if (offStatus === 'done') {
      offAlertShown.current = null;
    }
  // `loadOff` no está memoizada; solo se usa dentro del onPress del alert
  // (no en el cuerpo del efecto), agregarla dispararía el efecto de más.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [barcode, offStatus, t, scanAgain]);

  // Cargar alimentos personales al editar catálogo
  useEffect(() => {
    if (!userId || foodId === undefined) return;
    void loadMyFoods(userId);
  }, [userId, foodId, loadMyFoods]);

  // Modo foodId: precargar alimento personal (agregar al día o editar catálogo).
  useEffect(() => {
    if (foodId === undefined || !userId) return;

    if (isCatalogEdit) {
      if (catalogEditLoaded) return;
      let cancelled = false;
      void (async () => {
        await loadMyFoods(userId);
        if (cancelled) return;
        const food = useNutritionStore.getState().myFoods.find((f) => f.id === foodId);
        if (!food) return;
        setName(food.name);
        if (food.icon_key && isFoodIconKey(food.icon_key)) {
          setIconKey(food.icon_key);
        }
        applyStoredFoodMacros(food, { setPer100, setPortion, setPortionUnit });
        setCatalogEditLoaded(true);
      })();
      return () => {
        cancelled = true;
      };
    }

    if (selectedFood !== null) return;
    let cancelled = false;
    void (async () => {
      await loadMyFoods(userId);
      if (cancelled) return;
      const food = useNutritionStore.getState().myFoods.find((f) => f.id === foodId);
      if (!food) return;
      setSelectedFood(food);
      setName(food.name);
      if (food.icon_key && isFoodIconKey(food.icon_key)) {
        setIconKey(food.icon_key);
      }
      applyStoredFoodMacros(food, { setPer100, setPortion, setPortionUnit });
    })();
    return () => {
      cancelled = true;
    };
  }, [foodId, userId, isCatalogEdit, catalogEditLoaded, selectedFood, loadMyFoods]);

  // Modo trainerFoodId: precargar alimento del catálogo del entrenador.
  useEffect(() => {
    if (trainerFoodId === undefined || !userId || selectedTrainerFood !== null) return;
    let cancelled = false;
    void (async () => {
      await loadTrainerCatalog(userId);
      if (cancelled) return;
      const food = useNutritionStore.getState().trainerFoods.find((f) => f.id === trainerFoodId);
      if (!food) return;
      setSelectedTrainerFood(food);
      setName(food.name);
      if (food.icon_key && isFoodIconKey(food.icon_key)) {
        setIconKey(food.icon_key);
      }
      applyStoredFoodMacros(food, { setPer100, setPortion, setPortionUnit });
    })();
    return () => {
      cancelled = true;
    };
  }, [trainerFoodId, userId, selectedTrainerFood, loadTrainerCatalog]);

  const portionNum = parsePortionAmount(portion, portionUnit);
  const computed = per100
    ? macrosForServing(per100, portionNum, portionUnit)
    : { kcal: manual.kcal ?? 0, protein: manual.protein ?? 0, carbs: manual.carbs ?? 0, fat: manual.fat ?? 0 };

  /** Un alimento ya cargado se mide en su propia unidad: "100 g" de algo cargado por unidad no significa nada. */
  const units = useMemo(() => {
    if (isCatalogCreate || isCatalogEdit) return offProduct ? SERVING_UNITS.filter((unit) => unit.value !== 'unit') : SERVING_UNITS;
    const linked = selectedFood ?? selectedTrainerFood ?? editMeal?.food_id ?? editMeal?.trainer_food_id ?? editMeal?.openfoodfacts_code;
    return linked && (per100 || editMeal) ? SERVING_UNITS.filter((unit) => unit.value === portionUnit) : SERVING_UNITS;
  }, [isCatalogCreate, isCatalogEdit, offProduct, selectedFood, selectedTrainerFood, editMeal, per100, portionUnit]);

  const changePortion = (next: string) => {
    setPortion(next);
    // Al editar, los macros acompañan a la cantidad: 2 → 3 unidades son una vez y media.
    const before = editMeal?.portion_grams ?? 0;
    const amount = parsePortionAmount(next, portionUnit);
    if (!editMeal || before <= 0 || amount <= 0 || portionUnit !== editMeal.portion_unit) return;
    const scaled = (value: number | null, digits: number) => (value == null ? null : roundMacro((value * amount) / before, digits));
    setManual({
      kcal: scaled(editMeal.energy_kcal, 0),
      protein: scaled(editMeal.protein_g, 1),
      carbs: scaled(editMeal.carbs_g, 1),
      fat: scaled(editMeal.fat_g, 1),
    });
  };

  const macroSource: MacroSource = offProduct
    ? 'openfoodfacts'
    : selectedTrainerFood
      ? 'catalog'
      : selectedFood
        ? 'user_food'
        : voiceTranscript
          ? 'voice'
          : 'manual';

  const requiresMacroInput =
    isCatalogCreate ||
    isCatalogEdit ||
    barcode !== undefined ||
    (!selectedFood && !selectedTrainerFood && !offProduct);
  const storedPer100 = storedMacrosFromPer100(per100);
  const hasCatalogMacros =
    (selectedFood != null || selectedTrainerFood != null || offProduct != null) &&
    storedPer100 != null &&
    hasStoredMacros(storedPer100);

  const showPer100MacrosEditor = isCatalogCreate || isCatalogEdit;

  const showFormError = (messageKey: keyof typeof t.nutrition) => {
    hapticWarning();
    Alert.alert(t.nutrition.validation_title, t.nutrition[messageKey] as string, [{ text: t.ui.confirm }]);
  };

  const validateBeforeSave = (): boolean => {
    const errorKey = validateFoodForm({
      name,
      portionAmount: portionNum,
      offStatus,
      hasCatalogMacros,
      storedMacros: storedMacrosFromPer100(per100),
      computedKcal: computed.kcal,
      computedProtein: computed.protein,
      computedCarbs: computed.carbs,
      computedFat: computed.fat,
      requiresMacroInput,
    });
    if (errorKey) {
      showFormError(errorKey);
      return false;
    }
    return true;
  };

  const onSaveCatalogEdit = async () => {
    if (!userId || foodId === undefined) return;
    if (!validateBeforeSave()) return;
    const title = name.trim();
    setSaving(true);

    const servingAmount = portionNum > 0 ? portionNum : defaultPortionAmount(portionUnit);
    const per100Macros = per100 ?? macrosToStored(computed, servingAmount, portionUnit);

    const updated = await updateFood(foodId, {
      name: title,
      kcal_100g: per100Macros.kcal,
      protein_g_100g: per100Macros.protein,
      carbs_g_100g: per100Macros.carbs,
      fat_g_100g: per100Macros.fat,
      default_serving_grams: servingAmount,
      serving_unit: portionUnit,
      icon_key: iconKey,
    });

    setSaving(false);
    if (updated) {
      hapticSuccess();
      useUiStore.getState().showToast('success', t.nutrition.food_updated);
      navigation.goBack();
    } else {
      Alert.alert(t.nutrition.validation_title, t.nutrition.save_food_error, [{ text: t.ui.confirm }]);
    }
  };

  /** El alimento nuevo queda en Creados; con `log`, además se suma a la comida. */
  const onSaveCatalog = async (log: boolean) => {
    if (!userId) return;
    if (!validateBeforeSave()) return;
    const title = name.trim();
    setSaving(true);

    const servingAmount = portionNum > 0 ? portionNum : defaultPortionAmount(portionUnit);
    const per100Macros = per100 ?? macrosToStored(computed, servingAmount, portionUnit);

    const saved = await saveFood(userId, {
      name: title,
      source: offProduct ? 'openfoodfacts' : voiceTranscript ? 'voice' : barcode ? 'barcode' : 'manual',
      brand: offProduct?.brands ?? null,
      barcode: offProduct?.code ?? barcode ?? null,
      openfoodfacts_code: offProduct?.code ?? null,
      voice_transcript: voiceTranscript ?? null,
      kcal_100g: per100Macros.kcal,
      protein_g_100g: per100Macros.protein,
      carbs_g_100g: per100Macros.carbs,
      fat_g_100g: per100Macros.fat,
      default_serving_grams: servingAmount,
      serving_unit: portionUnit,
      icon_key: iconKey,
    });

    if (saved && hasCoach) await submitFoodForApproval(userId, saved);
    const logged = saved !== null && log && (await addMeal(userId, {
      mealType: meal,
      title,
      foodId: saved.id,
      openfoodfactsCode: offProduct?.code ?? null,
      macroSource,
      portionGrams: servingAmount,
      portionUnit,
      kcal: computed.kcal,
      protein: computed.protein,
      carbs: computed.carbs,
      fat: computed.fat,
      iconKey,
    }));

    setSaving(false);
    if (!saved) {
      Alert.alert(t.nutrition.validation_title, t.nutrition.save_food_error, [{ text: t.ui.confirm }]);
      return;
    }
    // Si solo falló sumarlo a la comida, addMeal ya avisó y el alimento quedó guardado.
    if (!log || logged) {
      hapticSuccess();
      useUiStore.getState().showToast('success', logged ? t.nutrition.meal_added : hasCoach ? t.nutrition.food_saved_pending : t.nutrition.food_saved);
    }
    navigation.goBack();
  };

  const onSave = async () => {
    if (readOnlyMeal) return;
    if (isCatalogCreate) {
      await onSaveCatalog(true);
      return;
    }
    if (isCatalogEdit) {
      await onSaveCatalogEdit();
      return;
    }
    if (!userId) return;
    if (!validateBeforeSave()) return;
    const title = name.trim();
    setSaving(true);

    const resolvedIconKey = iconKey;

    const ok = isEdit
      ? await updateMeal(mealLogId, {
          title,
          product_display_name: title,
          meal_type: meal,
          portion_grams: portionNum > 0 ? portionNum : null,
          portion_unit: portionUnit,
          energy_kcal: computed.kcal,
          protein_g: computed.protein,
          carbs_g: computed.carbs,
          fat_g: computed.fat,
          icon_key: resolvedIconKey,
          photo_url: mealPhotoPath,
        })
      : await addMeal(userId, {
          mealType: meal,
          title,
          foodId: selectedFood?.id ?? null,
          trainerFoodId: selectedTrainerFood?.id ?? null,
          openfoodfactsCode: offProduct?.code ?? null,
          macroSource,
          portionGrams: portionNum > 0 ? portionNum : null,
          portionUnit,
          kcal: computed.kcal,
          protein: computed.protein,
          carbs: computed.carbs,
          fat: computed.fat,
          iconKey: resolvedIconKey ?? selectedFood?.icon_key ?? selectedTrainerFood?.icon_key ?? null,
          photoUrl: mealPhotoPath,
        });

    setSaving(false);
    if (ok) {
      hapticSuccess();
      useUiStore.getState().showToast('success', isEdit ? t.nutrition.meal_updated : t.nutrition.meal_added);
      navigation.goBack();
    } else {
      Alert.alert(t.nutrition.validation_title, t.nutrition.save_meal_error, [{ text: t.ui.confirm }]);
    }
  };

  const onDeleteMeal = () => {
    if (readOnlyMeal || !mealLogId) return;
    Alert.alert(t.nutrition.meal_delete_title, t.nutrition.meal_delete_confirm, [
      { text: t.ui.cancel, style: 'cancel' },
      {
        text: t.ui.delete,
        style: 'destructive',
        onPress: () => {
          void (async () => {
            const ok = await deleteMeal(mealLogId);
            if (ok) {
              hapticSuccess();
              useUiStore.getState().showToast('success', t.nutrition.meal_deleted);
              navigation.goBack();
            } else {
              useUiStore.getState().showToast('error', t.nutrition.meal_delete_error);
            }
          })();
        },
      },
    ]);
  };

  const onDeleteCatalogFood = () => {
    if (foodId === undefined) return;
    Alert.alert(t.nutrition.delete_food_title, i18n(t.nutrition.delete_food_confirm, { name: name.trim() || t.nutrition.this_food }), [
      { text: t.ui.cancel, style: 'cancel' },
      {
        text: t.ui.delete,
        style: 'destructive',
        onPress: () => {
          void (async () => {
            const ok = await deleteFood(foodId);
            if (ok) {
              hapticSuccess();
              useUiStore.getState().showToast('success', t.nutrition.food_deleted);
              navigation.goBack();
            } else {
              useUiStore.getState().showToast('error', t.nutrition.food_delete_error);
            }
          })();
        },
      },
    ]);
  };

  const offFailed = offStatus === 'error' || offStatus === 'notfound';

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
    <View style={styles.flex}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + spacing.md,
          paddingBottom: insets.bottom + spacing.xxl,
          paddingHorizontal: layout.screenPadding,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <AppText variant="h2" color={colors.text.primary}>
            {readOnlyMeal && isEdit
              ? t.nutrition.view_meal_title
              : isEdit
                ? t.nutrition.edit_meal
                : isCatalogEdit
                  ? t.nutrition.edit_food_title
                  : isCatalogCreate
                    ? t.nutrition.create_food_title
                    : t.nutrition.add_meal}
          </AppText>
          <IconButton icon="close" onPress={() => navigation.goBack()} accessibilityLabel={t.ui.close} />
        </View>

        {readOnlyMeal ? (
          <AppText variant="body13" color={colors.text.tertiary} style={styles.readonlyHint}>
            {t.nutrition.readonly_day_hint}
          </AppText>
        ) : null}

        {isCatalogCreate ? (
          <AppText variant="body13" color={colors.text.tertiary} style={styles.catalogHint}>
            {hasCoach ? t.nutrition.create_food_hint : t.nutrition.create_food_hint_own}
          </AppText>
        ) : null}

        {isAddToMeal && (!isEdit || readOnlyMeal) && name.trim() ? (
          <View style={styles.heroRow}>
            <FoodIconThumb iconKey={iconKey} size={52} />
            <View style={styles.heroText}>
              <AppText variant="body16SemiBold" color={colors.text.primary} numberOfLines={2}>
                {name.trim()}
              </AppText>
              <AppText variant="body12" color={colors.text.tertiary}>
                {selectedTrainerFood
                  ? t.nutrition.catalog_foods
                  : selectedFood
                    ? t.nutrition.my_foods_title
                    : offProduct
                      ? 'Open Food Facts'
                      : t.nutrition.portion_label}
              </AppText>
            </View>
          </View>
        ) : null}

        {offStatus === 'loading' ? (
          <>
            <Skeleton height={120} style={styles.offSkeleton} />
            <CardSkeleton />
          </>
        ) : (
          <>
            {offFailed ? (
              <View style={styles.offErrorBanner}>
                <Ionicons name="alert-circle-outline" size={18} color={colors.states.warning} />
                <AppText variant="body13" color={colors.text.secondary} style={styles.offErrorText}>
                  {offStatus === 'notfound'
                    ? t.nutrition.scan_not_found_message
                    : t.nutrition.scan_error_message}
                </AppText>
                <View style={styles.offErrorActions}>
                  <Pressable onPress={scanAgain} hitSlop={8} accessibilityRole="button">
                    <AppText variant="body13SemiBold" color={colors.primary.text}>
                      {t.nutrition.scan_again}
                    </AppText>
                  </Pressable>
                  {offStatus === 'error' ? (
                    <Pressable
                      onPress={() => void loadOff()}
                      hitSlop={8}
                      accessibilityRole="button"
                    >
                      <AppText variant="body13SemiBold" color={colors.primary.text}>
                        {t.ui.retry}
                      </AppText>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : null}

            {offProduct && remotePhoto ? (
              <View style={styles.offCardCompact}>
                <Image source={{ uri: remotePhoto }} style={styles.offImageSmall} contentFit="cover" />
                <View style={styles.offInfo}>
                  <AppText variant="body12" color={colors.text.tertiary}>
                    {t.nutrition.product_ref}
                  </AppText>
                  <AppText variant="body13" color={colors.text.secondary} numberOfLines={1}>
                    {offProduct.brands ?? offProduct.productName}
                  </AppText>
                </View>
              </View>
            ) : null}

            {isCatalogCreate || isCatalogEdit || (isEdit && !readOnlyMeal) || (!readOnlyMeal && !name.trim()) ? (
              <Input
                label={t.nutrition.food_name}
                value={name}
                onChangeText={setName}
                placeholder={t.nutrition.food_name_ph}
                containerStyle={styles.field}
                editable={!readOnlyMeal}
              />
            ) : null}

            {showIconPicker && !readOnlyMeal ? (
              <Card style={styles.sectionCard}>
                <AppText variant="caps12" color={colors.text.tertiary} style={styles.sectionTitle}>
                  {t.nutrition.food_icon_label}
                </AppText>
                <FoodIconPicker value={iconKey} onChange={setIconKey} />
              </Card>
            ) : null}

            {!isCatalogEdit && !readOnlyMeal ? (
              <Card style={styles.sectionCard}>
                <AppText variant="caps12" color={colors.text.tertiary} style={styles.sectionTitle}>
                  {t.nutrition.meal_label}
                </AppText>
                <MealTypePicker value={meal} onChange={setMeal} />
              </Card>
            ) : null}

            {isAddToMeal && !readOnlyMeal ? (
              <Card style={styles.sectionCard}>
                <AppText variant="caps12" color={colors.text.tertiary} style={styles.sectionTitle}>
                  {t.nutrition.photo_optional}
                </AppText>
                {mealPhotoPreviewUrl ? (
                  <View style={styles.mealPhotoRow}>
                    <Image source={{ uri: mealPhotoPreviewUrl }} style={styles.mealPhotoThumb} contentFit="cover" />
                    <View style={styles.mealPhotoActions}>
                      <Pressable onPress={pickMealPhoto} disabled={uploadingMealPhoto} accessibilityRole="button">
                        <AppText variant="body13SemiBold" color={colors.primary.text}>{t.ui.change}</AppText>
                      </Pressable>
                      <Pressable onPress={() => setMealPhotoPath(null)} disabled={uploadingMealPhoto} accessibilityRole="button">
                        <AppText variant="body13SemiBold" color={colors.states.error}>{t.ui.remove}</AppText>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <Pressable onPress={pickMealPhoto} disabled={uploadingMealPhoto} style={styles.mealPhotoPicker} accessibilityRole="button">
                    {uploadingMealPhoto ? (
                      <ActivityIndicator color={colors.text.tertiary} />
                    ) : (
                      <>
                        <Ionicons name="camera-outline" size={22} color={colors.text.tertiary} />
                        <AppText variant="body13SemiBold" color={colors.text.secondary}>{t.training.add_photo}</AppText>
                      </>
                    )}
                  </Pressable>
                )}
              </Card>
            ) : null}

            {!readOnlyMeal ? (
            <Card style={styles.sectionCard}>
              <AppText variant="caps12" color={colors.text.tertiary} style={styles.sectionTitle}>
                {isCatalogCreate || isCatalogEdit ? t.nutrition.default_serving_label : t.nutrition.portion_label}
              </AppText>
              {units.length > 1 ? (
                <View style={styles.chipsRow}>
                  {units.map((unit) => (
                    <Chip
                      key={unit.value}
                      label={unit.short}
                      active={portionUnit === unit.value}
                      onPress={() => {
                        const nextUnit = unit.value;
                        setPortionUnit(nextUnit);
                        // 100 g no son 100 unidades: al cambiar de tipo se arranca de lo habitual.
                        if ((nextUnit === 'unit') !== (portionUnit === 'unit')) setPortion(String(defaultPortionAmount(nextUnit)));
                      }}
                    />
                  ))}
                </View>
              ) : null}
              <Input
                value={decimalText(portion)}
                onChangeText={(text) => changePortion(sanitizePortionInput(text, portionUnit))}
                keyboardType={portionUnit === 'unit' ? 'number-pad' : 'decimal-pad'}
                placeholder={portionUnit === 'unit' ? '1' : '100'}
                containerStyle={styles.fieldCompact}
              />
              <View style={styles.chipsRow}>
                {QUICK_PORTIONS_BY_UNIT[portionUnit].map((amount) => (
                  <Chip
                    key={amount}
                    label={quickPortionLabel(amount, portionUnit)}
                    active={portionNum === amount}
                    onPress={() => changePortion(formatPortionAmount(amount, portionUnit))}
                  />
                ))}
              </View>
            </Card>
            ) : null}

            {showPer100MacrosEditor ? (
              <Card style={styles.sectionCard}>
                <AppText variant="caps12" color={colors.text.tertiary} style={styles.sectionTitle}>
                  {macroReferenceLabel(portionUnit)}
                </AppText>
                {offProduct ? (
                  <AppText variant="body12" color={colors.text.tertiary} style={styles.macrosHint}>
                    {t.nutrition.macros_per_100g_hint}
                  </AppText>
                ) : null}
                <MacroFields value={per100} onChange={setPer100} />
              </Card>
            ) : null}

            {per100 || readOnlyMeal ? (
              <View style={styles.macroCardsRow}>
                {(
                  [
                    { label: 'kcal', value: decimal(computed.kcal, 0) },
                    { label: t.nutrition.proteins_label, value: `${decimal(computed.protein, 2)} g` },
                    { label: t.nutrition.carbs_label, value: `${decimal(computed.carbs, 2)} g` },
                    { label: t.nutrition.fats_label, value: `${decimal(computed.fat, 2)} g` },
                  ] as const
                ).map((stat) => (
                  <View key={stat.label} style={styles.macroCard}>
                    <AppText variant="body14SemiBold" color={colors.text.primary}>
                      {stat.value}
                    </AppText>
                    <AppText variant="body12" color={colors.text.tertiary} numberOfLines={1}>
                      {stat.label}
                    </AppText>
                  </View>
                ))}
              </View>
            ) : null}

            {!showPer100MacrosEditor && !per100 && !readOnlyMeal ? (
              <Card style={styles.sectionCard}>
                <MacroFields value={manual} onChange={setManual} />
              </Card>
            ) : null}

            {!readOnlyMeal ? (
            <Button
              label={
                isCatalogEdit
                  ? t.nutrition.save_food
                  : isEdit
                    ? t.nutrition.save_changes
                    : i18n(t.nutrition.add_to_meal, { meal: t.nutrition[mealLabelKey(meal)] })
              }
              onPress={() => void onSave()}
              loading={saving}
              fullWidth
              style={styles.cta}
            />
            ) : null}

            {isCatalogCreate ? (
              <Button
                label={t.nutrition.save_food_only}
                variant="ghost"
                size="md"
                disabled={saving}
                onPress={() => void onSaveCatalog(false)}
                fullWidth
                style={styles.secondaryCta}
              />
            ) : null}

            {isEdit && !readOnlyMeal ? (
              <Pressable onPress={onDeleteMeal} accessibilityRole="button" style={styles.deleteButton}>
                <Ionicons name="trash-outline" size={18} color={colors.states.error} />
                <AppText variant="body16SemiBold" color={colors.states.error}>
                  {t.ui.delete}
                </AppText>
              </Pressable>
            ) : null}

            {isCatalogEdit ? (
              <Pressable onPress={onDeleteCatalogFood} accessibilityRole="button" style={styles.deleteButton}>
                <Ionicons name="trash-outline" size={18} color={colors.states.error} />
                <AppText variant="body16SemiBold" color={colors.states.error}>
                  {t.nutrition.delete_food}
                </AppText>
              </Pressable>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.lg,
  },
  readonlyHint: {
    marginBottom: spacing.md,
  },
  offSkeleton: { marginBottom: spacing.md },
  offErrorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    flexWrap: 'wrap',
    gap: spacing.xs,
    backgroundColor: colors.surface.base,
    borderWidth: 1,
    borderColor: colors.border.default,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  offErrorText: { flex: 1, minWidth: 160 },
  offErrorActions: { flexDirection: 'row', gap: spacing.md, width: '100%', paddingTop: spacing.xxs },
  offCardCompact: {
    flexDirection: 'row',
    gap: spacing.sm,
    alignItems: 'center',
    backgroundColor: colors.surface.base,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: spacing.md,
  },
  offImageSmall: {
    width: 44,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.surface.elevated,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.surface.base,
    borderWidth: 1,
    borderColor: colors.border.subtle,
  },
  heroText: {
    flex: 1,
    gap: 2,
  },
  sectionCard: {
    marginTop: spacing.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  sectionTitle: {
    marginBottom: spacing.xxs,
  },
  macrosHint: {
    marginBottom: spacing.xs,
  },
  fieldCompact: {
    marginTop: spacing.xs,
  },
  catalogHint: {
    marginBottom: spacing.md,
  },
  offInfo: { flex: 1, justifyContent: 'center' },
  field: { marginTop: spacing.md },
  chipsRow: { flexDirection: 'row', gap: spacing.xs, marginTop: spacing.sm },
  macroCardsRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: spacing.md,
  },
  macroCard: {
    flex: 1,
    backgroundColor: colors.surface.base,
    borderWidth: 1,
    borderColor: colors.border.subtle,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xxs,
    alignItems: 'center',
    gap: 2,
  },
  secondaryCta: { marginTop: spacing.xs },
  cta: { marginTop: spacing.xl },
  deleteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
    minHeight: layout.minHitTarget,
  },
  mealPhotoPicker: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.border.default,
    borderRadius: radius.md,
    paddingVertical: spacing.lg,
  },
  mealPhotoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  mealPhotoThumb: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    backgroundColor: colors.surface.elevated,
  },
  mealPhotoActions: {
    gap: spacing.sm,
  },
});
