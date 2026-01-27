/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Roboto"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#ecf7ff',
          100: '#d8edff',
          200: '#b2d9ff',
          300: '#8ac4ff',
          400: '#64b0ff',
          500: '#3b93f9',
          600: '#2c72d6',
          700: '#2058ad',
          800: '#163f7f',
          900: '#0f2c5a',
        },
      },
    },
  },
  plugins: [],
}
