const PIECES = [
  { left: '6%', color: '#fbbf24', delay: '0s', dur: '2.8s', size: 12 },
  { left: '14%', color: '#fb7185', delay: '0.3s', dur: '3.2s', size: 10 },
  { left: '22%', color: '#34d399', delay: '0.15s', dur: '2.6s', size: 13 },
  { left: '31%', color: '#38bdf8', delay: '0.6s', dur: '3.0s', size: 11 },
  { left: '40%', color: '#a78bfa', delay: '0.2s', dur: '2.9s', size: 12 },
  { left: '49%', color: '#fbbf24', delay: '0.45s', dur: '3.1s', size: 14 },
  { left: '58%', color: '#fb7185', delay: '0.1s', dur: '2.7s', size: 11 },
  { left: '67%', color: '#34d399', delay: '0.5s', dur: '3.3s', size: 12 },
  { left: '76%', color: '#38bdf8', delay: '0.25s', dur: '2.8s', size: 10 },
  { left: '85%', color: '#f97316', delay: '0.4s', dur: '3.0s', size: 13 },
  { left: '93%', color: '#fbbf24', delay: '0.05s', dur: '2.9s', size: 11 },
] as const;

export function ConfettiBurst({ active }: { active: boolean }) {
  if (!active) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-50 overflow-hidden" aria-hidden="true">
      {PIECES.map((piece, idx) => (
        <span
          key={idx}
          className="confetti-piece absolute -top-6 rounded-sm shadow-sm"
          style={{
            left: piece.left,
            width: `${piece.size}px`,
            height: `${Math.round(piece.size * 0.6)}px`,
            backgroundColor: piece.color,
            animationDelay: piece.delay,
            animationDuration: piece.dur,
          }}
        />
      ))}
    </div>
  );
}
