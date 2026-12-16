import React from 'react';
import { 
  Home, 
  Building2, 
  BookOpen, 
  Coffee, 
  Laptop, 
  Briefcase, 
  GraduationCap, 
  Trees, 
  Sparkles, 
  Compass, 
  Atom,
  MapPin,
  LucideIcon
} from 'lucide-react';
import { cn } from '../../lib/utils';

export interface LocationIconOption {
  id: string;
  name: string;
  Icon: LucideIcon;
  colorClass: string;
  hex: string;
}

/**
 * Scheme 2 · Cool Brand Outer palette for physical Locations (outer ring & desk bars).
 * Uses Scholar's Dungeon's native luminous cool brand accents (indigo / sky / purple / pink /
 * cyan / violet / teal / slate) while inner-ring Tags span the full vivid spectrum
 * (emerald / blue / rose / amber / orange / violet / fuchsia / lime).
 * Each icon maps 1-to-1 to its exact hex color.
 */
export const LOCATION_ICON_OPTIONS: LocationIconOption[] = [
  { id: 'home', name: 'Home / Room', Icon: Home, colorClass: 'text-sky-400', hex: '#38BDF8' },
  { id: 'building', name: 'Lab / Office', Icon: Building2, colorClass: 'text-indigo-500', hex: '#6366F1' },
  { id: 'book', name: 'Library / Study', Icon: BookOpen, colorClass: 'text-purple-400', hex: '#C084FC' },
  { id: 'coffee', name: 'Cafe / Break', Icon: Coffee, colorClass: 'text-pink-400', hex: '#F472B6' },
  { id: 'laptop', name: 'Tech / Desk', Icon: Laptop, colorClass: 'text-cyan-400', hex: '#22D3EE' },
  { id: 'briefcase', name: 'Work / Business', Icon: Briefcase, colorClass: 'text-indigo-400', hex: '#818CF8' },
  { id: 'graduation-cap', name: 'Campus / School', Icon: GraduationCap, colorClass: 'text-violet-400', hex: '#A78BFA' },
  { id: 'trees', name: 'Park / Outdoor', Icon: Trees, colorClass: 'text-teal-400', hex: '#2DD4BF' },
  { id: 'sparkles', name: 'Focus / Quiet', Icon: Sparkles, colorClass: 'text-blue-400', hex: '#60A5FA' },
  { id: 'compass', name: 'Base / Studio', Icon: Compass, colorClass: 'text-indigo-300', hex: '#A5B4FC' },
  { id: 'atom', name: 'Science / Research', Icon: Atom, colorClass: 'text-sky-300', hex: '#7DD3FC' },
  { id: 'map-pin', name: 'General / Other', Icon: MapPin, colorClass: 'text-slate-400', hex: '#94A3B8' },
];

export function resolveLocationHex(locName?: string, customIcons?: Record<string, string>): string {
  return resolveLocationIconOption(locName, customIcons).hex;
}

export function resolveLocationIconOption(locName?: string, customIcons?: Record<string, string>): LocationIconOption {
  if (locName && customIcons && customIcons[locName]) {
    const iconId = customIcons[locName];
    const found = LOCATION_ICON_OPTIONS.find(opt => opt.id === iconId);
    if (found) return found;
  }

  const lower = (locName || '').toLowerCase().trim();
  if (lower.includes('home') || lower.includes('house') || lower.includes('dorm') || lower.includes('room')) {
    return LOCATION_ICON_OPTIONS.find(opt => opt.id === 'home')!;
  }
  if (lower.includes('lab') || lower.includes('office') || lower.includes('desk') || lower.includes('work') || lower.includes('building')) {
    return LOCATION_ICON_OPTIONS.find(opt => opt.id === 'building')!;
  }
  if (lower.includes('lib') || lower.includes('study') || lower.includes('book') || lower.includes('read')) {
    return LOCATION_ICON_OPTIONS.find(opt => opt.id === 'book')!;
  }
  if (lower.includes('cafe') || lower.includes('coffee') || lower.includes('tea') || lower.includes('bar')) {
    return LOCATION_ICON_OPTIONS.find(opt => opt.id === 'coffee')!;
  }
  if (lower.includes('laptop') || lower.includes('code') || lower.includes('tech') || lower.includes('pc') || lower.includes('mac')) {
    return LOCATION_ICON_OPTIONS.find(opt => opt.id === 'laptop')!;
  }
  if (lower.includes('job') || lower.includes('business') || lower.includes('firm') || lower.includes('corp')) {
    return LOCATION_ICON_OPTIONS.find(opt => opt.id === 'briefcase')!;
  }
  if (lower.includes('school') || lower.includes('campus') || lower.includes('univ') || lower.includes('class') || lower.includes('acad')) {
    return LOCATION_ICON_OPTIONS.find(opt => opt.id === 'graduation-cap')!;
  }
  if (lower.includes('park') || lower.includes('tree') || lower.includes('nature') || lower.includes('garden') || lower.includes('outdoor')) {
    return LOCATION_ICON_OPTIONS.find(opt => opt.id === 'trees')!;
  }
  if (lower.includes('zen') || lower.includes('quiet') || lower.includes('star') || lower.includes('sparkle') || lower.includes('meditat')) {
    return LOCATION_ICON_OPTIONS.find(opt => opt.id === 'sparkles')!;
  }
  if (lower.includes('studio') || lower.includes('base') || lower.includes('compass')) {
    return LOCATION_ICON_OPTIONS.find(opt => opt.id === 'compass')!;
  }
  if (lower.includes('atom') || lower.includes('physic') || lower.includes('chem') || lower.includes('science') || lower.includes('research')) {
    return LOCATION_ICON_OPTIONS.find(opt => opt.id === 'atom')!;
  }

  return LOCATION_ICON_OPTIONS.find(opt => opt.id === 'map-pin')!;
}

interface LocationIconProps {
  locName?: string;
  iconId?: string;
  customIcons?: Record<string, string>;
  size?: number;
  className?: string;
}

export const LocationIcon: React.FC<LocationIconProps> = ({
  locName,
  iconId,
  customIcons,
  size = 14,
  className
}) => {
  let option: LocationIconOption | undefined;
  if (iconId) {
    option = LOCATION_ICON_OPTIONS.find(opt => opt.id === iconId);
  }
  if (!option) {
    option = resolveLocationIconOption(locName, customIcons);
  }

  const { Icon, hex } = option;
  // Preserve explicit caller text color overrides (e.g. muted inactive state `text-slate-500`)
  const hasExplicitTextColor = /\btext-/.test(className || '');
  return (
    <Icon
      size={size}
      style={hasExplicitTextColor ? undefined : { color: hex }}
      className={cn('shrink-0', className)}
    />
  );
};

interface LocationIconPickerProps {
  selectedIconId: string;
  onSelectIcon: (iconId: string) => void;
  className?: string;
}

export const LocationIconPicker: React.FC<LocationIconPickerProps> = ({
  selectedIconId,
  onSelectIcon,
  className
}) => {
  return (
    <div className={cn("grid grid-cols-6 sm:grid-cols-12 gap-1.5 p-1.5 rounded-xl border border-slate-700/60 bg-slate-950/40 justify-items-center", className)}>
      {LOCATION_ICON_OPTIONS.map(opt => {
        const isSelected = selectedIconId === opt.id;
        const { Icon, hex } = opt;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onSelectIcon(opt.id)}
            title={opt.name}
            className={cn(
              "w-7.5 h-7.5 rounded-lg border transition-all flex items-center justify-center cursor-pointer",
              isSelected
                ? "bg-slate-800 border-indigo-500 shadow-sm scale-105 ring-1 ring-indigo-500/50"
                : "bg-transparent border-transparent hover:bg-slate-800 hover:border-slate-700/80 opacity-75 hover:opacity-100"
            )}
          >
            <Icon size={14} style={{ color: hex }} className="shrink-0" />
          </button>
        );
      })}
    </div>
  );
};
