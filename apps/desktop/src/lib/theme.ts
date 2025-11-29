export const carbonTheme = {
  colors: {
    bg: {
      primary: 'rgba(10, 10, 15, 0.95)',
      secondary: 'rgba(20, 20, 30, 0.8)',
      tertiary: 'rgba(30, 30, 45, 0.6)',
      glass: 'rgba(255, 255, 255, 0.03)',
      glassBorder: 'rgba(255, 255, 255, 0.08)',
    },
    accent: {
      primary: '#3b82f6',
      secondary: '#0ea5e9',
      tertiary: '#06b6d4',
      success: '#10b981',
      warning: '#f59e0b',
      error: '#ef4444',
    },
    text: {
      primary: 'rgba(255, 255, 255, 0.95)',
      secondary: 'rgba(255, 255, 255, 0.6)',
      muted: 'rgba(255, 255, 255, 0.3)',
    },
  },

  glass: {
    background: 'rgba(255, 255, 255, 0.03)',
    backgroundHover: 'rgba(255, 255, 255, 0.06)',
    blur: 'blur(20px)',
    border: '1px solid rgba(255, 255, 255, 0.08)',
    borderHover: '1px solid rgba(255, 255, 255, 0.12)',
    shadow: '0 8px 32px rgba(0, 0, 0, 0.4)',
  },

  gradients: {
    mesh: `
      radial-gradient(at 20% 30%, rgba(59, 130, 246, 0.15) 0%, transparent 50%),
      radial-gradient(at 80% 70%, rgba(14, 165, 233, 0.1) 0%, transparent 50%),
      radial-gradient(at 50% 100%, rgba(6, 182, 212, 0.08) 0%, transparent 40%)
    `,
    accent: 'linear-gradient(135deg, #3b82f6 0%, #0ea5e9 50%, #06b6d4 100%)',
    glow: 'radial-gradient(circle, rgba(59, 130, 246, 0.4) 0%, transparent 70%)',
  },

  animation: {
    spring: { tension: 300, friction: 20 },
    springGentle: { tension: 200, friction: 25 },
    duration: { fast: 150, normal: 300, slow: 500 },
    easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
  },

  fonts: {
    sans: '"Inter", -apple-system, BlinkMacSystemFont, sans-serif',
    mono: '"JetBrains Mono", "Fira Code", "SF Mono", monospace',
  },

  spacing: {
    xs: '4px',
    sm: '8px',
    md: '16px',
    lg: '24px',
    xl: '32px',
    xxl: '48px',
  },

  radius: {
    sm: '8px',
    md: '12px',
    lg: '16px',
    xl: '24px',
    full: '9999px',
  },
} as const;

export type CarbonTheme = typeof carbonTheme;
