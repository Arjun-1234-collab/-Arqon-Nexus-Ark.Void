import { useEffect, useRef, useState } from 'react';
import type { InterfaceEngineState } from '../theme/infinityEngine';

interface InfinityCursorLayerProps {
  uiConfig: InterfaceEngineState;
  accentHex: string;
}

interface TrailDot {
  x: number;
  y: number;
  life: number;
}

export function InfinityCursorLayer({ uiConfig, accentHex }: InfinityCursorLayerProps) {
  const active =
    uiConfig.cursorStyle !== 'default' || uiConfig.cursorTrailEnabled;
  const reduced = uiConfig.reducedMotion || uiConfig.motionIntensity === 'reduced';
  const [supported, setSupported] = useState(false);

  const reticleRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    setSupported(window.matchMedia('(pointer: fine)').matches);
  }, []);

  useEffect(() => {
    if (!active || !supported || reduced) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d') ?? null;
    const dots: TrailDot[] = [];

    let tx = -100;
    let ty = -100;
    let cx = -100;
    let cy = -100;
    let hoveringInteractive = false;
    let rafId = 0;

    const resize = () => {
      if (!canvas) return;
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const onMove = (e: PointerEvent) => {
      tx = e.clientX;
      ty = e.clientY;
      const target = e.target as HTMLElement | null;
      hoveringInteractive = Boolean(
        target?.closest('button,a,input,select,textarea,[role="button"],[data-sphere-control]'),
      );
      if (uiConfig.cursorTrailEnabled && dots.length < 48) {
        dots.push({ x: tx, y: ty, life: 1 });
      }
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    const tick = () => {
      cx += (tx - cx) * 0.24;
      cy += (ty - cy) * 0.24;

      if (reticleRef.current && uiConfig.cursorStyle !== 'default') {
        const hoverScale = hoveringInteractive
          ? 1 + uiConfig.cursorHoverResponse * 0.9
          : 1;
        reticleRef.current.style.transform = `translate3d(${cx}px, ${cy}px, 0) translate(-50%, -50%) scale(${hoverScale.toFixed(2)})`;
      }

      if (canvas && ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        for (let i = dots.length - 1; i >= 0; i--) {
          const d = dots[i];
          d.life -= 0.045;
          if (d.life <= 0) {
            dots.splice(i, 1);
            continue;
          }
          ctx.beginPath();
          ctx.arc(d.x, d.y, Math.max(1, d.life * 4.5), 0, Math.PI * 2);
          ctx.fillStyle = accentHex;
          ctx.globalAlpha = d.life * 0.42;
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
    };
  }, [active, supported, reduced, accentHex, uiConfig.cursorStyle, uiConfig.cursorHoverResponse, uiConfig.cursorTrailEnabled]);

  if (!active || !supported || reduced) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[70] overflow-hidden">
      {uiConfig.cursorTrailEnabled && (
        <canvas ref={canvasRef} className="fixed inset-0 h-full w-full" />
      )}
      {uiConfig.cursorStyle === 'orb' && (
        <div
          ref={reticleRef}
          className="fixed top-0 left-0 h-7 w-7 rounded-full border transition-opacity duration-200"
          style={{
            borderColor: `${accentHex}cc`,
            background: `radial-gradient(circle, ${accentHex}38 0%, transparent 72%)`,
            boxShadow: `0 0 18px ${accentHex}55`,
          }}
        />
      )}
      {uiConfig.cursorStyle === 'crosshair' && (
        <div
          ref={reticleRef}
          className="fixed top-0 left-0 flex h-8 w-8 items-center justify-center"
        >
          <span
            className="absolute h-px w-6"
            style={{ backgroundColor: `${accentHex}cc` }}
          />
          <span
            className="absolute h-6 w-px"
            style={{ backgroundColor: `${accentHex}cc` }}
          />
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: accentHex }}
          />
        </div>
      )}
    </div>
  );
}
