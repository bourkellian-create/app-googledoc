import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        docblue: "#1a73e8",
        docgray: "#f9fbfd",
      },
      boxShadow: {
        doc: "0 1px 3px 1px rgba(60,64,67,0.15), 0 1px 2px 0 rgba(60,64,67,0.3)",
      },
    },
  },
  plugins: [],
};

export default config;
