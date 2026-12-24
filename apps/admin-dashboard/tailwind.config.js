export default {
  content: ['./index.html', './src/**/*.{ts,tsx}', '../../packages/ui/src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: '#123C2A',
        limebrand: '#A8E64C',
        cream: '#F4F6F1',
        ink: '#18251C',
        muted: '#778078',
        amberbrand: '#FFB84D',
      },
      fontFamily: {
        sans: ['Manrope', 'Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
