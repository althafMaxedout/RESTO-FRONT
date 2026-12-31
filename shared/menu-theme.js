// Keep the restaurant admin preview and the scanned menu on the same palette.
export const themes = {
  forest: { label: "Forest", accent: "#134c39", paper: "#fffdf8", surface: "#ffffff", ink: "#202d27", muted: "#626b64", line: "#e4e5dc" },
  clay: { label: "Terracotta", accent: "#a83b1e", paper: "#fff5ec", surface: "#fffdf9", ink: "#41271d", muted: "#795d50", line: "#eddacf" },
  coast: { label: "Coast", accent: "#1456a0", paper: "#f2f7ff", surface: "#ffffff", ink: "#142e4b", muted: "#51667f", line: "#d8e3f2" },
  berry: { label: "Berry", accent: "#96285f", paper: "#fff6fa", surface: "#ffffff", ink: "#412139", muted: "#78596a", line: "#eddce5" },
  midnight: { label: "Midnight", accent: "#ffcb80", paper: "#14171e", surface: "#20242e", ink: "#fffaf1", muted: "#c5cad3", line: "#373e4c" },
};

export const fonts = {
  classic: { label: "Classic", family: 'Georgia, Cambria, "Times New Roman", serif' },
  modern: { label: "Modern", family: '"Geist Variable", system-ui, "Segoe UI", sans-serif' },
  rounded: { label: "Rounded", family: 'ui-rounded, "Trebuchet MS", "Arial Rounded MT Bold", sans-serif' },
};

function luminance(hex) {
  const [r, g, b] = hex.slice(1).match(/../g).map(pair => {
    const n = parseInt(pair, 16) / 255;
    return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a, b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export function menuStyle(appearance = {}) {
  const { theme, font, accent } = appearance;
  const palette = Object.hasOwn(themes, theme) ? themes[theme] : themes.forest;
  const primary = /^#[0-9a-f]{6}$/i.test(accent) ? accent : palette.accent;
  const readable = contrast(primary, palette.paper) >= 4.5 && contrast(primary, palette.surface) >= 4.5;
  return {
    "--primary": primary,
    "--on-primary": contrast(primary, "#ffffff") >= 4.5 ? "#ffffff" : "#000000",
    "--forest": readable ? primary : palette.ink,
    "--leaf": readable ? primary : palette.ink,
    "--paper": palette.paper, "--surface": palette.surface, "--ink": palette.ink,
    "--line": palette.line, "--muted": palette.muted,
    "--heading": (Object.hasOwn(fonts, font) ? fonts[font] : fonts.classic).family,
    colorScheme: theme === "midnight" ? "dark" : "light",
  };
}

export function imagePath(id) {
  return id ? "/api/images/" + id + "/" : "";
}
