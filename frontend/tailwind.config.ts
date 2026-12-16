import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        background: "var(--color-background)",
        card: "var(--color-card)",
        muted: "var(--color-muted)",
        foreground: "var(--color-foreground)",
        "muted-foreground": "var(--color-muted-foreground)",
        border: "var(--color-border)",
        primary: {
          DEFAULT: "var(--color-primary)",
          hover: "var(--color-primary-hover)",
        },
        success: {
          DEFAULT: "var(--color-success)",
          bg: "var(--color-success-bg)",
        },
        warning: {
          DEFAULT: "var(--color-warning)",
          bg: "var(--color-warning-bg)",
        },
        memory: {
          DEFAULT: "var(--color-memory)",
          bg: "var(--color-memory-bg)",
        },
        destructive: "var(--color-destructive)",
      },
      fontFamily: {
        heading: ["var(--font-noto-sans)", "system-ui", "sans-serif"],
        sans: ["var(--font-noto-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono-code)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        panel: "0 1px 2px rgba(24, 39, 30, 0.04)",
      },
    },
  },
  plugins: [],
};

export default config;
