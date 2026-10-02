/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Clinical ice-blue surfaces and deep teal actions; orange marks risk, green marks recovered money.
        brand: { 50: "#edf8fc", 100: "#d9f0f6", 200: "#b3dce8", 500: "#248da2", 600: "#19788f", 700: "#12677d", 800: "#105569", 900: "#0b4052" },
        accent: { 50: "#fdf3ec", 100: "#f9e0cf", 500: "#c8622a", 600: "#b5541a", 700: "#924214" },
        success: { 50: "#e7f6ee", 700: "#166c3f" },
        warning: { 50: "#fff7e0", 700: "#8a5a00" },
        ink: { DEFAULT: "#263b4b", heading: "#172c3d", muted: "#5b6676" },
        page: "#eaf6fc",
        line: "#d5e7ef",
        // muted text is never lighter than #5B6676 (WCAG AA on tinted page)
        slate: { 50: "#f3f9fc", 100: "#e6f3f8", 200: "#d5e7ef", 300: "#bad1dc", 400: "#5b6676", 500: "#5b6676", 600: "#465e6d", 700: "#314c5d", 800: "#263b4b", 900: "#172c3d" },
      },
      fontFamily: {
        sans: ["IBM Plex Sans", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
        serif: ["IBM Plex Serif", "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};
