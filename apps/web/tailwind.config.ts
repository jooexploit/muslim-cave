import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        background: {
          DEFAULT: '#121212',
          base: '#121212',
          surface: '#181818',
          elevated: '#1f1f1f',
          card: '#252525',
          'card-alt': '#272727',
        },
        surface: {
          DEFAULT: '#181818',
          card: '#181818',
          elevated: '#1f1f1f',
          highlight: '#252525',
          hover: '#282828',
        },
        foreground: {
          DEFAULT: '#ffffff',
          primary: '#ffffff',
          secondary: '#b3b3b3',
          muted: '#7c7c7c',
          subtle: '#cbcbcb',
          light: '#fdfdfd',
        },
        brand: {
          DEFAULT: '#1ed760',
          green: '#1ed760',
          hover: '#1fdf64',
          border: '#1db954',
        },
        border: {
          DEFAULT: '#4d4d4d',
          subtle: '#272727',
          light: '#7c7c7c',
        },
        status: {
          negative: '#f3727f',
          warning: '#ffa42b',
          info: '#539df5',
          operational: '#1ed760',
        },
      },
      borderRadius: {
        pill: '500px',
        'full-pill': '9999px',
        circle: '50%',
      },
      boxShadow: {
        heavy: '0 8px 24px rgba(0, 0, 0, 0.5)',
        medium: '0 8px 8px rgba(0, 0, 0, 0.3)',
        'inset-border': 'rgb(18, 18, 18) 0px 1px 0px, rgb(124, 124, 124) 0px 0px 0px 1px inset',
      },
      scale: {
        '97': '0.97',
      },
      transitionTimingFunction: {
        'emil-out': 'cubic-bezier(0.23, 1, 0.32, 1)',
        'emil-in-out': 'cubic-bezier(0.77, 0, 0.175, 1)',
        'emil-drawer': 'cubic-bezier(0.32, 0.72, 0, 1)',
      },
      letterSpacing: {
        button: '1.4px',
        'button-wide': '2px',
      },
      fontFamily: {
        sans: ['var(--font-inter)', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        arabic: ['var(--font-amiri)', 'var(--font-inter)', 'serif'],
      },
    },
  },
  plugins: [],
};

export default config;
