import type { GamePackId } from '@zark/shared';

interface GameCoverArtProps {
  gameId: GamePackId;
  className?: string;
}

/**
 * Bespoke illustrated box-art banners for every game in the Zark family library.
 */
export function GameCoverArt({ gameId, className = 'h-32 w-full' }: GameCoverArtProps) {
  switch (gameId) {
    case 'ludo':
      return (
        <svg viewBox="0 0 320 140" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="ludoBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fde68a" />
              <stop offset="55%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" fill="url(#ludoBg)" />
          {/* Wooden cross board motif */}
          <rect x="115" y="-10" width="90" height="160" rx="12" fill="#fffbeb" opacity="0.92" />
          <rect x="40" y="34" width="240" height="72" rx="12" fill="#fffbeb" opacity="0.92" />
          {/* Track wells */}
          {[70, 100, 130, 190, 220, 250].map((cx) => (
            <circle key={cx} cx={cx} cy="70" r="10" fill="#fef3c7" stroke="#d97706" strokeWidth="2.5" />
          ))}
          {/* Colored finish dots */}
          <circle cx="160" cy="70" r="15" fill="#fbbf24" stroke="#92400e" strokeWidth="3" />
          <path d="M160 60 L163 67 L170 67 L164.5 71.5 L166.5 78.5 L160 74 L153.5 78.5 L155.5 71.5 L150 67 L157 67 Z" fill="#fffbeb" />
          {/* 4 Glossy 3D Wooden Pawns */}
          {[
            { cx: 70, cy: 36, body: '#e11d48', top: '#fda4af' },
            { cx: 250, cy: 36, body: '#0284c7', top: '#7dd3fc' },
            { cx: 250, cy: 106, body: '#059669', top: '#6ee7b7' },
            { cx: 70, cy: 106, body: '#d97706', top: '#fde68a' },
          ].map((p, idx) => (
            <g key={idx} transform={`translate(${p.cx}, ${p.cy})`}>
              <ellipse cx="0" cy="14" rx="14" ry="5" fill="rgba(0,0,0,0.22)" />
              <path d="M-11 12 L-5 -7 L5 -7 L11 12 Z" fill={p.body} stroke="#1f140d" strokeWidth="2" />
              <circle cx="0" cy="-10" r="9" fill={p.body} stroke="#1f140d" strokeWidth="2" />
              <circle cx="-3" cy="-13" r="3" fill={p.top} opacity="0.85" />
            </g>
          ))}
          {/* Ivory Die */}
          <g transform="translate(198, 22) rotate(14)">
            <rect width="34" height="34" rx="8" fill="#fffdf7" stroke="#78350f" strokeWidth="2.5" />
            <circle cx="10" cy="10" r="3" fill="#e11d48" />
            <circle cx="24" cy="10" r="3" fill="#e11d48" />
            <circle cx="10" cy="17" r="3" fill="#e11d48" />
            <circle cx="24" cy="17" r="3" fill="#e11d48" />
            <circle cx="10" cy="24" r="3" fill="#e11d48" />
            <circle cx="24" cy="24" r="3" fill="#e11d48" />
          </g>
        </svg>
      );

    case 'yahtzee':
      return (
        <svg viewBox="0 0 320 140" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="yahtzeeBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#d97706" />
              <stop offset="55%" stopColor="#b45309" />
              <stop offset="100%" stopColor="#78350f" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" fill="url(#yahtzeeBg)" />
          <ellipse cx="160" cy="108" rx="115" ry="22" fill="rgba(0,0,0,0.22)" />
          {/* 5 Ivory Dice Arc */}
          {[
            { x: 46, y: 52, rot: -14, color: '#e11d48', pips: [[11, 11], [29, 11], [20, 20], [11, 29], [29, 29]] },
            { x: 96, y: 40, rot: -6, color: '#0f172a', pips: [[11, 11], [29, 11], [11, 20], [29, 20], [11, 29], [29, 29]] },
            { x: 146, y: 34, rot: 2, color: '#e11d48', pips: [[11, 11], [29, 11], [11, 20], [29, 20], [11, 29], [29, 29]] },
            { x: 196, y: 42, rot: 9, color: '#0f172a', pips: [[11, 11], [29, 11], [11, 29], [29, 29]] },
            { x: 244, y: 56, rot: 17, color: '#059669', pips: [[20, 20], [11, 11], [29, 29]] },
          ].map((d, idx) => (
            <g key={idx} transform={`translate(${d.x}, ${d.y}) rotate(${d.rot})`}>
              <rect width="40" height="40" rx="9" fill="#fffdf7" stroke="#fde68a" strokeWidth="2.5" />
              {d.pips.map(([cx, cy], i) => (
                <circle key={i} cx={cx} cy={cy} r="3.4" fill={d.color} />
              ))}
            </g>
          ))}
          <text x="160" y="114" textAnchor="middle" fill="#fef3c7" fontSize="17" fontWeight="900" fontFamily="Fredoka, sans-serif">
            ★ +35 BONUS
          </text>
        </svg>
      );

    case 'word-agents':
      return (
        <svg viewBox="0 0 320 140" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="waBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0c4a6e" />
              <stop offset="55%" stopColor="#1e3a8a" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" fill="url(#waBg)" />
          {/* 3x2 mini spy keycard grid */}
          {[
            { x: 64, y: 26, fill: '#e11d48', txt: 'FOX' },
            { x: 132, y: 26, fill: '#f5f0e1', txt: 'KEY', dark: true },
            { x: 200, y: 26, fill: '#0284c7', txt: 'SKY' },
            { x: 64, y: 74, fill: '#0284c7', txt: 'OAK' },
            { x: 132, y: 74, fill: '#18181b', txt: '☠' },
            { x: 200, y: 74, fill: '#e11d48', txt: 'SUN' },
          ].map((c, idx) => (
            <g key={idx} transform={`translate(${c.x}, ${c.y})`}>
              <rect width="60" height="38" rx="8" fill={c.fill} stroke="rgba(255,255,255,0.55)" strokeWidth="2" />
              <text
                x="30"
                y="24"
                textAnchor="middle"
                fill={c.dark ? '#1c1917' : '#ffffff'}
                fontSize={c.txt === '☠' ? '20' : '12'}
                fontWeight="900"
                fontFamily="Fredoka, sans-serif"
              >
                {c.txt}
              </text>
            </g>
          ))}
        </svg>
      );

    case 'tile-rummy':
      return (
        <svg viewBox="0 0 320 140" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="trBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#065f46" />
              <stop offset="60%" stopColor="#0f766e" />
              <stop offset="100%" stopColor="#134e4a" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" fill="url(#trBg)" />
          {/* Wooden rack line */}
          <rect x="34" y="96" width="252" height="18" rx="7" fill="#78350f" stroke="#451a03" strokeWidth="2.5" />
          {/* 4 colorful ivory tiles */}
          {[
            { x: 56, val: '7', color: '#dc2626', pip: '●', rot: -4 },
            { x: 112, val: '8', color: '#dc2626', pip: '●', rot: 0 },
            { x: 168, val: '9', color: '#0284c7', pip: '◆', rot: 3 },
            { x: 224, val: '★', color: '#d97706', pip: '', rot: 7 },
          ].map((tile, idx) => (
            <g key={idx} transform={`translate(${tile.x}, 28) rotate(${tile.rot})`}>
              <rect width="48" height="68" rx="10" fill="#fffdf5" stroke="#d6cfc0" strokeWidth="3" />
              <text x="24" y="42" textAnchor="middle" fill={tile.color} fontSize="28" fontWeight="900" fontFamily="Fredoka, sans-serif">
                {tile.val}
              </text>
              {tile.pip && (
                <text x="24" y="59" textAnchor="middle" fill={tile.color} fontSize="11" fontWeight="900">
                  {tile.pip}
                </text>
              )}
            </g>
          ))}
        </svg>
      );

    case 'skyjo':
      return (
        <svg viewBox="0 0 320 140" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="skyjoBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#1e3a8a" />
              <stop offset="52%" stopColor="#0284c7" />
              <stop offset="100%" stopColor="#0f766e" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" fill="url(#skyjoBg)" />
          <circle cx="52" cy="24" r="56" fill="rgba(255,255,255,0.1)" />
          <circle cx="272" cy="118" r="64" fill="rgba(255,255,255,0.08)" />
          {[
            { x: 54, y: 26, rot: -10, bg: '#4f46e5', stroke: '#312e81', txt: '-2', color: '#ffffff' },
            { x: 108, y: 18, rot: -3, bg: '#06b6d4', stroke: '#155e75', txt: '0', color: '#ffffff' },
            { x: 162, y: 18, rot: 4, bg: '#f59e0b', stroke: '#92400e', txt: '5', color: '#1c1917' },
            { x: 214, y: 26, rot: 11, bg: '#e11d48', stroke: '#881337', txt: '12', color: '#ffffff' },
          ].map((c, idx) => (
            <g key={idx} transform={`translate(${c.x}, ${c.y}) rotate(${c.rot})`}>
              <rect width="54" height="84" rx="10" fill={c.bg} stroke={c.stroke} strokeWidth="3" />
              <rect x="6" y="6" width="42" height="72" rx="6" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1.5" />
              <text x="27" y="51" textAnchor="middle" fill={c.color} fontSize="26" fontWeight="900" fontFamily="Fredoka, sans-serif">
                {c.txt}
              </text>
            </g>
          ))}
        </svg>
      );

    case 'ticket-to-ride':
      return (
        <svg viewBox="0 0 320 140" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="ttrBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#7c2d12" />
              <stop offset="52%" stopColor="#b45309" />
              <stop offset="100%" stopColor="#1e3a8a" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" fill="url(#ttrBg)" />
          {/* Railway ties & rails */}
          <rect x="0" y="110" width="320" height="30" fill="#1c1917" fillOpacity="0.45" />
          {[14, 42, 70, 98, 126, 154, 182, 210, 238, 266, 294].map((x) => (
            <rect key={x} x={x} y="109" width="12" height="16" rx="2" fill="#92400e" opacity="0.85" />
          ))}
          <line x1="0" y1="112" x2="320" y2="112" stroke="#fde68a" strokeWidth="3" />
          <line x1="0" y1="122" x2="320" y2="122" stroke="#cbd5e1" strokeWidth="2.5" />
          {/* Fanned colorful train wagon cards */}
          {[
            { x: 46, y: 20, rot: -14, bg: '#ea580c', stroke: '#fed7aa', label: '◆' },
            { x: 96, y: 14, rot: -5, bg: '#2563eb', stroke: '#bfdbfe', label: '⬟' },
            { x: 148, y: 14, rot: 4, bg: '#059669', stroke: '#a7f3d0', label: '▲' },
            { x: 198, y: 18, rot: 12, bg: '#eab308', stroke: '#713f12', label: '★' },
          ].map((c, idx) => (
            <g key={idx} transform={`translate(${c.x}, ${c.y}) rotate(${c.rot})`}>
              <rect width="54" height="82" rx="9" fill={c.bg} stroke={c.stroke} strokeWidth="3" />
              <rect x="8" y="28" width="38" height="22" rx="4" fill="#fffdf7" fillOpacity="0.92" />
              <circle cx="16" cy="54" r="4" fill="#1e293b" />
              <circle cx="38" cy="54" r="4" fill="#1e293b" />
              <text x="27" y="22" textAnchor="middle" fill="#fffdf7" fontSize="14" fontWeight="900">
                {c.label}
              </text>
            </g>
          ))}
          {/* Mini Steam Locomotive Accent */}
          <g transform="translate(238, 72)">
            <rect x="10" y="10" width="34" height="16" rx="4" fill="#1e293b" stroke="#fde047" strokeWidth="2" />
            <rect x="34" y="4" width="16" height="22" rx="2" fill="#dc2626" stroke="#fde047" strokeWidth="2" />
            <rect x="12" y="2" width="8" height="10" rx="1" fill="#fde047" />
            <circle cx="18" cy="30" r="5" fill="#fbbf24" stroke="#1c1917" strokeWidth="2" />
            <circle cx="34" cy="30" r="5" fill="#fbbf24" stroke="#1c1917" strokeWidth="2" />
            <circle cx="46" cy="30" r="6" fill="#fbbf24" stroke="#1c1917" strokeWidth="2" />
          </g>
        </svg>
      );

    case 'color-match':
      return (
        <svg viewBox="0 0 320 140" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="unoBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fb7185" />
              <stop offset="50%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#0ea5e9" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" fill="url(#unoBg)" />
          <circle cx="280" cy="20" r="55" fill="rgba(255,255,255,0.14)" />
          {/* Fanned UNO-style Cards */}
          {[
            { x: 75, y: 24, rot: -18, bg: '#e11d48', label: '7' },
            { x: 118, y: 18, rot: -6, bg: '#10b981', label: '⇄' },
            { x: 162, y: 18, rot: 7, bg: '#0284c7', label: '+2' },
            { x: 204, y: 26, rot: 20, bg: '#1e293b', label: '+4' },
          ].map((c, idx) => (
            <g key={idx} transform={`translate(${c.x}, ${c.y}) rotate(${c.rot})`}>
              <rect width="62" height="92" rx="10" fill={c.bg} stroke="#ffffff" strokeWidth="3.5" />
              <ellipse cx="31" cy="46" rx="22" ry="32" transform="rotate(-14 31 46)" fill="rgba(255,255,255,0.22)" stroke="#ffffff" strokeWidth="2" />
              <text x="31" y="56" textAnchor="middle" fill="#ffffff" fontSize="26" fontWeight="900" fontFamily="Fredoka, sans-serif">
                {c.label}
              </text>
            </g>
          ))}
        </svg>
      );

    case 'texas-holdem':
      return (
        <svg viewBox="0 0 320 140" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <defs>
            <radialGradient id="pokerBg" cx="50%" cy="45%" r="70%">
              <stop offset="0%" stopColor="#1e7a56" />
              <stop offset="100%" stopColor="#0a3323" />
            </radialGradient>
          </defs>
          <rect width="320" height="140" fill="url(#pokerBg)" />
          <ellipse cx="160" cy="70" rx="135" ry="52" fill="none" stroke="#fbbf24" strokeOpacity="0.35" strokeWidth="2.5" strokeDasharray="6 6" />
          {/* Two Aces */}
          <g transform="translate(96, 18) rotate(-10)">
            <rect width="64" height="94" rx="10" fill="#fffdf7" stroke="#e2d4bc" strokeWidth="2.5" />
            <text x="12" y="24" fill="#0f172a" fontSize="18" fontWeight="900">A</text>
            <text x="32" y="64" textAnchor="middle" fill="#0f172a" fontSize="36">♠</text>
          </g>
          <g transform="translate(148, 20) rotate(9)">
            <rect width="64" height="94" rx="10" fill="#fffdf7" stroke="#e2d4bc" strokeWidth="2.5" />
            <text x="12" y="24" fill="#dc2626" fontSize="18" fontWeight="900">A</text>
            <text x="32" y="64" textAnchor="middle" fill="#dc2626" fontSize="36">♥</text>
          </g>
          {/* Stacked Striped Clay Chips */}
          {[
            { cx: 245, cy: 96, fill: '#e11d48' },
            { cx: 245, cy: 84, fill: '#0284c7' },
            { cx: 245, cy: 72, fill: '#f59e0b' },
          ].map((ch, idx) => (
            <g key={idx} transform={`translate(${ch.cx}, ${ch.cy})`}>
              <ellipse cx="0" cy="0" rx="24" ry="13" fill={ch.fill} stroke="#ffffff" strokeWidth="3" strokeDasharray="7 5" />
              <ellipse cx="0" cy="0" rx="13" ry="7" fill="#fffdf7" />
            </g>
          ))}
        </svg>
      );

    case 'wizard':
      return (
        <svg viewBox="0 0 320 140" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="wizBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#312e81" />
              <stop offset="55%" stopColor="#5b21b6" />
              <stop offset="100%" stopColor="#1e1b4b" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" fill="url(#wizBg)" />
          {/* Twinkling Stars */}
          {[
            [45, 28, 3],
            [92, 42, 2.5],
            [250, 26, 3.5],
            [280, 62, 2.5],
            [58, 102, 2.5],
          ].map(([cx, cy, r], i) => (
            <circle key={i} cx={cx} cy={cy} r={r} fill="#fde68a" />
          ))}
          {/* Wizard Hat */}
          <path d="M110 96 L156 18 L194 96 Z" fill="#4338ca" stroke="#fbbf24" strokeWidth="3" strokeLinejoin="round" />
          <ellipse cx="152" cy="98" rx="64" ry="15" fill="#3730a3" stroke="#fbbf24" strokeWidth="3" />
          <path d="M133 78 Q154 84 176 78" fill="none" stroke="#fbbf24" strokeWidth="5" strokeLinecap="round" />
          {/* Glowing Crystal Orb */}
          <circle cx="228" cy="86" r="24" fill="#38bdf8" stroke="#bae6fd" strokeWidth="3" />
          <circle cx="220" cy="78" r="7" fill="#ffffff" opacity="0.65" />
        </svg>
      );

    case 'mau-mau':
      return (
        <svg viewBox="0 0 320 140" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="mauBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#be123c" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" fill="url(#mauBg)" />
          <g transform="translate(82, 20) rotate(-14)">
            <rect width="62" height="90" rx="10" fill="#fffdf7" stroke="#fed7aa" strokeWidth="2.5" />
            <text x="12" y="24" fill="#0f172a" fontSize="18" fontWeight="900">7</text>
            <text x="31" y="62" textAnchor="middle" fill="#0f172a" fontSize="34">♣</text>
          </g>
          <g transform="translate(132, 16) rotate(2)">
            <rect width="62" height="90" rx="10" fill="#fffdf7" stroke="#fed7aa" strokeWidth="2.5" />
            <text x="12" y="24" fill="#dc2626" fontSize="18" fontWeight="900">J</text>
            <text x="31" y="62" textAnchor="middle" fill="#dc2626" fontSize="34">♥</text>
          </g>
          <g transform="translate(184, 24) rotate(16)">
            <rect width="62" height="90" rx="10" fill="#fffdf7" stroke="#fed7aa" strokeWidth="2.5" />
            <text x="12" y="24" fill="#0284c7" fontSize="18" fontWeight="900">8</text>
            <text x="31" y="62" textAnchor="middle" fill="#0284c7" fontSize="34">♦</text>
          </g>
        </svg>
      );

    case 'rummy':
      return (
        <svg viewBox="0 0 320 140" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="rumBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#0f766e" />
              <stop offset="100%" stopColor="#0e7490" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" fill="url(#rumBg)" />
          {/* Meld Run: 7-8-9 + Golden Joker */}
          {[
            { x: 56, rank: '7', suit: '♥', color: '#dc2626' },
            { x: 112, rank: '8', suit: '♥', color: '#dc2626' },
            { x: 168, rank: '9', suit: '♥', color: '#dc2626' },
          ].map((c) => (
            <g key={c.rank} transform={`translate(${c.x}, 24)`}>
              <rect width="58" height="86" rx="9" fill="#fffdf7" stroke="#cbd5e1" strokeWidth="2.5" />
              <text x="11" y="22" fill={c.color} fontSize="16" fontWeight="900">{c.rank}</text>
              <text x="29" y="58" textAnchor="middle" fill={c.color} fontSize="30">{c.suit}</text>
            </g>
          ))}
          <g transform="translate(222, 18) rotate(8)">
            <rect width="58" height="86" rx="9" fill="#fbbf24" stroke="#fffbeb" strokeWidth="3" />
            <text x="29" y="54" textAnchor="middle" fill="#78350f" fontSize="32" fontWeight="900">★</text>
          </g>
        </svg>
      );

    case 'canasta':
      return (
        <svg viewBox="0 0 320 140" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="canastaBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#92400e" />
              <stop offset="55%" stopColor="#b45309" />
              <stop offset="100%" stopColor="#7c2d12" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" fill="url(#canastaBg)" />
          <ellipse cx="160" cy="112" rx="126" ry="18" fill="rgba(0,0,0,0.24)" />
          {/* Fanned Canasta stack of 7s + Red 3 + Golden Joker */}
          {[
            { x: 40, rot: -10, rank: '3', suit: '♥', color: '#dc2626', fill: '#fff1f2', stroke: '#fda4af' },
            { x: 84, rot: -5, rank: '7', suit: '♣', color: '#0f172a', fill: '#fffdf7', stroke: '#fde68a' },
            { x: 128, rot: 0, rank: '7', suit: '♠', color: '#0f172a', fill: '#fffdf7', stroke: '#fde68a' },
            { x: 172, rot: 5, rank: '7', suit: '♦', color: '#dc2626', fill: '#fffdf7', stroke: '#fde68a' },
          ].map((c, idx) => (
            <g key={idx} transform={`translate(${c.x}, 26) rotate(${c.rot})`}>
              <rect width="56" height="84" rx="9" fill={c.fill} stroke={c.stroke} strokeWidth="2.5" />
              <text x="10" y="21" fill={c.color} fontSize="15" fontWeight="900">{c.rank}</text>
              <text x="28" y="57" textAnchor="middle" fill={c.color} fontSize="29">{c.suit}</text>
            </g>
          ))}
          <g transform="translate(220, 18) rotate(11)">
            <rect width="58" height="86" rx="9" fill="#fbbf24" stroke="#fffbeb" strokeWidth="3" />
            <text x="29" y="34" textAnchor="middle" fill="#78350f" fontSize="12" fontWeight="900">JOKER</text>
            <text x="29" y="62" textAnchor="middle" fill="#991b1b" fontSize="26" fontWeight="900">★</text>
          </g>
          <rect x="92" y="106" width="136" height="22" rx="11" fill="#1c140f" opacity="0.72" />
          <text x="160" y="121" textAnchor="middle" fill="#fde68a" fontSize="12" fontWeight="900" fontFamily="Fredoka, sans-serif">
            7+ · TEAM · 500 PTS
          </text>
        </svg>
      );

    case 'skat':
      return (
        <svg viewBox="0 0 320 140" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="skatBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#78350f" />
              <stop offset="100%" stopColor="#14532d" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" fill="url(#skatBg)" />
          {/* Four Jacks Fan */}
          {[
            { x: 76, rot: -15, suit: '♣', color: '#0f172a' },
            { x: 118, rot: -5, suit: '♠', color: '#0f172a' },
            { x: 160, rot: 5, suit: '♥', color: '#dc2626' },
            { x: 202, rot: 15, suit: '♦', color: '#dc2626' },
          ].map((c, idx) => (
            <g key={idx} transform={`translate(${c.x}, 22) rotate(${c.rot})`}>
              <rect width="56" height="84" rx="9" fill="#fffdf7" stroke="#fbbf24" strokeWidth="2.5" />
              <text x="10" y="21" fill={c.color} fontSize="15" fontWeight="900">J</text>
              <text x="28" y="56" textAnchor="middle" fill={c.color} fontSize="28">{c.suit}</text>
            </g>
          ))}
        </svg>
      );

    case 'doppelkopf':
      return (
        <svg viewBox="0 0 320 140" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="dokoBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#881337" />
              <stop offset="100%" stopColor="#4c1d95" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" fill="url(#dokoBg)" />
          {/* Twin Queens & Heart 10 */}
          <g transform="translate(84, 22) rotate(-12)">
            <rect width="60" height="88" rx="9" fill="#fffdf7" stroke="#fde68a" strokeWidth="2.5" />
            <text x="11" y="22" fill="#0f172a" fontSize="16" fontWeight="900">Q</text>
            <text x="30" y="60" textAnchor="middle" fill="#0f172a" fontSize="32">♣</text>
          </g>
          <g transform="translate(132, 16)">
            <rect width="60" height="88" rx="9" fill="#fffdf7" stroke="#fbbf24" strokeWidth="3" />
            <text x="9" y="22" fill="#dc2626" fontSize="16" fontWeight="900">10</text>
            <text x="30" y="60" textAnchor="middle" fill="#dc2626" fontSize="32">♥</text>
          </g>
          <g transform="translate(182, 22) rotate(12)">
            <rect width="60" height="88" rx="9" fill="#fffdf7" stroke="#fde68a" strokeWidth="2.5" />
            <text x="11" y="22" fill="#0f172a" fontSize="16" fontWeight="900">Q</text>
            <text x="30" y="60" textAnchor="middle" fill="#0f172a" fontSize="32">♣</text>
          </g>
        </svg>
      );

    case 'sandbox':
    default:
      if (gameId.startsWith('custom:')) {
        return (
          <svg viewBox="0 0 320 140" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
            <defs>
              <linearGradient id="customPackBg" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#92400e" />
                <stop offset="55%" stopColor="#b45309" />
                <stop offset="100%" stopColor="#451a03" />
              </linearGradient>
            </defs>
            <rect width="320" height="140" fill="url(#customPackBg)" />
            <circle cx="272" cy="24" r="48" fill="rgba(253,230,138,0.16)" />
            <circle cx="52" cy="118" r="44" fill="rgba(251,191,36,0.12)" />
            <g transform="translate(102, 22) rotate(-10)">
              <rect width="60" height="88" rx="10" fill="#fffdf7" stroke="#fbbf24" strokeWidth="3" />
              <text x="30" y="55" textAnchor="middle" fill="#b45309" fontSize="34" fontWeight="900">
                ★
              </text>
            </g>
            <g transform="translate(158, 22) rotate(10)">
              <rect width="60" height="88" rx="10" fill="#fef3c7" stroke="#f59e0b" strokeWidth="3" />
              <text x="30" y="55" textAnchor="middle" fill="#92400e" fontSize="30" fontWeight="900">
                ♦
              </text>
            </g>
          </svg>
        );
      }
      return (
        <svg viewBox="0 0 320 140" className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id="sandBg" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#166534" />
              <stop offset="100%" stopColor="#0f766e" />
            </linearGradient>
          </defs>
          <rect width="320" height="140" fill="url(#sandBg)" />
          <g transform="translate(88, 22) rotate(-12)">
            <rect width="58" height="84" rx="9" fill="#fffdf7" stroke="#fbbf24" strokeWidth="2.5" />
            <text x="29" y="55" textAnchor="middle" fill="#dc2626" fontSize="32">♥</text>
          </g>
          <g transform="translate(142, 20) rotate(8)">
            <rect width="58" height="84" rx="9" fill="#fffdf7" stroke="#fbbf24" strokeWidth="2.5" />
            <text x="29" y="55" textAnchor="middle" fill="#0f172a" fontSize="32">♠</text>
          </g>
          {/* Twin Dice */}
          <g transform="translate(212, 48) rotate(-10)">
            <rect width="36" height="36" rx="8" fill="#fffdf7" stroke="#92400e" strokeWidth="2.5" />
            <circle cx="11" cy="11" r="3" fill="#0f172a" />
            <circle cx="25" cy="11" r="3" fill="#0f172a" />
            <circle cx="18" cy="18" r="3" fill="#0f172a" />
            <circle cx="11" cy="25" r="3" fill="#0f172a" />
            <circle cx="25" cy="25" r="3" fill="#0f172a" />
          </g>
        </svg>
      );
  }
}

/**
 * Playful animated tabletop centerpiece for the Start Screen welcoming all ages.
 */
export function FamilyHeroArt() {
  return (
    <svg viewBox="0 0 360 120" className="mx-auto h-24 w-auto sm:h-28" aria-hidden="true">
      {/* Soft Glow */}
      <ellipse cx="180" cy="96" rx="135" ry="18" fill="rgba(245, 158, 11, 0.22)" />
      {/* Left Red & Blue Wooden Pawns */}
      <g transform="translate(64, 72)">
        <ellipse cx="0" cy="18" rx="15" ry="6" fill="rgba(0,0,0,0.28)" />
        <path d="M-12 16 L-5 -9 L5 -9 L12 16 Z" fill="#e11d48" stroke="#1f140d" strokeWidth="2.5" />
        <circle cx="0" cy="-13" r="10" fill="#e11d48" stroke="#1f140d" strokeWidth="2.5" />
        <circle cx="-3" cy="-16" r="3.2" fill="#fda4af" />
      </g>
      {/* Fanned Cards in Center */}
      <g transform="translate(114, 24) rotate(-14)">
        <rect width="58" height="82" rx="10" fill="#0284c7" stroke="#ffffff" strokeWidth="3" />
        <text x="29" y="52" textAnchor="middle" fill="#ffffff" fontSize="26" fontWeight="900" fontFamily="Fredoka, sans-serif">
          +2
        </text>
      </g>
      <g transform="translate(152, 14) rotate(2)">
        <rect width="60" height="86" rx="10" fill="#fffdf7" stroke="#f59e0b" strokeWidth="3" />
        <text x="11" y="23" fill="#dc2626" fontSize="16" fontWeight="900">A</text>
        <text x="30" y="59" textAnchor="middle" fill="#dc2626" fontSize="34">♥</text>
      </g>
      <g transform="translate(194, 24) rotate(16)">
        <rect width="58" height="82" rx="10" fill="#fffdf7" stroke="#cbd5e1" strokeWidth="3" />
        <text x="11" y="22" fill="#0f172a" fontSize="16" fontWeight="900">K</text>
        <text x="29" y="56" textAnchor="middle" fill="#0f172a" fontSize="32">♠</text>
      </g>
      {/* Right Ivory Die */}
      <g transform="translate(274, 48) rotate(12)">
        <rect width="42" height="42" rx="10" fill="#fffdf7" stroke="#92400e" strokeWidth="2.8" />
        <circle cx="12" cy="12" r="3.6" fill="#e11d48" />
        <circle cx="30" cy="12" r="3.6" fill="#e11d48" />
        <circle cx="12" cy="21" r="3.6" fill="#e11d48" />
        <circle cx="30" cy="21" r="3.6" fill="#e11d48" />
        <circle cx="12" cy="30" r="3.6" fill="#e11d48" />
        <circle cx="30" cy="30" r="3.6" fill="#e11d48" />
      </g>
      {/* Sparkling Accent Stars */}
      <path d="M98 18 L101 25 L108 28 L101 31 L98 38 L95 31 L88 28 L95 25 Z" fill="#fbbf24" />
      <path d="M262 14 L264 19 L269 21 L264 23 L262 28 L260 23 L255 21 L260 19 Z" fill="#34d399" />
    </svg>
  );
}
