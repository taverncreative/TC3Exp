/**
 * TC3 — Timeline Icon Components
 *
 * Inline SVG icons for the concertina timeline.
 * Minimal line-art style, 24x24 viewBox.
 */

import React from 'react';

interface IconProps {
  size: number;
  color: string;
}

function Church({ size, color }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 2v4M10 4h4" />
      <path d="M6 10l6-4 6 4" />
      <rect x="7" y="10" width="10" height="11" />
      <rect x="10" y="15" width="4" height="6" />
      <path d="M7 21h10" />
    </svg>
  );
}

function Rings({ size, color }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="9" cy="13" r="5" />
      <circle cx="15" cy="13" r="5" />
      <path d="M9 5l-1-3M15 5l1-3" />
    </svg>
  );
}

function Champagne({ size, color }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 2l-2 9a4 4 0 004 4h0a4 4 0 004-4L12 2" />
      <path d="M10 15v5M7 20h6" />
      <path d="M15 3l1-1M17 5l1-1M16 8l1-1" />
    </svg>
  );
}

function Cocktail({ size, color }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 4l6 8 6-8H6z" />
      <path d="M12 12v6M8 18h8" />
      <circle cx="14" cy="6" r="1" fill={color} />
    </svg>
  );
}

function Dinner({ size, color }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="13" r="7" />
      <circle cx="12" cy="13" r="4" />
      <path d="M3 13h2M19 13h2" />
      <path d="M4 9l1 1M19 9l-1 1" />
    </svg>
  );
}

function Cake({ size, color }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 18v-4a2 2 0 012-2h12a2 2 0 012 2v4" />
      <path d="M4 18h16" />
      <path d="M6 12V9a2 2 0 012-2h8a2 2 0 012 2v3" />
      <path d="M12 4v3M9 4v1M15 4v1" />
      <circle cx="12" cy="3" r="1" fill={color} />
    </svg>
  );
}

function Music({ size, color }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M9 18V5l12-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="18" cy="16" r="3" />
    </svg>
  );
}

function Dancing({ size, color }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="4" r="2" />
      <path d="M12 6v5" />
      <path d="M8 9l4 2 4-2" />
      <path d="M12 11l-4 7M12 11l4 7" />
      <path d="M7 20l1-2M17 20l-1-2" />
    </svg>
  );
}

function Camera({ size, color }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M23 19a2 2 0 01-2 2H3a2 2 0 01-2-2V8a2 2 0 012-2h4l2-3h6l2 3h4a2 2 0 012 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}

function Car({ size, color }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 17h14" />
      <path d="M6 11l2-4h8l2 4" />
      <rect x="3" y="11" width="18" height="6" rx="2" />
      <circle cx="7" cy="17" r="2" />
      <circle cx="17" cy="17" r="2" />
    </svg>
  );
}

function Fireworks({ size, color }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v6" />
      <path d="M12 9l4-5M12 9l-4-5" />
      <path d="M12 9l6 1M12 9l-6 1" />
      <path d="M12 9l5 4M12 9l-5 4" />
      <path d="M12 9l2 6M12 9l-2 6" />
      <circle cx="12" cy="9" r="1.5" fill={color} />
    </svg>
  );
}

function Sparkler({ size, color }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 21l-2-10" />
      <path d="M10 11l2-4 2 4" />
      <path d="M12 3v2M8 5l1 2M16 5l-1 2" />
      <path d="M6 8l2 1M18 8l-2 1" />
      <path d="M7 11h2M15 11h2" />
    </svg>
  );
}

function FallbackIcon({ size, color, letter }: IconProps & { letter: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.5}>
      <circle cx="12" cy="12" r="10" />
      <text x="12" y="16" textAnchor="middle" fill={color} stroke="none" fontSize="12" fontFamily="sans-serif">
        {letter}
      </text>
    </svg>
  );
}

export const TIMELINE_ICON_COMPONENTS: Record<string, React.FC<IconProps>> = {
  church: Church,
  rings: Rings,
  champagne: Champagne,
  cocktail: Cocktail,
  dinner: Dinner,
  cake: Cake,
  music: Music,
  dancing: Dancing,
  camera: Camera,
  car: Car,
  fireworks: Fireworks,
  sparkler: Sparkler,
};

export function TimelineIcon({ icon, size, color }: { icon: string; size: number; color: string }) {
  const Component = TIMELINE_ICON_COMPONENTS[icon];
  if (Component) return <Component size={size} color={color} />;
  return <FallbackIcon size={size} color={color} letter={icon.charAt(0).toUpperCase()} />;
}
