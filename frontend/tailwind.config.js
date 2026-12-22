/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        navy: {
          950: "#070D1B",
          900: "#0A1124",
          800: "#111B36",
          700: "#1A2749",
        },
      },
    },
  },
  plugins: [],
};
