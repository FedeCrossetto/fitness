import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import type { SocialPerson } from '@reset-fitness/shared';
import { spacing, useTheme } from '../../theme';
import { fetchSentRequests } from '../../services/social';
import { useTranslation } from '../../stores/i18nStore';
import { useSocialStore } from '../../stores/socialStore';
import { AppText } from '../common';
import { PersonRow } from './PersonRow';

/** A quienes les pedí seguir y todavía no me aceptaron. Se actualiza al pedir o cancelar desde cualquier lado. */
export function SentRequests({ title }: { title?: string }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const focused = useIsFocused();
  const followById = useSocialStore((s) => s.followById);
  const [people, setPeople] = useState<SocialPerson[]>([]);

  useEffect(() => {
    if (!focused) return;
    let live = true;
    void fetchSentRequests().then((list) => { if (live) setPeople(list); }).catch(() => undefined);
    return () => { live = false; };
  }, [focused, followById]);

  const waiting = people.filter((person) => (followById[person.id] ?? person.follow) === 'pending');
  if (waiting.length === 0) return null;
  return (
    <View style={styles.wrap}>
      <AppText variant="body14" color={colors.text.secondary}>{t.social.sent_title}</AppText>
      {waiting.map((person) => <PersonRow key={person.id} person={person} />)}
      <AppText variant="body12" color={colors.text.tertiary}>{t.social.sent_sub}</AppText>
      {title ? <AppText variant="body14" color={colors.text.secondary} style={styles.next}>{title}</AppText> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingBottom: spacing.xs },
  next: { marginTop: spacing.lg },
});
