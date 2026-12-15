/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#5546E8', dark: '#4335C9',
          50: '#F3F2FE', 100: '#E7E4FD', 200: '#D0CBFB', 300: '#AFA6F6', 400: '#8B7FF0', 500: '#5546E8', 600: '#4335C9', 700: '#3529A3',
        },
        navy: { DEFAULT: '#171D35', 800: '#1F2642', 700: '#2A3254' },
        ink: '#182033',
        muted: '#5F687D',
        line: '#E9EBF2',
        canvas: '#F7F8FC',
        success: { DEFAULT: '#16A36A', soft: '#E7F6EF' },
        warning: { DEFAULT: '#F0A43A', soft: '#FEF4E6', ink: '#A9660B' },
        danger: { DEFAULT: '#E65353', soft: '#FDECEC' },
        info: { DEFAULT: '#3995DB', soft: '#E8F3FC' },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['Manrope', 'Inter', 'ui-sans-serif', 'sans-serif'],
      },
      borderRadius: { xl: '12px', '2xl': '16px' },
      boxShadow: {
        card: '0 1px 2px rgba(24,32,51,0.04), 0 1px 3px rgba(24,32,51,0.04)',
        pop: '0 12px 32px -8px rgba(24,32,51,0.18), 0 2px 6px rgba(24,32,51,0.06)',
        focus: '0 0 0 3px rgba(85,70,232,0.18)',
      },
      keyframes: {
        'fade-in': { from: { opacity: 0 }, to: { opacity: 1 } },
        'pop-in': { from: { opacity: 0, transform: 'translateY(4px) scale(.98)' }, to: { opacity: 1, transform: 'none' } },
        'slide-in': { from: { transform: 'translateX(-100%)' }, to: { transform: 'none' } },
        'toast-in': { from: { opacity: 0, transform: 'translateY(8px)' }, to: { opacity: 1, transform: 'none' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
      },
      animation: {
        'fade-in': 'fade-in .15s ease-out', 'pop-in': 'pop-in .16s ease-out',
        'slide-in': 'slide-in .22s ease-out', 'toast-in': 'toast-in .2s ease-out', shimmer: 'shimmer 1.4s infinite',
      },
    },
  },
  plugins: [],
};
