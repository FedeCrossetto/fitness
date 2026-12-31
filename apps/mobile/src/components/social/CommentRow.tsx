import React, { useRef } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import type { SharedValue } from 'react-native-reanimated';
import type { SocialComment } from '@reset-fitness/shared';
import { Colors, layout, spacing, useTheme, useThemedStyles } from '../../theme';
import { timeAgo } from '../../lib/ago';
import { hapticWarning } from '../../lib/haptics';
import { useTranslation } from '../../stores/i18nStore';
import { AppText, Avatar } from '../common';
import { DELETE_ACTION_WIDTH, DELETE_RED, SwipeDeleteAction } from '../nutrition/SwipeDeleteAction';

/** El resorte de la librería tarda segundos en quedarse quieto, y recién ahí avisa que se abrió. */
const SPRING = { mass: 1, damping: 42, stiffness: 440 };

interface CommentRowProps {
  comment: SocialComment;
  onOpenUser: () => void;
  onDelete: () => void;
}

/** Un comentario. Si se puede borrar, al deslizarlo a la izquierda aparece el tacho y pregunta antes. */
export function CommentRow({ comment, onOpenUser, onDelete }: CommentRowProps): React.JSX.Element {
  const { colors } = useTheme();
  const styles = useThemedStyles(createStyles);
  const { t } = useTranslation();
  const swipe = useRef<SwipeableMethods>(null);
  const asking = useRef(false);
  const name = comment.user.name || comment.user.username || '';

  const ask = () => {
    if (asking.current) return;
    asking.current = true;
    hapticWarning();
    const close = () => { asking.current = false; swipe.current?.close(); };
    Alert.alert(t.social.comment_delete_q, t.social.comment_delete_msg, [
      { text: t.ui.cancel, style: 'cancel', onPress: close },
      { text: t.social.delete, style: 'destructive', onPress: () => { asking.current = false; onDelete(); } },
    ], { cancelable: true, onDismiss: close });
  };

  const row = (
    <Pressable
      accessibilityRole="text"
      accessibilityActions={comment.can_delete ? [{ name: 'delete', label: t.social.delete }] : undefined}
      onAccessibilityAction={comment.can_delete ? ask : undefined}
      onLongPress={comment.can_delete ? ask : undefined}
      style={styles.row}
    >
      <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={onOpenUser}>
        <Avatar name={name} imageUrl={comment.user.avatar_url} size={36} />
      </Pressable>
      <View style={styles.text}>
        <AppText variant="body12" color={colors.text.tertiary}>
          <AppText variant="body13SemiBold" color={colors.text.primary}>{name}</AppText>  {timeAgo(comment.at, t.social)}
        </AppText>
        <AppText variant="body14" color={colors.text.primary}>{comment.body}</AppText>
      </View>
    </Pressable>
  );
  if (!comment.can_delete) return row;

  return (
    <Swipeable
      ref={swipe}
      containerStyle={styles.swipe}
      renderRightActions={(_progress: SharedValue<number>, translation: SharedValue<number>) => (
        <SwipeDeleteAction translation={translation} label={`${t.social.delete}: ${comment.body}`} onPress={ask} style={styles.action} iconStyle={styles.trash} />
      )}
      onSwipeableOpen={ask}
      animationOptions={SPRING}
      overshootRight={false}
      friction={1.4}
      rightThreshold={DELETE_ACTION_WIDTH / 2}
      dragOffsetFromLeft={20}
      dragOffsetFromRight={-20}
    >
      {row}
    </Swipeable>
  );
}

const createStyles = (colors: Colors) => StyleSheet.create({
  // De borde a borde, para que el rojo llegue hasta el costado de la pantalla.
  swipe: { marginHorizontal: -layout.screenPadding, backgroundColor: DELETE_RED },
  row: { flexDirection: 'row', gap: spacing.sm, paddingVertical: spacing.xs, paddingHorizontal: layout.screenPadding, backgroundColor: colors.background },
  text: { flex: 1, minWidth: 0 },
  action: { width: DELETE_ACTION_WIDTH },
  trash: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: DELETE_RED },
});
