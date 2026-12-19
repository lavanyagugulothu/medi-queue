/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: { extend: {
    fontFamily: { sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"] },
    colors: { navy: { DEFAULT: "#0B1F3A", 700: "#1B3354", 500: "#4A5D78", 300: "#8A99AE", 100: "#E6EBF2", 50: "#F4F6FA" },
      brand: { DEFAULT: "#2F6FDE", soft: "#EAF1FD" },
      urgent: { DEFAULT: "#B5483F", soft: "#FBECEA" }, amber: { DEFAULT: "#B97A12", soft: "#FCF4E3" }, ok: { DEFAULT: "#3E8760", soft: "#E9F4EE" } },
    boxShadow: { card: "0 1px 2px rgba(11,31,58,.04), 0 6px 20px -8px rgba(11,31,58,.10)" } } },
  plugins: [],
};
