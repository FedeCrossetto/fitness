import { useEffect, useState } from 'react';
import { signedUrls, type PrivateBucket } from '../services/storage';

/** Direcciones temporales de fotos privadas, por ruta. Solo pide las que faltan. */
export function useSignedUrls(bucket: PrivateBucket, paths: string[]): Record<string, string> {
  const [urls, setUrls] = useState<Record<string, string>>({});
  const missing = paths.filter((path) => urls[path] === undefined).join('\n');
  useEffect(() => {
    if (!missing) return;
    let active = true;
    void signedUrls(bucket, missing.split('\n')).then((next) => { if (active) setUrls((current) => ({ ...current, ...next })); });
    return () => { active = false; };
  }, [bucket, missing]);
  return urls;
}
