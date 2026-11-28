import React from 'react';
import { useWorkspaceUI } from './WorkspaceUI';

export interface AcesLogoProps {
  size?: number | string;
  wordmark?: 'auto' | 'show' | 'hide';
  animate?: 'intro' | 'none';
  track?: 'on' | 'off';
  loading?: boolean;
  href?: string;
  label?: string;
  themeOverride?: 'light' | 'dark' | 'mono' | 'auto';
  className?: string;
  onClick?: () => void;
}

export function AcesLogo({
  size = 160,
  wordmark = 'auto',
  animate = 'intro',
  track = 'on',
  loading = false,
  href,
  label = 'Aces Intelligence',
  themeOverride,
  className,
  onClick,
}: AcesLogoProps) {
  const { theme } = useWorkspaceUI();
  const resolvedTheme = themeOverride ?? theme;

  return React.createElement('aces-logo', {
    size: String(size),
    theme: resolvedTheme,
    wordmark,
    animate,
    track,
    ...(loading ? { loading: '' } : {}),
    ...(href ? { href } : {}),
    label,
    className,
    onClick,
  });
}
