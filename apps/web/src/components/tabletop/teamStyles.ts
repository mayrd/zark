import type { TeamId } from '@zark/shared';

export interface TeamBadgeStyle {
  bg: string;
  text: string;
  border: string;
  softBg: string;
}

/** Accessible WCAG AA+ team badge colors matching Zark's warm family board palette */
export const TEAM_BADGE_STYLES: Readonly<Record<TeamId, TeamBadgeStyle>> = {
  A: {
    bg: '#be123c',
    text: '#ffffff',
    border: '#9f1239',
    softBg: 'rgba(190, 18, 60, 0.14)',
  },
  B: {
    bg: '#0369a1',
    text: '#ffffff',
    border: '#075985',
    softBg: 'rgba(3, 105, 161, 0.14)',
  },
  C: {
    bg: '#047857',
    text: '#ffffff',
    border: '#065f46',
    softBg: 'rgba(4, 120, 87, 0.14)',
  },
  D: {
    bg: '#f59e0b',
    text: '#1c130b',
    border: '#92400e',
    softBg: 'rgba(245, 158, 11, 0.18)',
  },
};

export function nextTeamId(current: TeamId | null | undefined): TeamId | null {
  switch (current) {
    case null:
    case undefined:
      return 'A';
    case 'A':
      return 'B';
    case 'B':
      return 'C';
    case 'C':
      return 'D';
    case 'D':
      return null;
  }
}
