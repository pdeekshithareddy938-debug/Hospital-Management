/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          DEFAULT: '#183B56',
          deep: '#0F1E33',
          dark: '#102A43',
        },
        brand: {
          DEFAULT: '#2563EB',
          hover: '#1D4ED8',
          soft: '#EFF6FF',
        },
        tealclinical: {
          DEFAULT: '#0F766E',
          light: '#CCFBF1',
        },
        surface: {
          page: '#FFFFFF',
          section: '#F7F8FA',
          footer: '#F8FAFC',
          border: '#E8EAED',
        },
        ink: {
          heading: '#171717',
          primary: '#172B3A',
          body: '#626A73',
          muted: '#8898AA',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
      boxShadow: {
        subtle: '0 1px 2px 0 rgba(16, 42, 67, 0.04)',
        card: '0 2px 8px -2px rgba(16, 42, 67, 0.06), 0 1px 3px 0 rgba(16, 42, 67, 0.04)',
        elevated: '0 12px 28px -6px rgba(16, 42, 67, 0.10), 0 4px 10px -4px rgba(16, 42, 67, 0.05)',
      },
    },
  },
  plugins: [],
};
