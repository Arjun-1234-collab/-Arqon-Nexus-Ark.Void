import { useEffect } from 'react';
import type { DepthLevelId, EnvironmentId } from '../types/arkvoid';

interface SpatialBackdropProps {
  environment: EnvironmentId;
  depthLevel: DepthLevelId;
  reducedMotion: boolean;
}

/**
 * Lightweight atmospheric background canvas responding to active environment
 * selection and subtle pointer parallax without competing GPU overhead.
 */
export function SpatialBackdrop({
  environment,
  depthLevel,
  reducedMotion,
}: SpatialBackdropProps) {
  useEffect(() => {
    const root = document.documentElement;
    if (reducedMotion || depthLevel !== 'spatial') {
      root.style.setProperty('--ark-px', '0');
      root.style.setProperty('--ark-py', '0');
      return;
    }

    let rafId = 0;
    const handleMove = (event: PointerEvent) => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        const px = (event.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        const py = (event.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
        root.style.setProperty('--ark-px', px.toFixed(3));
        root.style.setProperty('--ark-py', py.toFixed(3));
      });
    };

    window.addEventListener('pointermove', handleMove, { passive: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handleMove);
    };
  }, [depthLevel, reducedMotion]);

  if (environment === 'pure-canvas') {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      {environment === 'void-monolith' && (
        <>
          <div
            className="absolute -top-[28%] left-[12%] h-[68vh] w-[72vw] rounded-full blur-[120px] opacity-90"
            style={{
              background:
                'radial-gradient(ellipse at center, var(--ark-ambient-a) 0%, transparent 68%)',
              transform:
                'translate3d(calc(var(--ark-px) * -18px), calc(var(--ark-py) * -10px), 0)',
            }}
          />
          <div
            className="absolute right-[-12%] bottom-[-18%] h-[58vh] w-[58vw] rounded-full blur-[130px] opacity-75"
            style={{
              background:
                'radial-gradient(ellipse at center, var(--ark-ambient-b) 0%, transparent 72%)',
              transform:
                'translate3d(calc(var(--ark-px) * 14px), calc(var(--ark-py) * 10px), 0)',
            }}
          />
          <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[var(--ark-border-strong)] to-transparent opacity-60" />
        </>
      )}

      {environment === 'orbital-depth' && (
        <>
          <div
            className="absolute left-1/2 -top-[52vh] h-[105vh] w-[140vw] -translate-x-1/2 rounded-[100%] border-b border-[var(--ark-border-strong)] opacity-60"
            style={{
              background:
                'radial-gradient(ellipse 60% 45% at 50% 100%, var(--ark-ambient-a), transparent 72%)',
            }}
          />
          <div
            className="absolute left-1/2 -top-[36vh] h-[78vh] w-[110vw] -translate-x-1/2 rounded-[100%] border-b border-[var(--ark-border)] opacity-35"
          />
          <div
            className="absolute right-[-10%] bottom-[-20%] h-[50vh] w-[50vw] rounded-full blur-[120px] opacity-60"
            style={{
              background:
                'radial-gradient(circle, var(--ark-ambient-b) 0%, transparent 70%)',
            }}
          />
        </>
      )}

      {environment === 'architectural-grid' && (
        <>
          <div
            className="absolute inset-0 opacity-[0.22]"
            style={{
              backgroundImage:
                'linear-gradient(to right, var(--ark-border) 1px, transparent 1px), linear-gradient(to bottom, var(--ark-border) 1px, transparent 1px)',
              backgroundSize: '72px 72px',
              maskImage:
                'radial-gradient(ellipse 85% 75% at 50% 25%, black 15%, transparent 80%)',
              WebkitMaskImage:
                'radial-gradient(ellipse 85% 75% at 50% 25%, black 15%, transparent 80%)',
            }}
          />
          <div
            className="absolute -top-[20%] left-1/2 h-[54vh] w-[60vw] -translate-x-1/2 rounded-full blur-[120px] opacity-70"
            style={{
              background:
                'radial-gradient(ellipse at center, var(--ark-ambient-a) 0%, transparent 70%)',
            }}
          />
        </>
      )}
    </div>
  );
}
