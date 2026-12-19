import { useMemo } from 'react';

/**
 * Lightweight CSS-animated snowfall and golden ambient particles.
 * Supports variants: "hero" | "reveal" | "subtle"
 */
export default function SnowfallLayer({ variant = 'hero' }) {
  const flakeCount = variant === 'hero' ? 28 : variant === 'reveal' ? 24 : 12;
  const particleCount = variant === 'hero' ? 14 : variant === 'reveal' ? 12 : 0;

  const flakes = useMemo(
    () =>
      Array.from({ length: flakeCount }, (_, idx) => {
        const left = ((idx * 37 + 11) % 98) + 1;
        const size = 3 + ((idx * 7) % 5);
        const duration = 8 + ((idx * 3) % 9);
        const delay = -((idx * 1.7) % 10);
        const opacity = 0.25 + ((idx * 13) % 55) / 100;
        const drift = idx % 2 === 0 ? 18 : -18;
        return { id: idx, left, size, duration, delay, opacity, drift };
      }),
    [flakeCount]
  );

  const particles = useMemo(
    () =>
      Array.from({ length: particleCount }, (_, idx) => {
        const left = ((idx * 43 + 7) % 94) + 3;
        const top = ((idx * 29 + 9) % 86) + 6;
        const size = 3 + (idx % 4);
        const duration = 4 + (idx % 5);
        const delay = -((idx * 1.1) % 5);
        return { id: idx, left, top, size, duration, delay };
      }),
    [particleCount]
  );

  return (
    <div className="snowfall-layer" aria-hidden="true">
      {flakes.map((f) => (
        <span
          key={`flake-${f.id}`}
          className="snowflake-dot"
          style={{
            left: `${f.left}%`,
            width: `${f.size}px`,
            height: `${f.size}px`,
            opacity: f.opacity,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
            '--snow-drift': `${f.drift}px`,
          }}
        />
      ))}

      {particles.map((p) => (
        <span
          key={`glow-${p.id}`}
          className="golden-particle"
          style={{
            left: `${p.left}%`,
            top: `${p.top}%`,
            width: `${p.size}px`,
            height: `${p.size}px`,
            animationDuration: `${p.duration}s`,
            animationDelay: `${p.delay}s`,
          }}
        />
      ))}
    </div>
  );
}
