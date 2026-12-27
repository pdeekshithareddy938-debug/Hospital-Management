/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        serif: ['Fraunces', 'Georgia', 'serif'],
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
      colors: {
        deepNavy: '#040B16',
        medicalBlue: '#0284C7',
        medicalCyan: '#06B6D4',
        medicalPurple: '#7C3AED',
      },
      boxShadow: {
        glass: '0 8px 32px rgba(2, 132, 199, 0.12)',
      },
    },
  },
  plugins: [],
};
