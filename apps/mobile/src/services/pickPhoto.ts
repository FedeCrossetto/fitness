import { Alert, Linking } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { currentTexts } from '../stores/i18nStore';

type Options = Pick<ImagePicker.ImagePickerOptions, 'aspect' | 'quality' | 'allowsEditing'>;

const settings = (options: Options): ImagePicker.ImagePickerOptions => ({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true, ...options });
const uriOf = (result: ImagePicker.ImagePickerResult): string | null => (result.canceled ? null : result.assets[0]?.uri ?? null);

/** Abre la cámara. null = canceló o no dio permiso. */
export async function takePhoto(options: Options = {}): Promise<string | null> {
  const permission = await ImagePicker.requestCameraPermissionsAsync();
  if (permission.granted) return uriOf(await ImagePicker.launchCameraAsync(settings(options)));
  const t = currentTexts();
  Alert.alert(t.ui.camera_needed, undefined, [
    { text: t.ui.cancel, style: 'cancel' },
    { text: t.ui.open_settings, onPress: () => void Linking.openSettings() },
  ]);
  return null;
}

export const choosePhoto = async (options: Options = {}): Promise<string | null> =>
  uriOf(await ImagePicker.launchImageLibraryAsync(settings(options)));

/** Pregunta si sacarla ahora o elegirla de la galería. null = canceló. */
export function pickPhoto(title: string, options: Options = {}): Promise<string | null> {
  const t = currentTexts();
  return new Promise((resolve) => {
    const run = (open: typeof takePhoto) => () => void open(options).catch(() => null).then(resolve);
    Alert.alert(title, undefined, [
      { text: t.ui.take_photo, onPress: run(takePhoto) },
      { text: t.ui.choose_photo, onPress: run(choosePhoto) },
      { text: t.ui.cancel, style: 'cancel', onPress: () => resolve(null) },
    ], { cancelable: true, onDismiss: () => resolve(null) });
  });
}
