import React from 'react';
import type { LogVisibility } from '@reset-fitness/shared';
import { useHasCoach } from '../../stores/accessStore';
import { useTranslation } from '../../stores/i18nStore';
import { useSocialStore } from '../../stores/socialStore';
import { BottomSheet, ListRow } from '../common';

const ICONS = { private: 'lock-closed-outline', coach: 'person-outline', public: 'people-outline' } as const;

export function useVisibilityLabels(): Record<LogVisibility, string> {
  const { t } = useTranslation();
  return { private: t.settings.only_me, coach: t.settings.coach_too, public: t.settings.everyone };
}

interface VisibilitySheetProps {
  visible: boolean;
  value: LogVisibility;
  title: string;
  subtitle?: string;
  onChange: (value: LogVisibility) => void;
  onClose: () => void;
}

/** Quién ve un entrenamiento. Sin coach, esa opción no se ofrece. */
export function VisibilitySheet({ visible, value, title, subtitle, onChange, onClose }: VisibilitySheetProps): React.JSX.Element {
  const { t } = useTranslation();
  const labels = useVisibilityLabels();
  const hasCoach = useHasCoach();
  const open = useSocialStore((s) => s.me?.is_private === false);
  const options = (['private', 'coach', 'public'] as const).filter((option) => option !== 'coach' || hasCoach || value === 'coach');
  return (
    <BottomSheet visible={visible} onClose={onClose} title={title} subtitle={subtitle}>
      {options.map((option) => (
        <ListRow
          key={option}
          icon={ICONS[option]}
          label={labels[option]}
          sub={option === 'public' ? (open ? t.settings.everyone_open : hasCoach ? t.settings.everyone_followers_coach : t.settings.everyone_followers) : undefined}
          checked={option === value}
          onPress={() => { onChange(option); onClose(); }}
        />
      ))}
    </BottomSheet>
  );
}
