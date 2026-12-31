import React, { useEffect } from 'react';
import type { LogVisibility } from '@reset-fitness/shared';
import { useHasCoach } from '../../stores/accessStore';
import { useTranslation } from '../../stores/i18nStore';
import { useSocialStore } from '../../stores/socialStore';
import { BottomSheet, ListRow } from '../common';

const ICONS = { private: 'lock-closed-outline', coach: 'person-outline', team: 'people-outline', public: 'globe-outline' } as const;

export function useVisibilityLabels(): Record<LogVisibility, string> {
  const { t } = useTranslation();
  return { private: t.settings.only_me, coach: t.settings.coach_too, team: t.settings.team_too, public: t.settings.everyone };
}

interface VisibilitySheetProps {
  visible: boolean;
  value: LogVisibility;
  title: string;
  subtitle?: string;
  onChange: (value: LogVisibility) => void;
  onClose: () => void;
}

/** Quién ve un entrenamiento. Sin coach o sin equipo, esa opción no se ofrece. */
export function VisibilitySheet({ visible, value, title, subtitle, onChange, onClose }: VisibilitySheetProps): React.JSX.Element {
  const { t } = useTranslation();
  const labels = useVisibilityLabels();
  const hasCoach = useHasCoach();
  const me = useSocialStore((s) => s.me);
  const loadMe = useSocialStore((s) => s.loadMe);
  useEffect(() => { if (visible && !me) void loadMe(); }, [visible, me, loadMe]);
  const team = me?.team;
  const options = (['private', 'coach', 'team', 'public'] as const)
    .filter((option) => option === value || (option === 'coach' ? hasCoach : option === 'team' ? !!team : true));
  const everyone = me?.is_private === false ? t.settings.everyone_open
    : team ? t.settings.everyone_followers_team : hasCoach ? t.settings.everyone_followers_coach : t.settings.everyone_followers;
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} subtitle={subtitle}>
      {options.map((option) => (
        <ListRow
          key={option}
          icon={ICONS[option]}
          label={labels[option]}
          sub={option === 'public' ? everyone : option === 'team' ? team ?? undefined : undefined}
          checked={option === value}
          onPress={() => { onChange(option); onClose(); }}
        />
      ))}
    </BottomSheet>
  );
}
