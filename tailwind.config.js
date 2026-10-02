/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // UControl Billing design system: navy = trust/actions, orange = loss/risk, green = recovered money
        brand: { 50: "#eef3fb", 100: "#d9e3f4", 200: "#b3c6e8", 500: "#2f5aa8", 600: "#1d4590", 700: "#123672", 800: "#0c2a5b", 900: "#081d42" },
        accent: { 50: "#fdf3ec", 100: "#f9e0cf", 500: "#c8622a", 600: "#b5541a", 700: "#924214" },
        success: { 50: "#e7f6ee", 700: "#166c3f" },
        warning: { 50: "#fff7e0", 700: "#8a5a00" },
        ink: { DEFAULT: "#1e293b", heading: "#0f172a", muted: "#5b6676" },
        page: "#f6f8fb",
        line: "#e2e8f0",
        // muted text is never lighter than #5B6676 (WCAG AA on tinted page)
        slate: { 50: "#f6f8fb", 100: "#f1f5f9", 200: "#e2e8f0", 300: "#cbd5e1", 400: "#5b6676", 500: "#5b6676", 600: "#475569", 700: "#334155", 800: "#1e293b", 900: "#0f172a" },
      },
      fontFamily: {
        sans: ["IBM Plex Sans", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
        serif: ["IBM Plex Serif", "Georgia", "serif"],
      },
    },
  },
  plugins: [],
};
