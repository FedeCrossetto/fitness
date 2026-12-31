import React, { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { usePreventRemove } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { USERNAME_PATTERN, cleanLink, cleanUsername, type SocialMe } from '@reset-fitness/shared';
import { Colors, layout, spacing, typography, useTheme, useThemedStyles } from '../../theme';
import { AppText, Avatar, BottomSheet, Button, CardSkeleton, ErrorState, ListLabel, ListRow, ScreenHeader } from '../../components/common';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { formatShortDate, toISODate } from '../../lib/dates';
import { hapticSuccess } from '../../lib/haptics';
import { supabase } from '../../lib/supabase';
import { pickAvatar, saveAvatar } from '../../services/avatar';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useSocialStore } from '../../stores/socialStore';
import { useUiStore } from '../../stores/uiStore';
import type { ProfileStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<ProfileStackParamList, 'EditProfile'>;
type Form = { name: string; username: string; bio: string; link: string; sex: SocialMe['sex']; birthday: string | null };

const formOf = (me: SocialMe): Form => ({ name: me.name ?? '', username: me.username, bio: me.bio ?? '', link: me.link ?? '', sex: me.sex, birthday: me.birthday });

export function EditProfileScreen({ navigation }: Props): React.JSX.Element {
  const { colors, isDark } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const paddingBottom = useTabBarScrollPadding();
  const userId = useAuthStore((s) => s.session?.user.id);
  const profile = useAuthStore((s) => s.profile);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const { me, failed, loadMe, save } = useSocialStore();
  const [form, setForm] = useState<Form | null>(null);
  /** La foto elegida: se sube recién al guardar. */
  const [photo, setPhoto] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [sheet, setSheet] = useState<'sex' | 'birthday' | null>(null);
  const toast = useUiStore.getState().showToast;

  useEffect(() => { if (!me) void loadMe(); }, [me, loadMe]);
  useEffect(() => {
    if (me) setForm((prev) => prev ?? formOf(me));
  }, [me]);

  const put = (patch: Partial<Form>) => setForm((prev) => prev && { ...prev, ...patch });
  const onAvatar = async () => {
    const uri = await pickAvatar();
    if (uri) setPhoto(uri);
  };

  const saved = useRef(false);
  const dirty = !!photo || (!!form && !!me && JSON.stringify(form) !== JSON.stringify(formOf(me)));
  usePreventRemove(dirty && !saving, ({ data }) => {
    if (saved.current) { navigation.dispatch(data.action); return; }
    Alert.alert(t.social.discard_q, t.social.discard_msg, [
      { text: t.routines.stay, style: 'cancel' },
      { text: t.social.discard, style: 'destructive', onPress: () => navigation.dispatch(data.action) },
    ]);
  });

  const onSave = async () => {
    if (!form || !me || !userId || saving) return;
    const name = form.name.trim();
    const { username } = form;
    const link = cleanLink(form.link);
    if (!name) return toast('error', t.social.name_bad);
    if (!USERNAME_PATTERN.test(username)) return toast('error', t.social.username_bad);
    if (form.link.trim() && !link) return toast('error', t.social.link_bad);
    setSaving(true);
    const result = await save({ username, bio: form.bio.trim() || null, link, sex: form.sex, birthday: form.birthday });
    const renamed = result === 'ok' && name !== me.name ? await supabase.from('profiles').update({ full_name: name }).eq('id', userId) : null;
    if (result !== 'ok' || renamed?.error) {
      setSaving(false);
      return toast('error', result === 'username_taken' ? t.social.username_taken : t.social.action_error);
    }
    const photoOk = !photo || await saveAvatar(userId, photo);
    if (renamed || photo) await Promise.all([refreshProfile(), loadMe()]);
    setSaving(false);
    if (!photoOk) return toast('error', t.profile.avatar_error);
    saved.current = true;
    hapticSuccess();
    toast('success', t.social.saved);
    navigation.goBack();
  };

  if (!form) {
    return (
      <View style={styles.flex}>
        <ScreenHeader title={t.social.edit_profile} />
        {failed ? <ErrorState message={t.social.load_error} onRetry={() => void loadMe()} /> : <View style={styles.pad}><CardSkeleton /></View>}
      </View>
    );
  }

  const field = (label: string, key: 'name' | 'username' | 'bio' | 'link', props: React.ComponentProps<typeof TextInput> = {}) => (
    <View style={styles.field}>
      <AppText variant="body16" color={colors.text.primary} style={styles.label}>{label}</AppText>
      <TextInput value={form[key]} onChangeText={(value) => put({ [key]: key === 'username' ? cleanUsername(value) : value })} placeholderTextColor={colors.text.disabled} accessibilityLabel={label} style={styles.input} {...props} />
    </View>
  );
  const sexLabels = { male: t.social.male, female: t.social.female, other: t.social.other };
  const birthday = form.birthday ? new Date(`${form.birthday}T12:00:00`) : new Date(1995, 0, 1, 12);
  const picker = (
    <DateTimePicker
      value={birthday}
      mode="date"
      display={Platform.OS === 'ios' ? 'spinner' : 'default'}
      themeVariant={isDark ? 'dark' : 'light'}
      maximumDate={new Date()}
      minimumDate={new Date(1920, 0, 1)}
      onChange={(event, date) => {
        if (Platform.OS === 'android') setSheet(null);
        if (event.type === 'set' && date) put({ birthday: toISODate(date) });
      }}
    />
  );

  return (
    <KeyboardAvoidingView style={styles.flex} behavior="padding">
      <ScreenHeader title={t.social.edit_profile} right={<Button size="md" label={t.social.done} loading={saving} disabled={saving} onPress={() => void onSave()} />} />
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={[styles.pad, { paddingBottom }]}>
        <Pressable accessibilityRole="button" disabled={saving} onPress={() => void onAvatar()} style={styles.avatar}>
          <Avatar name={form.name} imageUrl={photo ?? profile?.avatar_url} size={104} />
          <AppText variant="body14SemiBold" color={colors.primary.default}>{t.social.change_picture}</AppText>
        </Pressable>
        <ListLabel>{t.social.public_data}</ListLabel>
        {field(t.social.name, 'name', { maxLength: 80, autoComplete: 'name' })}
        {field(t.social.username, 'username', { maxLength: 30, autoCapitalize: 'none', autoCorrect: false })}
        {field(t.social.bio, 'bio', { maxLength: 160, multiline: true, placeholder: t.social.bio_ph })}
        {field(t.social.link, 'link', { maxLength: 200, autoCapitalize: 'none', autoCorrect: false, keyboardType: 'url', placeholder: t.social.link_ph })}
        <ListLabel>{t.social.private_data}</ListLabel>
        <ListRow label={t.social.sex} value={form.sex ? sexLabels[form.sex] : t.social.not_set} onPress={() => setSheet('sex')} />
        <ListRow label={t.social.birthday} value={form.birthday ? `${formatShortDate(form.birthday)}/${form.birthday.slice(0, 4)}` : t.social.not_set} onPress={() => setSheet('birthday')} />
        <AppText variant="body12" color={colors.text.tertiary} style={styles.note}>{t.social.private_data_note}</AppText>
      </ScrollView>
      <BottomSheet visible={sheet === 'sex'} onClose={() => setSheet(null)} title={t.social.sex}>
        {(['male', 'female', 'other'] as const).map((sex) => <ListRow key={sex} label={sexLabels[sex]} checked={form.sex === sex} onPress={() => { put({ sex }); setSheet(null); }} />)}
      </BottomSheet>
      {Platform.OS === 'ios' ? (
        <BottomSheet visible={sheet === 'birthday'} onClose={() => { put({ birthday: toISODate(birthday) }); setSheet(null); }} title={t.social.birthday}>{picker}</BottomSheet>
      ) : sheet === 'birthday' ? picker : null}
    </KeyboardAvoidingView>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  pad: { paddingHorizontal: layout.screenPadding },
  avatar: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.md },
  field: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 52, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border.default },
  label: { width: 88 },
  input: { flex: 1, paddingVertical: spacing.sm, color: colors.text.primary, fontFamily: typography.body16.fontFamily, fontSize: 16 },
  note: { marginTop: spacing.sm },
});
