import { Share } from 'react-native';
import { i, type Translations } from '@reset-fitness/shared';

export function shareText(message: string): void {
  void Share.share({ message }).catch(() => undefined);
}

export function inviteFriend(username: string | undefined, t: Translations['social']): void {
  shareText(i(t.invite_msg, { user: username ?? '' }));
}
