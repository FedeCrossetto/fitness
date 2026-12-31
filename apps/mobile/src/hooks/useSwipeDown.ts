import { useMemo } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import { Easing, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { hapticSelect } from '../lib/haptics';

const CLOSE_AT = 110;
const FLICK = 900;

/**
 * Deslizar hacia abajo para cerrar una pantalla que tiene scroll. Solo arrastra cuando el contenido
 * ya está arriba de todo; al soltar pasado el límite se cierra, y si no, vuelve a su lugar.
 */
export function useSwipeDown(onClose?: () => void) {
  const scrolled = useSharedValue(0);
  const base = useSharedValue(0);
  const drag = useSharedValue(0);

  const onScroll = useAnimatedScrollHandler((event) => { scrolled.set(event.contentOffset.y); });

  const { scroll, pan } = useMemo(() => {
    const scroll = Gesture.Native();
    const close = () => { hapticSelect(); onClose?.(); };
    const pan = Gesture.Pan()
      .enabled(onClose != null)
      .activeOffsetY(12)
      .failOffsetX([-16, 16])
      .simultaneousWithExternalGesture(scroll)
      .onStart((event) => { base.set(event.translationY); })
      .onUpdate((event) => {
        // Mientras todavía se está subiendo el contenido, el arrastre no cuenta.
        if (scrolled.value > 0.5) base.set(event.translationY);
        drag.set(Math.max(0, event.translationY - base.value));
      })
      .onEnd((event) => {
        // Se cierra desde donde quedó: la salida de la pantalla sigue el mismo movimiento.
        if (drag.value > CLOSE_AT || (drag.value > 24 && event.velocityY > FLICK)) scheduleOnRN(close);
        else drag.set(withTiming(0, { duration: 220, easing: Easing.out(Easing.cubic) }));
      });
    return { scroll, pan };
  }, [onClose, base, drag, scrolled]);

  const sheet = useAnimatedStyle(() => ({ transform: [{ translateY: drag.value }], borderRadius: Math.min(36, drag.value) }));
  return { pan, scroll, onScroll, sheet };
}
