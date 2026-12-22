const withOpacity =
  (variable) =>
  ({ opacityValue }) => {
    if (opacityValue === undefined) {
      return `rgb(var(${variable}) / 1)`;
    }
    return `rgb(var(${variable}) / ${opacityValue})`;
  };

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./app.html",
    "./manage.html",
    "./popup.html",
    "./src/**/*.{js,jsx,ts,tsx}",
    "./src/styles/**/*.css",
  ],
  theme: {
    extend: {
      colors: {
        comic: {
          ink: withOpacity("--cs-color-ink"),
          "ink-soft": withOpacity("--cs-color-ink-soft"),
          paper: withOpacity("--cs-color-paper"),
          "paper-soft": withOpacity("--cs-color-paper-soft"),
          "paper-hover": withOpacity("--cs-color-paper-hover"),
          "paper-hover-strong": withOpacity("--cs-color-paper-hover-strong"),
          "paper-wash": withOpacity("--cs-color-paper-wash"),
          field: withOpacity("--cs-color-field"),
          selected: withOpacity("--cs-color-selected"),
          line: withOpacity("--cs-color-line"),
          accent: withOpacity("--cs-color-primary"),
          "accent-hover": withOpacity("--cs-color-primary-hover"),
          muted: withOpacity("--cs-color-ink-muted"),
          "danger-text": withOpacity("--cs-color-danger-text"),
          "danger-bg": withOpacity("--cs-color-danger-bg"),
          "danger-bg-hover": withOpacity("--cs-color-danger-bg-hover"),
          "success-bg": withOpacity("--cs-color-success-bg"),
          "cover-fallback": withOpacity("--cs-color-cover-fallback"),
        },
      },
      fontFamily: {
        sans: [
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          '"PingFang TC"',
          '"Segoe UI"',
          '"Microsoft JhengHei"',
          '"Noto Sans TC"',
          "sans-serif",
        ],
      },
      keyframes: {
        "circular-rotate": {
          "100%": { transform: "rotate(360deg)" },
        },
        "circular-dash": {
          "0%": {
            "stroke-dasharray": "1.25, 250",
            "stroke-dashoffset": "1.25",
          },
          "50%": {
            "stroke-dasharray": "111.25, 250",
            "stroke-dashoffset": "-43.75",
          },
          "100%": {
            "stroke-dasharray": "111.25, 250",
            "stroke-dashoffset": "-155",
          },
        },
      },
      animation: {
        "circular-rotate": "circular-rotate 2s linear infinite",
        "circular-dash": "circular-dash 1.5s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
