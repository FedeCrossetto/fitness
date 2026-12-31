import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useVideoPlayer, VideoAirPlayButton, VideoView } from 'expo-video';
import { exerciseVideo } from '@reset-fitness/shared';
import { Colors, radius, spacing, useTheme, useThemedStyles } from '../../theme';
import { useTranslation } from '../../stores/i18nStore';
import { exerciseVideoUri } from '../../services/exerciseVideos';
import { AppText, IconButton } from '../common';

interface ExerciseVideoProps {
  videoUrl: string;
  /** Portada: se ve hasta que arranca el video. */
  poster?: string | null;
  playing?: boolean;
  /** Con barra para adelantar, pantalla completa y sonido desde el principio. Sin esto va mudo y en bucle. */
  controls?: boolean;
  style?: StyleProp<ViewStyle>;
}

/** Video de un ejercicio que subió el entrenador. De fondo va mudo; al abrirlo para verlo, con sonido. */
export function ExerciseVideo({ videoUrl, poster, playing = true, controls = false, style }: ExerciseVideoProps): React.JSX.Element {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const styles = useThemedStyles(createStyles);
  const video = exerciseVideo(videoUrl);
  const path = video?.kind === 'file' ? video.path : null;
  const [local, setLocal] = useState<{ path: string; uri: string | null } | null>(null);

  useEffect(() => {
    if (!path) return;
    let active = true;
    void exerciseVideoUri(path).then((uri) => { if (active) setLocal({ path, uri }); });
    return () => { active = false; };
  }, [path]);

  const cover = poster ? <Image source={{ uri: poster }} style={StyleSheet.absoluteFill} contentFit="contain" cachePolicy="memory-disk" /> : null;

  if (video?.kind === 'youtube') {
    return (
      <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(video.url)} style={[styles.wrap, style]}>
        {cover}
        <View style={styles.badge}>
          <Ionicons name="logo-youtube" size={20} color="#fff" />
          <AppText variant="body14SemiBold" color="#fff">{t.training.watch_youtube}</AppText>
        </View>
      </Pressable>
    );
  }

  const uri = video?.kind === 'link' ? video.url : local?.path === path ? local?.uri : undefined;
  return (
    <View style={[styles.wrap, style]}>
      {cover}
      {uri ? <Player key={uri} uri={uri} playing={playing} controls={controls} />
        : uri === undefined ? (cover ? null : <ActivityIndicator color={colors.text.tertiary} />)
          : cover ? null : <Ionicons name="cloud-offline-outline" size={32} color={colors.text.tertiary} />}
    </View>
  );
}

function Player({ uri, playing, controls }: { uri: string; playing: boolean; controls: boolean }): React.JSX.Element {
  const { t } = useTranslation();
  const [sound, setSound] = useState(controls);
  const player = useVideoPlayer(uri, (created) => {
    created.loop = true;
    created.muted = !controls;
    // La música de otra app baja mientras suena el video, no se corta.
    created.audioMixingMode = controls ? 'duckOthers' : 'mixWithOthers';
    created.allowsExternalPlayback = true;
  });
  // Una vez que se pudo ver, queda a la vista. Se pregunta también al montar: un archivo ya guardado
  // puede estar listo antes de que se escuche el aviso, y la portada lo taparía para siempre.
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const check = () => { if (player.status === 'readyToPlay') setReady(true); };
    const sub = player.addListener('statusChange', check);
    check();
    return () => sub.remove();
  }, [player]);

  // El reproductor se maneja escribiéndole las propiedades: así es la API de expo-video.
  // eslint-disable-next-line react-hooks/immutability
  useEffect(() => { player.muted = !sound; }, [player, sound]);
  useEffect(() => { if (playing) player.play(); else player.pause(); }, [player, playing, ready]);

  return (
    <>
      <VideoView
        player={player}
        // Hasta tener el primer cuadro se ve la portada, no un rectángulo negro.
        style={[staticStyles.video, !ready && staticStyles.hidden]}
        contentFit="contain"
        nativeControls={controls}
        onFirstFrameRender={() => setReady(true)}
        surfaceType="textureView"
      />
      {/* Los controles de iPhone y los del navegador ya traen el suyo. */}
      {controls && Platform.OS === 'android' ? (
        <IconButton
          icon={sound ? 'volume-high' : 'volume-mute'}
          onPress={() => setSound(!sound)}
          accessibilityLabel={sound ? t.training.sound_off : t.training.sound_on}
          color="#fff"
          backgroundColor="rgba(0,0,0,0.55)"
          style={staticStyles.sound}
        />
      ) : null}
    </>
  );
}

/** Elegir una tele con AirPlay: el video se ve ahí. Solo iPhone; en Android se duplica la pantalla desde el teléfono. */
export function TvButton({ style }: { style?: StyleProp<ViewStyle> }): React.JSX.Element | null {
  const { colors } = useTheme();
  const { t } = useTranslation();
  if (Platform.OS !== 'ios') return null;
  return (
    <View style={[staticStyles.tv, { backgroundColor: colors.surface.elevated }, style]}>
      <VideoAirPlayButton tint={colors.text.primary} activeTint={colors.primary.default} prioritizeVideoDevices accessibilityLabel={t.training.watch_tv} style={staticStyles.tvIcon} />
    </View>
  );
}

const staticStyles = StyleSheet.create({
  tv: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  tvIcon: { width: 32, height: 32 },
  video: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  hidden: { opacity: 0 },
  sound: { position: 'absolute', top: spacing.sm, right: spacing.sm, borderWidth: 0 },
});

const createStyles = (colors: Colors) => StyleSheet.create({
  wrap: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: colors.surface.elevated },
  badge: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    borderRadius: radius.pill, backgroundColor: 'rgba(0,0,0,0.7)',
  },
});
