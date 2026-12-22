export const THEME_KEY = "tallyroom:theme";

/** Runs before the first paint, so a dark page never flashes white. */
export const THEME_SCRIPT = `document.documentElement.dataset.theme=localStorage.getItem("${THEME_KEY}")??(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light")`;
