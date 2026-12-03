import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#f3f6fa',
          100: '#e3ebf3',
          200: '#c3d3e4',
          300: '#94b0cb',
          400: '#5e86ab',
          500: '#3c6690',
          600: '#2d5076',
          700: '#254060',
          800: '#1b3049',
          900: '#122a44',
          950: '#0b1b2d'
        },
        copper: {
          50: '#fdf7ef',
          100: '#faecd8',
          200: '#f3d6b0',
          300: '#e9b980',
          400: '#dd9550',
          500: '#d17c31',
          600: '#b96226',
          700: '#a46b2a',
          800: '#7c4a1f',
          900: '#653d1c'
        },
        stone: {
          50: '#fbf7ef',
          100: '#f5efe3',
          200: '#e9dfcd',
          300: '#d8c8ac',
          400: '#bfa882',
          500: '#a68d64'
        }
      },
      fontFamily: {
        sans: ['"Times New Roman"', 'SimSun', 'system-ui', 'sans-serif'],
        ui: ['system-ui', '-apple-system', '"Segoe UI"', 'Roboto', '"Helvetica Neue"', 'Arial', '"PingFang SC"', '"Microsoft YaHei"', 'sans-serif']
      },
      boxShadow: {
        card: '0 1px 2px rgba(18,42,68,0.06), 0 8px 24px -12px rgba(18,42,68,0.18)'
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0', transform: 'translateY(4px)' },
          to: { opacity: '1', transform: 'translateY(0)' }
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' }
        }
      },
      animation: {
        'fade-in': 'fade-in .18s ease-out both'
      }
    }
  },
  plugins: []
};

export default config;
