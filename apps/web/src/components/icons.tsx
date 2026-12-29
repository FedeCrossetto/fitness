type IconProps = { size?: number; className?: string };

const base = (size: number, className?: string) => ({
  width: size,
  height: size,
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  className,
});

export function MenuIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

export function GridIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}

export function BrushIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <path d="M3 21c2.5 0 4-1.5 4-4 0-1.1-.9-2-2-2s-2 .9-2 2c0 1-.5 1.5-1 2 .8.5 0 2 1 2Z" />
      <path d="m10 15 8.5-8.5a2.12 2.12 0 0 0-3-3L7 12" />
    </svg>
  );
}

export function UsersIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13a4 4 0 0 1 0 7.75" />
    </svg>
  );
}

export function DumbbellIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <path d="m6.5 6.5 11 11" />
      <path d="m21 21-1-1" />
      <path d="m3 3 1 1" />
      <path d="m18 22 4-4" />
      <path d="m2 6 4-4" />
      <path d="m3 10 7-7" />
      <path d="m14 21 7-7" />
    </svg>
  );
}

export function LogOutIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

export function SearchIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <circle cx="11" cy="11" r="8" />
      <path d="m21 21-4.3-4.3" />
    </svg>
  );
}

export function CheckIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <polyline points="20 6 9 17 4 12" />
    </svg>
  );
}

export function ArrowUpIcon({ size = 14, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <line x1="12" y1="19" x2="12" y2="5" />
      <polyline points="5 12 12 5 19 12" />
    </svg>
  );
}

export function MessageIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

export function HeartIcon({ size = 18, className, filled }: IconProps & { filled?: boolean }): React.JSX.Element {
  return (
    <svg {...base(size, className)} fill={filled ? 'currentColor' : 'none'}>
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 1 0-7.78 7.78L12 21l8.84-8.61a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  );
}

export function LikeIcon({ size = 18, className, filled }: IconProps & { filled?: boolean }): React.JSX.Element {
  return (
    <svg {...base(size, className)} fill={filled ? 'currentColor' : 'none'}>
      <path d="M3 10.6h3.2c.6 0 1 .4 1 1V20c0 .6-.4 1-1 1H3c-.6 0-1-.4-1-1v-8.4c0-.6.4-1 1-1z" />
      <path d="M10.2 10.6 13 3.4c.2-.6.7-.9 1.3-.9 1.5 0 2.7 1.2 2.7 2.7V9h3.3c1.4 0 2.4 1.3 2.1 2.6l-1.7 7.3c-.3 1.2-1.3 2.1-2.6 2.1h-5.9c-.7 0-1.3-.2-1.8-.6l-.2-.2z" />
    </svg>
  );
}

export function ShareIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7" />
      <polyline points="16 6 12 2 8 6" />
      <line x1="12" y1="2" x2="12" y2="15" />
    </svg>
  );
}

export function BellIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

export function CalendarIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
      <line x1="16" y1="2" x2="16" y2="6" />
      <line x1="8" y1="2" x2="8" y2="6" />
      <line x1="3" y1="10" x2="21" y2="10" />
    </svg>
  );
}

export function GroupsIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <circle cx="8.5" cy="8" r="3.25" />
      <circle cx="15.5" cy="8" r="3.25" />
      <circle cx="12" cy="13" r="3.25" />
      <path d="M4 20v-.75A3.75 3.75 0 0 1 7.75 15.5H9" />
      <path d="M20 20v-.75A3.75 3.75 0 0 0 16.25 15.5H15" />
    </svg>
  );
}

export function TrophyIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6" />
      <path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18" />
      <path d="M4 22h16" />
      <path d="M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22" />
      <path d="M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22" />
      <path d="M18 2H6v7a6 6 0 0 0 12 0V2z" />
    </svg>
  );
}

export function CreditCardIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <rect x="1" y="4" width="22" height="16" rx="2" ry="2" />
      <line x1="1" y1="10" x2="23" y2="10" />
    </svg>
  );
}

export function BookOpenIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
      <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
    </svg>
  );
}

export function NutritionIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <path d="M12 20.94c1.5 0 2.75 1.06 4 1.06 3 0 6-8 6-12.22A4.91 4.91 0 0 0 17 5c-2.22 0-4 1.44-5 2-1-.56-2.78-2-5-2a4.9 4.9 0 0 0-5 4.78C2 14 5 22 8 22c1.25 0 2.5-1.06 4-1.06Z" />
      <path d="M12 7V4" />
      <path d="M9.5 4.5C10 3 11 2.5 12 2.5" />
    </svg>
  );
}

export function SettingsIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

export function PlusIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <line x1="12" y1="5" x2="12" y2="19" />
      <line x1="5" y1="12" x2="19" y2="12" />
    </svg>
  );
}

export function ChevronDownIcon({ size = 16, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <polyline points="6 9 12 15 18 9" />
    </svg>
  );
}

export function ChevronRightIcon({ size = 16, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

export function TrashIcon({ size = 16, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
  );
}

export function MegaphoneIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <path d="m3 11 19-9-9 19-2-8-8-2z" />
    </svg>
  );
}

export function PuzzleIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <path d="M19.439 7.85c-.049.322.059.648.289.878l1.568 1.568c.47.47.706 1.087.706 1.704s-.235 1.233-.706 1.704l-1.611 1.611a.98.98 0 0 1-.837.276c-.47-.07-.802-.48-.968-.925a2.501 2.501 0 1 0-3.214 3.214c.446.166.855.497.925.968a.979.979 0 0 1-.276.837l-1.61 1.61a2.404 2.404 0 0 1-1.705.707 2.402 2.402 0 0 1-1.704-.706l-1.568-1.568a1.026 1.026 0 0 0-.877-.29c-.493.074-.84.504-1.02.968a2.5 2.5 0 1 1-3.237-3.237c.464-.18.894-.527.967-1.02a1.026 1.026 0 0 0-.289-.877l-1.568-1.568A2.402 2.402 0 0 1 1.998 12c0-.617.236-1.234.706-1.704L4.23 8.77c.24-.24.581-.353.917-.303.515.077.877.528 1.073 1.01a2.5 2.5 0 1 0 3.259-3.259c-.482-.196-.933-.558-1.01-1.073-.05-.336.062-.676.303-.917l1.525-1.525A2.402 2.402 0 0 1 12 2c.617 0 1.234.236 1.704.706l1.568 1.568c.23.23.556.338.877.29.493-.074.84-.504 1.02-.968a2.5 2.5 0 1 1 3.237 3.237c-.464.18-.894.527-.967 1.02z" />
    </svg>
  );
}

export function TeamIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <path d="M12 2a5 5 0 1 0 5 5 5 5 0 0 0-5-5zm0 8a3 3 0 1 1 3-3 3 3 0 0 1-3 3zm9 11v-1a7 7 0 0 0-7-7h-4a7 7 0 0 0-7 7v1h2v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1z" />
    </svg>
  );
}

export function FolderIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <path d="M4 20a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h5l2 2.5h7a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2z" />
    </svg>
  );
}

export function TrendingUpIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
      <polyline points="16 7 22 7 22 13" />
    </svg>
  );
}

export function GripIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)} fill="currentColor" stroke="none">
      <circle cx="9" cy="5" r="1.6" />
      <circle cx="15" cy="5" r="1.6" />
      <circle cx="9" cy="12" r="1.6" />
      <circle cx="15" cy="12" r="1.6" />
      <circle cx="9" cy="19" r="1.6" />
      <circle cx="15" cy="19" r="1.6" />
    </svg>
  );
}

export function MoreVerticalIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)} fill="currentColor" stroke="none">
      <circle cx="12" cy="5" r="1.9" />
      <circle cx="12" cy="12" r="1.9" />
      <circle cx="12" cy="19" r="1.9" />
    </svg>
  );
}

export function DropletIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <path d="M12 2.7s6.5 7.1 6.5 11.6a6.5 6.5 0 0 1-13 0C5.5 9.8 12 2.7 12 2.7Z" />
      <path d="M9 15.3a3 3 0 0 0 3 2.7" />
    </svg>
  );
}

export function FootstepsIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <path d="M8.5 3.5c1.4 0 2.3 1.1 2.3 3s-.6 3.3-.6 5-.7 3-2.3 3S5 13.6 5 11.9c0-1.9.3-3.4.9-5.4.4-1.4 1.2-3 2.6-3Z" />
      <circle cx="9.6" cy="4.4" r=".4" fill="currentColor" stroke="none" />
      <path d="M15.5 9.5c1.4 0 2.3 1.1 2.3 3s-.6 3.3-.6 5-.7 3-2.3 3-2.9-.9-2.9-2.6c0-1.9.3-3.4.9-5.4.4-1.4 1.2-3 2.6-3Z" />
      <circle cx="16.6" cy="10.4" r=".4" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function PlateIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="4.5" />
    </svg>
  );
}

export function StarIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <path d="M12 2.5l2.9 6 6.6.7-4.9 4.5 1.4 6.5L12 16.9l-5.9 3.3 1.4-6.5-4.9-4.5 6.6-.7Z" />
    </svg>
  );
}

export function TimerIcon({ size = 18, className }: IconProps): React.JSX.Element {
  return (
    <svg {...base(size, className)}>
      <line x1="10" y1="2" x2="14" y2="2" />
      <circle cx="12" cy="14" r="8" />
      <line x1="12" y1="14" x2="12" y2="10" />
    </svg>
  );
}
