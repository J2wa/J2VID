import React, { useEffect, useId, useRef } from 'react';

const BODY_PATH = 'M342 783L797 327V706H863V452H940V783H720V517L528 706H672V783Z';
const DOT = { x: 863, y: 327, w: 77, h: 78 };
const WORDMARK_TEXT = 'ACES INTELLIGENCE';
const GLYPHS: Record<string, { w: number; d: string }> = {
  A: { w: 26, d: 'M0 28V7L7 0H19L26 7V28M0 15H26' },
  C: { w: 26, d: 'M26 0H7L0 7V21L7 28H26' },
  E: { w: 26, d: 'M26 0H0V28H26M0 14H22' },
  S: { w: 26, d: 'M26 0H6L0 6V9L6 14H20L26 19V22L20 28H0' },
  I: { w: 0, d: 'M0 0V28' },
  N: { w: 26, d: 'M0 28V0L26 28V0' },
  T: { w: 26, d: 'M0 0H26M13 0V28' },
  L: { w: 26, d: 'M0 0V28H26' },
  G: { w: 26, d: 'M26 0H7L0 7V21L7 28H26V14H14' },
};

const GH = 28;
const GAP = 8;
const SPACE = 16;
const ORIGIN = { x: 372.9, y: 726.7 };
const SPAN = 513;
const YSCALE = 1.1;

const LETTER_ITEMS = (() => {
  let x = 0;
  const items: Array<{ x: number; d: string; index: number }> = [];
  for (let i = 0; i < WORDMARK_TEXT.length; i++) {
    const ch = WORDMARK_TEXT.charAt(i);
    if (ch === ' ') {
      x += SPACE;
      continue;
    }
    const g = GLYPHS[ch];
    items.push({ x, d: g.d, index: items.length });
    x += g.w + GAP;
  }
  const scale = SPAN / (x - GAP);
  return { items, scale };
})();

export interface AcesDistortionLogoProps {
  size?: number;
  compact?: boolean;
  label?: string;
}

/**
 * Interactive optical-distortion Aces Intelligence emblem for annotation loading states.
 * Combines real-time SVG turbulence displacement, chromatic prism separation,
 * and subtle video-frame scan slicing while respecting prefers-reduced-motion.
 */
export function AcesDistortionLogo({
  size = 188,
  compact = false,
  label = 'Aces Intelligence — processing',
}: AcesDistortionLogoProps) {
  const uid = useId().replace(/:/g, '');
  const turbRef = useRef<SVGFETurbulenceElement | null>(null);
  const dispRef = useRef<SVGFEDisplacementMapElement | null>(null);
  const cyanRef = useRef<SVGGElement | null>(null);
  const cobaltRef = useRef<SVGGElement | null>(null);
  const sliceRef = useRef<SVGGElement | null>(null);

  useEffect(() => {
    const reduce =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduce) {
      if (dispRef.current) dispRef.current.setAttribute('scale', '0');
      return;
    }

    let rafId = 0;
    const start = performance.now();

    const animate = (now: number) => {
      const t = (now - start) / 1000;

      // Rhythmic optical calibration cycle (~3.4s):
      // smoothly swells into liquid wave distortion, peaks briefly, then locks into crisp focus.
      const cycle = (t % 3.4) / 3.4;
      const wavePulse = Math.pow(Math.max(0, Math.sin(cycle * Math.PI)), 2.4);
      const microRipple = Math.sin(t * 7.5) * 0.5 + 0.5;
      const glitchBurst =
        cycle > 0.44 && cycle < 0.56
          ? Math.sin(((cycle - 0.44) / 0.12) * Math.PI)
          : 0;

      // Base frequencies oscillate slightly horizontally for a sleek optical liquid-scan feel
      const freqX = (0.008 + wavePulse * 0.012 + glitchBurst * 0.016).toFixed(4);
      const freqY = (0.032 + microRipple * 0.024 + glitchBurst * 0.045).toFixed(4);
      const scale = (wavePulse * 15 + glitchBurst * 16).toFixed(2);

      if (turbRef.current) {
        turbRef.current.setAttribute('baseFrequency', `${freqX} ${freqY}`);
      }
      if (dispRef.current) {
        dispRef.current.setAttribute('scale', scale);
      }

      // Chromatic prism channel shift (subtle, high-precision separation during distortion crests)
      const shiftX = wavePulse * 5.5 + glitchBurst * 8.5;
      const shiftY = Math.sin(t * 3.1) * wavePulse * 2.2;

      if (cyanRef.current) {
        cyanRef.current.style.transform = `translate(${shiftX.toFixed(2)}px, ${(-shiftY).toFixed(2)}px)`;
        cyanRef.current.style.opacity = (0.14 + wavePulse * 0.36 + glitchBurst * 0.2).toFixed(2);
      }
      if (cobaltRef.current) {
        cobaltRef.current.style.transform = `translate(${(-shiftX).toFixed(2)}px, ${shiftY.toFixed(2)}px)`;
        cobaltRef.current.style.opacity = (0.14 + wavePulse * 0.34 + glitchBurst * 0.2).toFixed(2);
      }

      // Crisp horizontal cinema-sync slice offset on the glitch crest
      if (sliceRef.current) {
        const sliceShift = glitchBurst > 0.15 ? Math.sin(t * 42) * glitchBurst * 11 : 0;
        sliceRef.current.style.transform = `translateX(${sliceShift.toFixed(2)}px)`;
        sliceRef.current.style.opacity = glitchBurst > 0.15 ? '0.92' : '0';
      }

      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const mainColor = 'var(--aces-distort-main)';
  const accentColor = 'var(--aces-distort-accent)';
  const cyanGhost = 'var(--aces-distort-ghost-a)';
  const deepGhost = 'var(--aces-distort-ghost-b)';

  const warpId = `aces-warp-${uid}`;
  const glowId = `aces-glow-${uid}`;
  const sliceClipId = `aces-slice-${uid}`;

  const wordmarkGroup = (
    <g
      className="aces-distort-wordmark"
      transform={`translate(${ORIGIN.x} ${ORIGIN.y}) rotate(-45) scale(${LETTER_ITEMS.scale.toFixed(4)} ${(LETTER_ITEMS.scale * YSCALE).toFixed(4)})`}
    >
      {LETTER_ITEMS.items.map((item) => (
        <g key={item.index} transform={`translate(${item.x} ${-GH})`}>
          <g
            className="aces-distort-letter"
            style={{ '--letter-i': item.index } as React.CSSProperties}
          >
            <path d={item.d} />
          </g>
        </g>
      ))}
    </g>
  );

  return (
    <div
      className={`aces-distortion-stage ${compact ? 'is-compact' : ''}`}
      style={{ '--stage-logo-width': `${size}px` } as React.CSSProperties}
      role="img"
      aria-label={label}
    >
      {/* Subtle optical ambient glow */}
      <div className="aces-distortion-halo" aria-hidden="true" />

      {/* Minimal viewfinder frame corners (video studio calibration aesthetic) */}
      {!compact && (
        <>
          <span className="aces-vf-corner aces-vf-tl" aria-hidden="true" />
          <span className="aces-vf-corner aces-vf-tr" aria-hidden="true" />
          <span className="aces-vf-corner aces-vf-bl" aria-hidden="true" />
          <span className="aces-vf-corner aces-vf-br" aria-hidden="true" />
        </>
      )}

      {/* Sweeping optical scan beam */}
      <div className="aces-distortion-scanline" aria-hidden="true" />

      <svg
        className="aces-distortion-svg"
        viewBox="305 290 670 530"
        focusable="false"
        aria-hidden="true"
      >
        <defs>
          <filter id={warpId} x="-18%" y="-18%" width="136%" height="136%">
            <feTurbulence
              ref={turbRef}
              type="fractalNoise"
              baseFrequency="0.01 0.04"
              numOctaves="2"
              seed="7"
              result="noise"
            />
            <feDisplacementMap
              ref={dispRef}
              in="SourceGraphic"
              in2="noise"
              scale="0"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>
          <filter id={glowId} x="-100%" y="-100%" width="300%" height="300%">
            <feGaussianBlur stdDeviation="16" />
          </filter>
          <clipPath id={sliceClipId}>
            <rect x="300" y="485" width="680" height="105" />
          </clipPath>
        </defs>

        {/* Chromatic echo layer A (deep azure) */}
        <g ref={cobaltRef} filter={`url(#${warpId})`} opacity="0.22" className="aces-distort-ghost">
          <path d={BODY_PATH} fill={deepGhost} />
          <rect x={DOT.x} y={DOT.y} width={DOT.w} height={DOT.h} fill={deepGhost} />
        </g>

        {/* Chromatic echo layer B (cyan prism) */}
        <g ref={cyanRef} filter={`url(#${warpId})`} opacity="0.22" className="aces-distort-ghost">
          <path d={BODY_PATH} fill={cyanGhost} />
          <rect x={DOT.x} y={DOT.y} width={DOT.w} height={DOT.h} fill={cyanGhost} />
        </g>

        {/* Primary warped mark */}
        <g filter={`url(#${warpId})`}>
          <path d={BODY_PATH} fill={mainColor} />
          <rect
            className="aces-distort-dot-glow"
            filter={`url(#${glowId})`}
            x={DOT.x - 8}
            y={DOT.y - 8}
            width={DOT.w + 16}
            height={DOT.h + 16}
            fill={accentColor}
          />
          <rect
            className="aces-distort-dot"
            x={DOT.x}
            y={DOT.y}
            width={DOT.w}
            height={DOT.h}
            fill={mainColor}
          />
          {!compact && wordmarkGroup}
        </g>

        {/* Horizontal optical signal slice overlay */}
        <g ref={sliceRef} clipPath={`url(#${sliceClipId})`} opacity="0">
          <path d={BODY_PATH} fill={accentColor} />
          <rect x={DOT.x} y={DOT.y} width={DOT.w} height={DOT.h} fill={accentColor} />
        </g>
      </svg>
    </div>
  );
}
