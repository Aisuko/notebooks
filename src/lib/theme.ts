export type Theme = "auto" | "light" | "dark"
const dark = () => matchMedia("(prefers-color-scheme:dark)")
export function savedTheme(): Theme {
  try {
    const t = localStorage.getItem("nb-theme")
    return t === "light" || t === "dark" ? t : "auto"
  } catch {
    return "auto"
  }
}
export function paint(theme = savedTheme()) {
  const mode = theme === "auto" ? (dark().matches ? "dark" : "light") : theme
  document.documentElement.dataset.mode = mode
  document.documentElement.style.colorScheme = mode
}
export function setTheme(theme: Theme) {
  try {
    localStorage.setItem("nb-theme", theme)
  } catch {
    /* private windows: the choice lasts for this page */
  }
  paint(theme)
}
/** Follows the device while the theme is Auto. */
export function followDevice() {
  const q = dark(), on = () => paint()
  q.addEventListener("change", on)
  paint()
  return () => q.removeEventListener("change", on)
}
