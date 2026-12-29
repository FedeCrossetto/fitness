import { useEffect, useState } from 'react';
import { Keyboard, Platform } from 'react-native';

/** true mientras el teclado está abierto. */
export function useKeyboardOpen(): boolean {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const [show, hide] = Platform.OS === 'ios'
      ? (['keyboardWillShow', 'keyboardWillHide'] as const)
      : (['keyboardDidShow', 'keyboardDidHide'] as const);
    const subscriptions = [Keyboard.addListener(show, () => setOpen(true)), Keyboard.addListener(hide, () => setOpen(false))];
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);

  return open;
}
