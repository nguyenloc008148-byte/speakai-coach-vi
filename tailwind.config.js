/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Be Vietnam Pro"', 'system-ui', '-apple-system', 'BlinkMacSystemFont', '"Segoe UI"', 'Roboto', 'sans-serif'],
      },
      colors: {
        canvas: 'var(--bg-canvas)',
        card: 'var(--bg-card)',
        cardMuted: 'var(--bg-card-muted)',
        line: 'var(--border-line)',
        ink: 'var(--text-ink)',
        inkBody: 'var(--text-body)',
        inkMuted: 'var(--text-muted)',
        brand: {
          DEFAULT: '#2563EB',
          hover: '#1D4ED8',
          soft: 'var(--brand-soft)',
        },
        streak: {
          DEFAULT: '#FF6B35',
          soft: 'var(--streak-soft)',
        },
        mint: {
          DEFAULT: '#10B981',
          soft: 'var(--mint-soft)',
        },
        sun: {
          DEFAULT: '#F59E0B',
          soft: 'var(--sun-soft)',
        },
        coral: {
          DEFAULT: '#F43F5E',
          soft: 'var(--coral-soft)',
        },
        // Legacy aliases mapped to Fluently tokens so all sub-components stay cohesive
        background: 'var(--bg-canvas)',
        surface: 'var(--bg-card)',
        surfaceLight: 'var(--bg-card-muted)',
        accent: '#2563EB',
        accentGlow: '#4F46E5',
      },
      boxShadow: {
        fluently: '0 4px 20px rgba(15, 23, 42, 0.045)',
        'fluently-lg': '0 12px 32px rgba(15, 23, 42, 0.08)',
        'brand-soft': '0 8px 22px rgba(37, 99, 235, 0.24)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'spin-slow': 'spin 12s linear infinite',
      }
    },
  },
  plugins: [],
}
