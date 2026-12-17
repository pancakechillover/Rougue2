import { createLucideIcon } from 'lucide-react';

/**
 * Official Lucide `timeline` icon (introduced in Lucide v1.9.0, https://lucide.dev/icons/timeline).
 * Wrapped via createLucideIcon so it matches the exact LucideIcon component contract while
 * keeping lucide-react on its current compatible major version.
 */
export const TimelineIcon = createLucideIcon('timeline', [
  ['path', { d: 'M4 12h.01', key: 'tl1' }],
  ['path', { d: 'M4 16h.01', key: 'tl2' }],
  ['path', { d: 'M4 20h.01', key: 'tl3' }],
  ['path', { d: 'M4 4h.01', key: 'tl4' }],
  ['path', { d: 'M4 8h.01', key: 'tl5' }],
  [
    'path',
    {
      d: 'M9.414 13.414a2 2 0 0 0 1.414.586H19a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1h-8.172a2 2 0 0 0-1.414.586L8 12z',
      key: 'tl6',
    },
  ],
  [
    'path',
    {
      d: 'M9.414 21.414a2 2 0 0 0 1.414.586H19a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1h-8.172a2 2 0 0 0-1.414.586L8 20z',
      key: 'tl7',
    },
  ],
  [
    'path',
    {
      d: 'M9.414 5.414A2 2 0 0 0 10.828 6H19a1 1 0 0 0 1-1V3a1 1 0 0 0-1-1h-8.172a2 2 0 0 0-1.414.586L8 4z',
      key: 'tl8',
    },
  ],
]);
