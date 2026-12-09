import type { PlayerAvatarId } from '@zark/shared';

interface PlayerAvatarIconProps {
  avatarId?: PlayerAvatarId | string;
  className?: string;
}

/**
 * Handcrafted, warm, high-contrast family avatars recognizable at a glance
 * by young children and elders alike.
 */
export function PlayerAvatarIcon({ avatarId = 'fox', className = 'h-7 w-7' }: PlayerAvatarIconProps) {
  switch (avatarId) {
    case 'owl':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <ellipse cx="32" cy="36" rx="22" ry="21" fill="#8d5a3b" stroke="#2c190f" strokeWidth="2.5" />
          <path d="M13 20 L18 8 L26 18 Z" fill="#8d5a3b" stroke="#2c190f" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M51 20 L46 8 L38 18 Z" fill="#8d5a3b" stroke="#2c190f" strokeWidth="2.5" strokeLinejoin="round" />
          <ellipse cx="32" cy="44" rx="13" ry="10" fill="#f3dfc1" />
          <circle cx="23" cy="30" r="8.5" fill="#fffdf7" stroke="#2c190f" strokeWidth="2" />
          <circle cx="41" cy="30" r="8.5" fill="#fffdf7" stroke="#2c190f" strokeWidth="2" />
          <circle cx="24" cy="30" r="4" fill="#1e1b18" />
          <circle cx="40" cy="30" r="4" fill="#1e1b18" />
          <circle cx="25.5" cy="28.5" r="1.4" fill="#ffffff" />
          <circle cx="41.5" cy="28.5" r="1.4" fill="#ffffff" />
          <path d="M28 36 L36 36 L32 42 Z" fill="#f59e0b" stroke="#2c190f" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );

    case 'bear':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <circle cx="17" cy="18" r="9" fill="#9a633e" stroke="#2b190d" strokeWidth="2.5" />
          <circle cx="47" cy="18" r="9" fill="#9a633e" stroke="#2b190d" strokeWidth="2.5" />
          <circle cx="17" cy="18" r="4.5" fill="#e6be9a" />
          <circle cx="47" cy="18" r="4.5" fill="#e6be9a" />
          <circle cx="32" cy="36" r="22" fill="#9a633e" stroke="#2b190d" strokeWidth="2.5" />
          <ellipse cx="32" cy="42" rx="11" ry="9" fill="#f3d6b8" />
          <circle cx="23" cy="32" r="3.4" fill="#1f140d" />
          <circle cx="41" cy="32" r="3.4" fill="#1f140d" />
          <circle cx="24" cy="30.8" r="1.1" fill="#ffffff" />
          <circle cx="42" cy="30.8" r="1.1" fill="#ffffff" />
          <ellipse cx="32" cy="39" rx="4.5" ry="3.2" fill="#2b190d" />
          <path d="M27 45 Q32 49 37 45" fill="none" stroke="#2b190d" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'cat':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M13 28 L15 10 L29 20 Z" fill="#f59e0b" stroke="#2b190d" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M51 28 L49 10 L35 20 Z" fill="#f59e0b" stroke="#2b190d" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M16 24 L17 15 L25 21 Z" fill="#fda4af" />
          <path d="M48 24 L47 15 L39 21 Z" fill="#fda4af" />
          <ellipse cx="32" cy="37" rx="22" ry="19" fill="#fbbf24" stroke="#2b190d" strokeWidth="2.5" />
          <circle cx="23" cy="34" r="3.6" fill="#1f140d" />
          <circle cx="41" cy="34" r="3.6" fill="#1f140d" />
          <circle cx="24.2" cy="32.8" r="1.2" fill="#ffffff" />
          <circle cx="42.2" cy="32.8" r="1.2" fill="#ffffff" />
          <path d="M29 40 L35 40 L32 43.5 Z" fill="#fb7185" />
          <path d="M26 45 Q29 48 32 44 Q35 48 38 45" fill="none" stroke="#2b190d" strokeWidth="2" strokeLinecap="round" />
          <path d="M10 38 L19 39 M10 43 L19 42 M54 38 L45 39 M54 43 L45 42" stroke="#2b190d" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );

    case 'turtle':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <circle cx="32" cy="36" r="21" fill="#10b981" stroke="#064e3b" strokeWidth="2.5" />
          <polygon points="32,20 44,28 40,44 24,44 20,28" fill="#059669" stroke="#a7f3d0" strokeWidth="2" />
          <circle cx="32" cy="14" r="9.5" fill="#34d399" stroke="#064e3b" strokeWidth="2.5" />
          <circle cx="28.5" cy="13" r="2" fill="#064e3b" />
          <circle cx="35.5" cy="13" r="2" fill="#064e3b" />
          <path d="M29 18 Q32 20.5 35 18" fill="none" stroke="#064e3b" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      );

    case 'star':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path
            d="M32 7 L39.5 22.5 L56.5 25 L44 37 L47 54 L32 46 L17 54 L20 37 L7.5 25 L24.5 22.5 Z"
            fill="#fbbf24"
            stroke="#78350f"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <circle cx="26" cy="32" r="2.6" fill="#451a03" />
          <circle cx="38" cy="32" r="2.6" fill="#451a03" />
          <path d="M27 39 Q32 43 37 39" fill="none" stroke="#451a03" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );

    case 'crown':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path
            d="M10 47 L14 20 L25 32 L32 14 L39 32 L50 20 L54 47 Z"
            fill="#fbbf24"
            stroke="#78350f"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <rect x="11" y="47" width="42" height="7" rx="3" fill="#f59e0b" stroke="#78350f" strokeWidth="2.5" />
          <circle cx="14" cy="17" r="3.5" fill="#fb7185" stroke="#78350f" strokeWidth="1.8" />
          <circle cx="32" cy="11" r="4" fill="#38bdf8" stroke="#78350f" strokeWidth="1.8" />
          <circle cx="50" cy="17" r="3.5" fill="#34d399" stroke="#78350f" strokeWidth="1.8" />
          <circle cx="32" cy="39" r="3.5" fill="#fb7185" />
        </svg>
      );

    case 'rocket':
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M22 47 L14 55 L17 42 Z" fill="#f43f5e" stroke="#1e293b" strokeWidth="2" strokeLinejoin="round" />
          <path d="M42 47 L50 55 L47 42 Z" fill="#f43f5e" stroke="#1e293b" strokeWidth="2" strokeLinejoin="round" />
          <path
            d="M32 8 C43 16 46 31 44 46 L20 46 C18 31 21 16 32 8 Z"
            fill="#f8fafc"
            stroke="#1e293b"
            strokeWidth="2.5"
            strokeLinejoin="round"
          />
          <path d="M24 18 Q32 14 40 18 L32 8 Z" fill="#f43f5e" />
          <circle cx="32" cy="30" r="6.5" fill="#38bdf8" stroke="#1e293b" strokeWidth="2.2" />
          <path d="M26 47 L32 58 L38 47 Z" fill="#fbbf24" />
        </svg>
      );

    case 'fox':
    default:
      return (
        <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
          <path d="M12 30 L14 10 L29 22 Z" fill="#ea580c" stroke="#2c1509" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M52 30 L50 10 L35 22 Z" fill="#ea580c" stroke="#2c1509" strokeWidth="2.5" strokeLinejoin="round" />
          <path d="M16 25 L17 15 L25 22 Z" fill="#fed7aa" />
          <path d="M48 25 L47 15 L39 22 Z" fill="#fed7aa" />
          <path
            d="M12 31 C12 22 21 18 32 18 C43 18 52 22 52 31 C52 44 41 53 32 55 C23 53 12 44 12 31 Z"
            fill="#f97316"
            stroke="#2c1509"
            strokeWidth="2.5"
          />
          <path d="M13 35 Q23 37 32 54 Q20 51 13 35 Z" fill="#fff7ed" />
          <path d="M51 35 Q41 37 32 54 Q44 51 51 35 Z" fill="#fff7ed" />
          <circle cx="23" cy="33" r="3.4" fill="#1c110a" />
          <circle cx="41" cy="33" r="3.4" fill="#1c110a" />
          <circle cx="24" cy="31.8" r="1.1" fill="#ffffff" />
          <circle cx="42" cy="31.8" r="1.1" fill="#ffffff" />
          <ellipse cx="32" cy="45" rx="4.2" ry="3.2" fill="#1c110a" />
        </svg>
      );
  }
}
