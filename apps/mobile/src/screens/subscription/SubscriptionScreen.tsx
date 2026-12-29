import React, { useCallback, useState } from 'react';
import { Alert, Linking, StyleSheet, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { spacing, useTheme } from '../../theme';
import { Accordion, AppText, Button, Card, CardSkeleton, ErrorState, ListLabel, PaysProTwice } from '../../components/common';
import { useAppActive } from '../../hooks/useAppActive';
import { formatDayMonth, toISODate } from '../../lib/dates';
import { openPlans } from '../../navigation/navigationRef';
import { APPLE_SUBSCRIPTIONS_URL, refreshAppleSubscription } from '../../services/applePro';
import { cancelSubscription, fetchSubscription, isAutoRenewing, isLive, isManualSubscription, periodEnd, type SubscriptionWithPlan } from '../../services/payments';
import { useAccessStore } from '../../stores/accessStore';
import { useAuthStore } from '../../stores/authStore';
import { useTranslation } from '../../stores/i18nStore';
import { useUiStore } from '../../stores/uiStore';
import { SettingsPage } from '../settings/SettingsPage';

/** Mi plan: cuál es, hasta cuándo y cómo cambiarlo o cancelarlo. */
export function SubscriptionScreen(): React.JSX.Element {
  const { colors } = useTheme();
  const { t, i18n } = useTranslation();
  const p = t.plans;
  const userId = useAuthStore((s) => s.session?.user.id);
  const refreshProfile = useAuthStore((s) => s.refreshProfile);
  const withCoach = useAccessStore((s) => s.tier === 'coach');
  const [subscription, setSubscription] = useState<SubscriptionWithPlan | null | undefined>(undefined);
  const [failed, setFailed] = useState(false);
  const [cancelling, setCancelling] = useState(false);

  const load = useCallback(async () => {
    if (!userId) return;
    setFailed(false);
    try {
      setSubscription(await fetchSubscription(userId));
    } catch {
      setFailed(true);
    }
  }, [userId]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));
  // Pudo haberla cancelado en el App Store.
  const byApple = !!subscription?.apple_original_id;
  useAppActive(() => { if (byApple) void refreshAppleSubscription().then(load); });

  const cancel = async (id: string) => {
    setCancelling(true);
    try {
      await cancelSubscription(id);
      await Promise.all([load(), refreshProfile()]);
      useUiStore.getState().showToast('success', p.cancel_ok);
    } catch {
      useUiStore.getState().showToast('error', p.cancel_error);
    } finally {
      setCancelling(false);
    }
  };
  const confirmCancel = (id: string) => Alert.alert(p.cancel, p.cancel_q, [
    { text: p.keep, style: 'cancel' },
    { text: p.cancel, style: 'destructive', onPress: () => void cancel(id) },
  ]);

  const live = subscription && isLive(subscription) ? subscription : null;
  const end = live && periodEnd(live);
  const date = end ? formatDayMonth(toISODate(new Date(end))) : null;
  const renews = !!live && isAutoRenewing(live);
  const when = live && date ? i18n(renews ? p.renews_on : live.status === 'cancelled' ? p.access_until : p.ends_on, { date }) : null;

  return (
    <SettingsPage title={p.mine}>
      {failed ? <ErrorState message={p.mine_error} onRetry={() => void load()} /> : subscription === undefined ? <CardSkeleton /> : (
        <Card style={styles.card}>
          <View style={styles.texts}>
            <AppText variant="h3" color={colors.text.primary}>{live ? live.plan?.name ?? t.profile.plan_active : withCoach ? t.profile.plan_active : p.mine_free}</AppText>
            {when ? <AppText variant="body14" color={colors.text.secondary}>{when}</AppText> : null}
            {live && live.plan?.plan_type !== 'pro' ? <AppText variant="body14" color={colors.text.secondary}>{p.includes_pro}</AppText> : null}
            {live && isManualSubscription(live) ? <AppText variant="body13" color={colors.text.tertiary}>{p.manual}</AppText> : null}
            {!live && !withCoach ? <AppText variant="body14" color={colors.text.secondary}>{p.mine_free_sub}</AppText> : null}
          </View>
          <Button label={live ? p.change : p.see} onPress={() => openPlans({ view: live?.plan?.plan_type === 'pro' || !live ? 'pro' : 'coach' })} fullWidth />
          {live && byApple ? <Button label={p.apple.manage} variant="ghost" onPress={() => void Linking.openURL(APPLE_SUBSCRIPTIONS_URL)} fullWidth />
            : live && renews ? <Button label={p.cancel} variant="ghost" loading={cancelling} onPress={() => confirmCancel(live.id)} fullWidth /> : null}
        </Card>
      )}
      <PaysProTwice />
      <ListLabel>{t.settings.help}</ListLabel>
      <Accordion items={p.faq} />
    </SettingsPage>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: spacing.md, gap: spacing.md },
  texts: { gap: spacing.xxs },
});
