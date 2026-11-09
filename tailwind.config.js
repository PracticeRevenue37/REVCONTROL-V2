/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Clinical ice-blue surfaces and deep teal actions; orange marks risk, green marks recovered money.
        brand: {
          50: "#f7f1ea",
          100: "#efe5d9",
          200: "#dccbb8",
          500: "#e0531c",
          600: "#c4440f",
          700: "#2a2724",
          800: "#1b1917",
          900: "#0a0a0a",
        },
        accent: { 50: "#fdf3ec", 100: "#f9e0cf", 500: "#c8622a", 600: "#b5541a", 700: "#924214" },
        success: { 50: "#e7f6ee", 700: "#166c3f" },
        warning: { 50: "#fff7e0", 700: "#8a5a00" },
        ink: { DEFAULT: "#24211f", heading: "#0a0a0a", muted: "#5e5852" },
        page: "#f3eee7",
        line: "#e2d9ce",
        // muted text is never lighter than #5B6676 (WCAG AA on tinted page)
        slate: {
          50: "#f7f3ee",
          100: "#efe9e1",
          200: "#e2d9ce",
          300: "#c9bdb0",
          400: "#5e5852",
          500: "#5e5852",
          600: "#4a4540",
          700: "#36322e",
          800: "#24211f",
          900: "#141210",
        },
      },
      fontFamily: {
        sans: ["Outfit", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
        serif: ["Outfit", "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};
