import { useEffect, useRef } from 'react';
import { BackHandler, Platform, ToastAndroid } from 'react-native';

const EXIT_CONFIRM_WINDOW_MS = 2000;

/**
 * Android hardware back: go Home first from any tab; a second press within
 * 2s while already on Home shows the usual "Press back again to exit" toast
 * and exits, same as most Android apps.
 */
export default function useBackToHomeThenExit({ active = true, isHome, goHome }) {
  const lastBackAtRef = useRef(0);
  const isHomeRef = useRef(isHome);
  const goHomeRef = useRef(goHome);

  useEffect(() => {
    isHomeRef.current = isHome;
    goHomeRef.current = goHome;
  });

  useEffect(() => {
    if (!active) return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!isHomeRef.current()) {
        goHomeRef.current();
        lastBackAtRef.current = 0;
        return true;
      }
      const now = Date.now();
      if (now - lastBackAtRef.current < EXIT_CONFIRM_WINDOW_MS) {
        BackHandler.exitApp();
        return true;
      }
      lastBackAtRef.current = now;
      if (Platform.OS === 'android') {
        ToastAndroid.show('Press back again to exit', ToastAndroid.SHORT);
      }
      return true;
    });
    return () => sub.remove();
  }, [active]);
}
