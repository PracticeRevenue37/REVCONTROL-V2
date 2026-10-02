/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // UControl Billing: navy primary, burnt-orange accent (matches the printed audit reports)
        brand: { 50: "#eef3fb", 100: "#d9e3f4", 200: "#b3c6e8", 500: "#2f5aa8", 600: "#1d4590", 700: "#123672", 800: "#0c2a5b", 900: "#081d42" },
        accent: { 50: "#fdf3ec", 100: "#f9e0cf", 500: "#c8622a", 600: "#b5541a", 700: "#924214" },
      },
      fontFamily: {
        sans: ["IBM Plex Sans", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
        serif: ["IBM Plex Serif", "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};
