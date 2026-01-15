import type { Config } from "tailwindcss";

const config: Config = {
  theme: {
    extend: {
      keyframes: {
        "ring-pulse": {
          "0%, 100%": { boxShadow: "0 0 0 0 rgba(59,130,246,0.5)" },
          "50%": { boxShadow: "0 0 0 4px rgba(59,130,246,0.2)" },
        },
        "border-pulse": {
          "0%, 100%": { borderColor: "rgba(59,130,246,1)" },
          "50%": { borderColor: "rgba(59,130,246,0.2)" },
        },
        "fade-scale": {
          "0%": {
            opacity: "0",
            transform: "translateY(-50%) scale(0.95)",
          },
          "100%": {
            opacity: "1",
            transform: "translateY(-50%) scale(1)",
          },
        },
      },
      animation: {
        "ring-pulse": "ring-pulse 1s infinite",
        "border-pulse": "border-pulse 1s infinite",
        "fade-scale": "fade-scale 0.2s ease-out",
      },
    },
  },
};

export default config;
