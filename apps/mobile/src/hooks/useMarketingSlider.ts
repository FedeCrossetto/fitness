import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const KEY = 'onboarding_marketing_shown';

/**
 * Las diapositivas de presentación se ven una sola vez por teléfono.
 *
 * null  = todavía leyendo · false = primera vez · true = ya las vio
 */
export function useMarketingSlider(): {
  sliderDone: boolean | null;
  markSliderDone: () => Promise<void>;
} {
  const [sliderDone, setSliderDone] = useState<boolean | null>(null);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((val) => setSliderDone(val === 'true'))
      .catch(() => setSliderDone(false));
  }, []);

  const markSliderDone = async (): Promise<void> => {
    setSliderDone(true);
    await AsyncStorage.setItem(KEY, 'true').catch(() => undefined);
  };

  return { sliderDone, markSliderDone };
}
