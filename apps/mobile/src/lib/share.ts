import { Share } from 'react-native';
import { i, type Translations } from '@reset-fitness/shared';

export function shareText(message: string): void {
  void Share.share({ message }).catch(() => undefined);
}

/** Página para bajar la app. Cambiarla al publicar en las tiendas: ver GO_LIVE.md. */
const DOWNLOAD_URL = 'https://www.alegerezcoach.com/';

export function inviteMessage(username: string | undefined, t: Translations['social']): string {
  return i(t.invite_msg, { user: username ?? '', link: DOWNLOAD_URL });
}

export function inviteFriend(username: string | undefined, t: Translations['social']): void {
  shareText(inviteMessage(username, t));
}
