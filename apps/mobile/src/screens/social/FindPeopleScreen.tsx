import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, FlatList, Linking, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { matchesSearch, type SocialPerson } from '@reset-fitness/shared';
import { Colors, layout, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { AppText, Avatar, Button, CardSkeleton, Input, ScreenHeader, SegmentedTabs } from '../../components/common';
import { FollowButton } from '../../components/social/FollowButton';
import { PersonRow, useReason } from '../../components/social/PersonRow';
import { SentRequests } from '../../components/social/SentRequests';
import { inviteFriend, inviteMessage } from '../../lib/share';
import { chooseContacts, findContacts, type ContactsResult, type PhoneContact } from '../../services/contacts';
import { fetchPeople } from '../../services/social';
import { useSuggestions } from '../../hooks/useSuggestions';
import { useTabBarScrollPadding } from '../../hooks/useTabBarScrollPadding';
import { useTranslation } from '../../stores/i18nStore';
import { useSocialStore } from '../../stores/socialStore';
import type { SocialStackParamList } from '../../types/navigation';

type Props = NativeStackScreenProps<SocialStackParamList, 'FindPeople'>;

export function FindPeopleScreen({ route }: Props): React.JSX.Element {
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const [tab, setTab] = useState(route.params?.tab === 'contacts' ? 1 : 0);
  return (
    <View style={styles.flex}>
      <ScreenHeader title={t.social.find_people} />
      <View style={styles.tabs}>
        <SegmentedTabs tabs={[t.social.search_tab, t.social.contacts_tab]} activeIndex={tab} onChange={setTab} />
      </View>
      {tab === 0 ? <SearchTab /> : <ContactsTab />}
    </View>
  );
}

function InviteLink(): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const username = useSocialStore((s) => s.me?.username);
  return (
    <Pressable accessibilityRole="button" hitSlop={10} onPress={() => inviteFriend(username, t.social)}>
      <AppText variant="body14SemiBold" color={colors.primary.text}>+ {t.social.invite_friend}</AppText>
    </Pressable>
  );
}

function SearchTab(): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const paddingBottom = useTabBarScrollPadding();
  const me = useSocialStore((s) => s.me);
  const { people, dismiss } = useSuggestions(me?.show_suggestions !== false);
  const reason = useReason();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ query: string; people: SocialPerson[] | null } | null>(null);
  const text = query.trim().replace(/^@/, '');
  const searching = text.length >= 2;

  useEffect(() => {
    if (!searching) return;
    let live = true;
    const timer = setTimeout(() => {
      void fetchPeople('search', { query: text })
        .then((list) => { if (live) setFound({ query: text, people: list }); })
        .catch(() => { if (live) setFound({ query: text, people: null }); });
    }, 300);
    return () => { live = false; clearTimeout(timer); };
  }, [text, searching]);

  const results = searching ? found?.people ?? [] : people ?? [];
  const loading = searching ? found?.query !== text : people === null && me?.show_suggestions !== false;
  const message = searching ? (found?.people === null ? t.social.load_error : t.social.search_empty) : text ? t.social.search_hint : t.social.no_suggestions;

  return (
    <FlatList
      data={results}
      keyExtractor={(person) => person.id}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={[styles.list, { paddingBottom }]}
      renderItem={({ item }) => (
        <PersonRow
          person={item}
          sub={searching ? undefined : reason(item)}
          right={searching ? undefined : (
            <View style={styles.rowRight}>
              <FollowButton person={item} />
              <Pressable accessibilityRole="button" accessibilityLabel={`${t.social.dismiss}: ${item.name || item.username}`} hitSlop={10} onPress={() => dismiss(item.id)}>
                <Ionicons name="close" size={18} color={colors.text.tertiary} />
              </Pressable>
            </View>
          )}
        />
      )}
      ListHeaderComponent={(
        <View style={styles.head}>
          <Input icon="search" value={query} onChangeText={setQuery} placeholder={t.social.search_ph} autoCorrect={false} autoCapitalize="none" returnKeyType="search" />
          {searching ? null : <SentRequests />}
          {searching ? null : (
            <View style={styles.sectionHead}>
              <AppText variant="body14" color={colors.text.secondary} style={styles.grow}>{t.social.suggested}</AppText>
              <InviteLink />
            </View>
          )}
        </View>
      )}
      ListEmptyComponent={loading ? <CardSkeleton /> : <AppText variant="body14" color={colors.text.tertiary} align="center" style={styles.empty}>{message}</AppText>}
    />
  );
}

type Row = { type: 'label'; key: string; text: string } | { type: 'person'; key: string; person: SocialPerson & { contactName: string } } | { type: 'contact'; key: string; contact: PhoneContact };

function ContactsTab(): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const paddingBottom = useTabBarScrollPadding();
  const me = useSocialStore((s) => s.me);
  const save = useSocialStore((s) => s.save);
  const setFollow = useSocialStore((s) => s.setFollow);
  const followById = useSocialStore((s) => s.followById);
  const [result, setResult] = useState<ContactsResult | null>(null);
  const [filter, setFilter] = useState('');
  const live = useRef(true);

  const inSettings = useRef(false);

  const load = useCallback((ask: boolean) => {
    setResult(null);
    void findContacts(ask).then((value) => { if (live.current) setResult(value); });
  }, []);
  useEffect(() => {
    live.current = true;
    load(false);
    // Al volver de Ajustes puede haber cambiado el permiso.
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !inSettings.current) return;
      inSettings.current = false;
      load(false);
    });
    return () => { live.current = false; sub.remove(); };
  }, [load]);

  const openSettings = () => { inSettings.current = true; void Linking.openSettings(); };
  const chooseMore = () => {
    void chooseContacts().then((opened) => {
      if (!live.current) return;
      if (opened) load(false);
      else openSettings();
    });
  };

  const rows = useMemo<Row[]>(() => {
    if (result?.status !== 'ok') return [];
    const people = result.people.filter((person) => matchesSearch(filter, person.name, person.contactName, person.username));
    const others = result.others.filter((contact) => matchesSearch(filter, contact.name));
    return [
      ...(people.length > 0 ? [{ type: 'label' as const, key: 'found', text: t.social.contacts_found }] : []),
      ...people.map((person) => ({ type: 'person' as const, key: person.id, person })),
      ...(others.length > 0 ? [{ type: 'label' as const, key: 'invite', text: t.social.contacts_invite }] : []),
      ...others.map((contact) => ({ type: 'contact' as const, key: `c-${contact.id}`, contact })),
    ];
  }, [result, filter, t]);

  if (!result) return <View style={styles.list}><CardSkeleton /><CardSkeleton /></View>;
  if (result.status !== 'ok') {
    const { status } = result;
    const text = { ask: t.social.contacts_msg, denied: t.social.contacts_denied, rebuild: t.social.contacts_rebuild, error: t.social.load_error }[status];
    return (
      <View style={styles.connect}>
        <Ionicons name="people-outline" size={44} color={colors.text.secondary} />
        <AppText variant="h3" color={colors.text.primary} align="center">{t.social.contacts_title}</AppText>
        <AppText variant="body14" color={colors.text.secondary} align="center">{text}</AppText>
        {status === 'ask' ? <Button label={t.social.contacts_connect} onPress={() => load(true)} fullWidth /> : null}
        {status === 'denied' ? <Button label={t.social.open_settings} onPress={openSettings} fullWidth /> : null}
        {status === 'error' ? <Button label={t.ui.retry} onPress={() => load(false)} fullWidth /> : null}
        <InviteLink />
        <View style={styles.sent}><SentRequests /></View>
      </View>
    );
  }

  // Compartió algunos contactos y todavía no eligió ninguno.
  if (result.limited && result.people.length + result.others.length === 0) {
    return (
      <View style={styles.connect}>
        <Ionicons name="people-outline" size={44} color={colors.text.secondary} />
        <AppText variant="h3" color={colors.text.primary} align="center">{t.social.contacts_title}</AppText>
        <AppText variant="body14" color={colors.text.secondary} align="center">{t.social.contacts_choose_msg}</AppText>
        <Button label={t.social.contacts_choose} onPress={chooseMore} fullWidth />
        <InviteLink />
      </View>
    );
  }

  const toFollow = result.people.filter((person) => (followById[person.id] ?? person.follow) === 'none');
  const invite = (contact: PhoneContact) => {
    const text = encodeURIComponent(inviteMessage(me?.username, t.social));
    // iOS separa el texto con "&", Android con "?": "?&body=" lo entienden los dos.
    if (contact.phone) void Linking.openURL(`sms:${contact.phone.replace(/[^\d+]/g, '')}?&body=${text}`).catch(() => inviteFriend(me?.username, t.social));
    else inviteFriend(me?.username, t.social);
  };

  return (
    <FlatList
      data={rows}
      keyExtractor={(row) => row.key}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      contentContainerStyle={[styles.list, { paddingBottom }]}
      ListHeaderComponent={(
        <View style={styles.head}>
          <Input icon="search" value={filter} onChangeText={setFilter} placeholder={t.social.contacts_search} autoCorrect={false} />
          {result.limited ? (
            <Pressable accessibilityRole="button" hitSlop={10} onPress={chooseMore}>
              <AppText variant="body13" color={colors.text.tertiary}>{t.social.contacts_limited} <AppText variant="body13SemiBold" color={colors.primary.text}>{t.social.contacts_more}</AppText></AppText>
            </Pressable>
          ) : null}
          {me && !me.discoverable ? (
            <View style={styles.discover}>
              <View style={styles.grow}>
                <AppText variant="body14SemiBold" color={colors.text.primary}>{t.social.discover_title}</AppText>
                <AppText variant="body13" color={colors.text.secondary}>{t.social.discover_msg}</AppText>
              </View>
              <Button size="md" label={t.social.discover_on} onPress={() => void save({ discoverable: true })} />
            </View>
          ) : null}
          {filter ? null : <SentRequests />}
          {result.people.length === 0 ? <AppText variant="body14" color={colors.text.tertiary}>{t.social.contacts_none}</AppText> : null}
        </View>
      )}
      renderItem={({ item }) => {
        if (item.type === 'label') {
          return (
            <View style={styles.sectionHead}>
              <AppText variant="body14" color={colors.text.secondary} style={styles.grow}>{item.text}</AppText>
              {item.key === 'found' && toFollow.length > 1 ? (
                <Pressable accessibilityRole="button" hitSlop={10} onPress={() => { for (const person of toFollow) void setFollow(person, true); }}>
                  <AppText variant="body14SemiBold" color={colors.primary.text}>{t.social.follow_all}</AppText>
                </Pressable>
              ) : null}
            </View>
          );
        }
        if (item.type === 'person') return <PersonRow person={item.person} sub={item.person.contactName} />;
        return (
          <View style={styles.contact}>
            <Avatar name={item.contact.name} size={48} />
            <View style={styles.grow}>
              <AppText variant="body16Medium" color={colors.text.primary} numberOfLines={1}>{item.contact.name}</AppText>
              <AppText variant="body13" color={colors.text.tertiary} numberOfLines={1}>{item.contact.phone ?? item.contact.email}</AppText>
            </View>
            <Button size="md" variant="secondary" label={t.social.invite} onPress={() => invite(item.contact)} />
          </View>
        );
      }}
      ListEmptyComponent={<AppText variant="body14" color={colors.text.tertiary} align="center" style={styles.empty}>{t.social.contacts_empty}</AppText>}
    />
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  tabs: { paddingHorizontal: layout.screenPadding, paddingBottom: spacing.sm },
  list: { paddingHorizontal: layout.screenPadding },
  head: { gap: spacing.sm, paddingBottom: spacing.xs },
  sectionHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingTop: spacing.sm, paddingBottom: spacing.xxs },
  grow: { flex: 1, minWidth: 0 },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  empty: { paddingVertical: spacing.xl },
  connect: { flex: 1, alignItems: 'center', gap: spacing.md, paddingHorizontal: layout.screenPadding, paddingTop: spacing.xxl },
  sent: { alignSelf: 'stretch', marginTop: spacing.lg },
  discover: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border.default },
  contact: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
});
