import type { Config } from "tailwindcss";
import { PHONE_QUERY } from "./src/lib/utils/phone-query";

const config: Config = {
  content: [
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/features/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/styles/**/*.css",
  ],
  theme: {
    extend: {
      screens: { phone: { raw: PHONE_QUERY } },
      colors: {
        // Aligned with TNR Palette Contract [cite: 49]
        border: "hsl(0 0% 89.8%)", 
        input: "hsl(0 0% 89.8%)",
        ring: "#fb7185", // rose-400
        
        rose: {
          50: "#fff1f2",
          100: "#ffe4e6",
          400: "#fb7185", // Primary Accent [cite: 22]
          500: "#f43f5e",
          600: "#e11d48",
        },
        neutral: {
          50: "#fafafa", // Background [cite: 22]
          900: "#171717", // Primary Text
        },
      },
      borderRadius: {
        lg: "0.75rem",
        md: "calc(0.75rem - 2px)",
        sm: "calc(0.75rem - 4px)",
      },
    },
  },
  plugins: [],
};

export default config;