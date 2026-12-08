const UEL_BLUE = '#144E8C';
const UEL_ORANGE = '#F05A23';
const UEL_CYAN = '#00AEEF';

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // UEL brand blue; retain red/green/amber semantic status colors.
        blue: {
          50: '#F0F6FC', 100: '#E1EDF8', 200: '#BED8EF',
          300: '#8CB9DF', 400: '#5795C7', 500: '#2869A6',
          600: UEL_BLUE, 700: '#104276', 800: UEL_BLUE, 900: UEL_BLUE,
        },
        'uel-blue': UEL_BLUE,
        'uel-orange': UEL_ORANGE,
        'uel-cyan': UEL_CYAN,
        'midnight-indigo': UEL_BLUE,
        'action-blue': UEL_BLUE,
        'lavender-glow': UEL_CYAN,
        'royal-amethyst': UEL_BLUE,
        'sunset-gold': UEL_ORANGE,
        'skybound-blue': UEL_CYAN,
        'ocean-glimmer': UEL_CYAN,
        'glacier-blue': '#0F3D70',
        'snow-white': '#ffffff',
        'cloud-mist': '#F8F9FB',
        'pale-gray': '#E7EDF6',
        'slate-blue': UEL_BLUE,
        'steel-gray': '#A6BBD1',
        'platinum-tint': '#D4E0ED',
        'outline-gray': '#E6E6E6',
        'text-black': '#0A0A0A',
      },
      // Text uses one brand blue across pages, including older Tailwind utilities.
      // Background palettes, pale text on dark panels and status colors stay intact.
      textColor: {
        blue: { 500: UEL_BLUE, 600: UEL_BLUE, 700: UEL_BLUE, 800: UEL_BLUE, 900: UEL_BLUE, 950: UEL_BLUE },
        indigo: { 500: UEL_BLUE, 600: UEL_BLUE, 700: UEL_BLUE, 800: UEL_BLUE, 900: UEL_BLUE, 950: UEL_BLUE },
        sky: { 500: UEL_BLUE, 600: UEL_BLUE, 700: UEL_BLUE, 800: UEL_BLUE, 900: UEL_BLUE, 950: UEL_BLUE },
        cyan: { 500: UEL_BLUE, 600: UEL_BLUE, 700: UEL_BLUE, 800: UEL_BLUE, 900: UEL_BLUE, 950: UEL_BLUE },
        slate: { 700: UEL_BLUE, 800: UEL_BLUE, 900: UEL_BLUE, 950: UEL_BLUE },
      },
      fontFamily: {
        sans: ['Roboto', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        gilroy: ['Roboto', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        'sm-1': 'rgba(71, 103, 136, 0.04) 0px 4px 5px 0px, rgba(71, 103, 136, 0.03) 0px 4px 10px 0px, rgba(71, 103, 136, 0.05) 0px 10px 20px 0px',
        'sm-2': 'rgba(71, 103, 136, 0.04) 0px 4px 5px 0px, rgba(71, 103, 136, 0.03) 0px 8px 15px 0px, rgba(71, 103, 136, 0.08) 0px 30px 50px 0px',
        'sm-3': 'rgba(71, 103, 136, 0.04) 0px 4px 5px 0px, rgba(71, 103, 136, 0.03) 0px 8px 15px 0px, rgba(71, 103, 136, 0.06) 0px 15px 30px 0px',
      }
    },
  },
  plugins: [],
}
