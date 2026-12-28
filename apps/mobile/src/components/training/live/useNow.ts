import { useEffect, useState } from 'react';

/** Reloj de 1 s. Vive en los componentes chicos que lo muestran, para no re-renderizar toda la lista. */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(interval);
  }, []);
  return now;
}
