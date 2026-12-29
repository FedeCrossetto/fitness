import type { ImageSourcePropType } from 'react-native';
import { BUNDLED_3D_VERSION, THUMBS } from '../generated/exercise3dAssets';

const THUMB = /\/talktofit\/([^/]+)\/thumbs\/([a-z0-9-]+)\.webp$/;

/** La imagen de un ejercicio. Las miniaturas 3D vienen con la app; las que se sumen después se bajan una vez. */
export function exerciseImage(url: string): number | ImageSourcePropType & { uri: string } {
  const [, version, id] = THUMB.exec(url) ?? [];
  const bundled = version === BUNDLED_3D_VERSION && id ? THUMBS[id] : undefined;
  return bundled ? bundled() : { uri: url };
}
