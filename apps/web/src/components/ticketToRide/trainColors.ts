import type { TrainCardColor, TrainPlayerColor } from '@zark/shared';

export interface TrainCardTheme {
  bg: string;
  solidHex: string;
  border: string;
  ink: string;
  subInk: string;
  accentHex: string;
  wagonFill: string;
  wagonStroke: string;
  badgeBg: string;
  symbol: string;
}

export const TRAIN_CARD_THEMES: Readonly<Record<TrainCardColor, TrainCardTheme>> = {
  orange: {
    bg: 'linear-gradient(155deg, #fb923c 0%, #ea580c 58%, #9a3412 100%)',
    solidHex: '#ea580c',
    border: '#fed7aa',
    ink: '#ffffff',
    subInk: '#ffedd5',
    accentHex: '#fdba74',
    wagonFill: '#fff7ed',
    wagonStroke: '#7c2d12',
    badgeBg: 'rgba(67, 20, 7, 0.45)',
    symbol: '◆',
  },
  white: {
    bg: 'linear-gradient(155deg, #ffffff 0%, #f1f5f9 62%, #cbd5e1 100%)',
    solidHex: '#e2e8f0',
    border: '#64748b',
    ink: '#0f172a',
    subInk: '#334155',
    accentHex: '#94a3b8',
    wagonFill: '#ffffff',
    wagonStroke: '#334155',
    badgeBg: 'rgba(15, 23, 42, 0.12)',
    symbol: '○',
  },
  green: {
    bg: 'linear-gradient(155deg, #34d399 0%, #059669 58%, #064e3b 100%)',
    solidHex: '#059669',
    border: '#a7f3d0',
    ink: '#ffffff',
    subInk: '#d1fae5',
    accentHex: '#6ee7b7',
    wagonFill: '#ecfdf5',
    wagonStroke: '#064e3b',
    badgeBg: 'rgba(6, 78, 59, 0.48)',
    symbol: '▲',
  },
  violet: {
    bg: 'linear-gradient(155deg, #c084fc 0%, #7c3aed 58%, #4c1d95 100%)',
    solidHex: '#7c3aed',
    border: '#e9d5ff',
    ink: '#ffffff',
    subInk: '#f3e8ff',
    accentHex: '#d8b4fe',
    wagonFill: '#faf5ff',
    wagonStroke: '#3b0764',
    badgeBg: 'rgba(46, 16, 101, 0.48)',
    symbol: '◈',
  },
  black: {
    bg: 'linear-gradient(155deg, #475569 0%, #1e293b 52%, #020617 100%)',
    solidHex: '#1e293b',
    border: '#cbd5e1',
    ink: '#f8fafc',
    subInk: '#e2e8f0',
    accentHex: '#94a3b8',
    wagonFill: '#e2e8f0',
    wagonStroke: '#0f172a',
    badgeBg: 'rgba(248, 250, 252, 0.18)',
    symbol: '■',
  },
  yellow: {
    bg: 'linear-gradient(155deg, #fde047 0%, #eab308 60%, #ca8a04 100%)',
    solidHex: '#eab308',
    border: '#713f12',
    ink: '#1c1917',
    subInk: '#422006',
    accentHex: '#fef08a',
    wagonFill: '#fefce8',
    wagonStroke: '#713f12',
    badgeBg: 'rgba(66, 32, 6, 0.16)',
    symbol: '★',
  },
  blue: {
    bg: 'linear-gradient(155deg, #60a5fa 0%, #2563eb 56%, #1e3a8a 100%)',
    solidHex: '#2563eb',
    border: '#bfdbfe',
    ink: '#ffffff',
    subInk: '#dbeafe',
    accentHex: '#93c5fd',
    wagonFill: '#eff6ff',
    wagonStroke: '#1e3a8a',
    badgeBg: 'rgba(23, 37, 84, 0.48)',
    symbol: '⬟',
  },
  red: {
    bg: 'linear-gradient(155deg, #fb7185 0%, #dc2626 56%, #7f1d1d 100%)',
    solidHex: '#dc2626',
    border: '#fecdd3',
    ink: '#ffffff',
    subInk: '#ffe4e6',
    accentHex: '#fda4af',
    wagonFill: '#fff1f2',
    wagonStroke: '#7f1d1d',
    badgeBg: 'rgba(127, 29, 29, 0.48)',
    symbol: '♥',
  },
  joker: {
    bg: 'linear-gradient(135deg, #ef4444 0%, #f59e0b 24%, #eab308 42%, #10b981 62%, #2563eb 82%, #7c3aed 100%)',
    solidHex: '#f59e0b',
    border: '#fef08a',
    ink: '#ffffff',
    subInk: '#fef9c3',
    accentHex: '#fde047',
    wagonFill: '#1e293b',
    wagonStroke: '#fef08a',
    badgeBg: 'rgba(15, 23, 42, 0.72)',
    symbol: '✦',
  },
};

export interface TrainPlayerColorTheme {
  hex: string;
  ring: string;
  text: string;
  softBg: string;
  glow: string;
}

export const TRAIN_PLAYER_COLOR_THEMES: Readonly<Record<TrainPlayerColor, TrainPlayerColorTheme>> = {
  blue: {
    hex: '#2563eb',
    ring: '#bfdbfe',
    text: '#ffffff',
    softBg: 'rgba(37, 99, 235, 0.16)',
    glow: 'rgba(37, 99, 235, 0.45)',
  },
  yellow: {
    hex: '#eab308',
    ring: '#713f12',
    text: '#1c1917',
    softBg: 'rgba(234, 179, 8, 0.2)',
    glow: 'rgba(234, 179, 8, 0.45)',
  },
  red: {
    hex: '#dc2626',
    ring: '#fecdd3',
    text: '#ffffff',
    softBg: 'rgba(220, 38, 38, 0.16)',
    glow: 'rgba(220, 38, 38, 0.45)',
  },
  green: {
    hex: '#059669',
    ring: '#a7f3d0',
    text: '#ffffff',
    softBg: 'rgba(5, 150, 105, 0.16)',
    glow: 'rgba(5, 150, 105, 0.45)',
  },
  black: {
    hex: '#18181b',
    ring: '#d4d4d8',
    text: '#ffffff',
    softBg: 'rgba(24, 24, 27, 0.22)',
    glow: 'rgba(212, 212, 216, 0.45)',
  },
};
