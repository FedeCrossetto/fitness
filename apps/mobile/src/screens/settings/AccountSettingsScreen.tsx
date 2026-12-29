import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { parsePhoneNumber } from 'awesome-phonenumber';
import { spacing } from '../../theme';
import { BottomSheet, Button, Input, ListRow } from '../../components/common';
import { useBiometricLock } from '../../hooks/useBiometricLock';
import { supabase } from '../../lib/supabase';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useUiStore } from '../../stores/uiStore';
import { SettingsPage } from './SettingsPage';

export function AccountSettingsScreen(): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const s = t.settings;
  const email = useAuthStore((state) => state.session?.user.email) ?? '';
  const profile = useAuthStore((state) => state.profile);
  const refreshProfile = useAuthStore((state) => state.refreshProfile);
  const resetPassword = useAuthStore((state) => state.resetPassword);
  const deleteAccount = useAuthStore((state) => state.deleteAccount);
  const biometric = useBiometricLock();
  const [phone, setPhone] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const toast = useUiStore.getState().showToast;

  const savePhone = async () => {
    if (phone === null || !profile || saving) return;
    const text = phone.trim();
    const parsed = parsePhoneNumber(text.startsWith('+') ? text : `+${text}`);
    if (text && !parsed.valid) { setError(s.phone_bad); return; }
    setSaving(true);
    const { error: failed } = await supabase.from('profiles').update({ phone: text ? parsed.number!.international : null }).eq('id', profile.id);
    setSaving(false);
    if (failed) { setError(t.social.action_error); return; }
    setPhone(null);
    await refreshProfile();
  };

  const onPassword = () => Alert.alert(s.change_password, i18n(s.password_q, { email }), [
    { text: t.ui.cancel, style: 'cancel' },
    {
      text: s.send,
      onPress: () => void resetPassword(email).then((result) => {
        if (result.status === 'sent') toast('success', s.password_sent);
        else if (result.status === 'oauth') toast('info', i18n(s.password_oauth, { p: result.provider === 'apple' ? 'Apple' : 'Google' }));
        else toast('error', t.social.action_error);
      }),
    },
  ]);

  const onDelete = () => Alert.alert(s.delete_account, s.delete_q, [
    { text: t.ui.cancel, style: 'cancel' },
    {
      text: s.delete_account,
      style: 'destructive',
      onPress: () => {
        setDeleting(true);
        void deleteAccount().then((done) => {
          if (done) return;
          setDeleting(false);
          toast('error', s.delete_error);
        });
      },
    },
  ]);

  return (
    <SettingsPage title={s.account}>
      <ListRow label={s.email} value={email} />
      <ListRow label={s.phone} value={profile?.phone || s.phone_none} onPress={() => { setError(null); setPhone(profile?.phone ?? ''); }} />
      <ListRow label={s.change_password} onPress={onPassword} />
      <ListRow
        label={s.biometric}
        sub={biometric.supported ? s.biometric_sub : s.biometric_none}
        toggle={{ value: biometric.supported && biometric.enabled, disabled: !biometric.supported, onChange: () => void biometric.toggle() }}
      />
      {profile?.role === 'client' ? <ListRow label={s.delete_account} value={deleting ? s.deleting : undefined} danger onPress={deleting ? undefined : onDelete} /> : null}
      <BottomSheet visible={phone !== null} onClose={() => setPhone(null)} title={s.phone_edit}>
        <View style={{ gap: spacing.md }}>
          <Input value={phone ?? ''} onChangeText={setPhone} placeholder={s.phone_ph} keyboardType="phone-pad" autoComplete="tel" autoFocus error={error} />
          <Button label={s.save} loading={saving} disabled={saving} onPress={() => void savePhone()} fullWidth />
        </View>
      </BottomSheet>
    </SettingsPage>
  );
}
