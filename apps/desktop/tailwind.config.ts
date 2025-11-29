import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        carbon: {
          bg: {
            primary: 'rgba(10, 10, 15, 0.95)',
            secondary: 'rgba(20, 20, 30, 0.8)',
            tertiary: 'rgba(30, 30, 45, 0.6)',
          },
          glass: {
            DEFAULT: 'rgba(255, 255, 255, 0.03)',
            hover: 'rgba(255, 255, 255, 0.06)',
            border: 'rgba(255, 255, 255, 0.08)',
            'border-hover': 'rgba(255, 255, 255, 0.12)',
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
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
        mono: ['JetBrains Mono', 'Fira Code', 'SF Mono', 'monospace'],
      },
      boxShadow: {
        glass: '0 8px 32px rgba(0, 0, 0, 0.4)',
        'glass-hover': '0 12px 40px rgba(0, 0, 0, 0.5)',
        glow: '0 0 20px rgba(59, 130, 246, 0.3), 0 0 40px rgba(59, 130, 246, 0.15)',
        'glow-intense': '0 0 30px rgba(59, 130, 246, 0.4), 0 0 60px rgba(59, 130, 246, 0.2)',
      },
      backdropBlur: {
        glass: '20px',
      },
      borderRadius: {
        glass: '16px',
        'glass-sm': '12px',
        'glass-lg': '24px',
      },
      animation: {
        'mesh-float': 'meshFloat 30s ease-in-out infinite',
        'glow-pulse': 'glowPulse 2s ease-in-out infinite',
        'fade-in': 'fadeIn 0.3s ease-out',
        'slide-up': 'slideUp 0.3s ease-out',
      },
      keyframes: {
        meshFloat: {
          '0%, 100%': {
            backgroundPosition: '0% 0%, 100% 100%, 50% 100%',
          },
          '33%': {
            backgroundPosition: '100% 50%, 0% 50%, 30% 100%',
          },
          '66%': {
            backgroundPosition: '50% 100%, 50% 0%, 70% 100%',
          },
        },
        glowPulse: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.5' },
        },
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
      },
    },
  },
  plugins: [],
};

export default config;
