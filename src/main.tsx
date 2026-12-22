import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";
import { applyThemeAccent, getSavedThemeAccent } from "./lib/themeAccent";

// Apply saved theme mode (light/dark) and custom accent color before first paint
const savedTheme = localStorage.getItem("theme-v2");
const isDark = savedTheme === "dark";
if (isDark) {
  document.documentElement.classList.add("dark");
} else {
  document.documentElement.classList.remove("dark");
}
applyThemeAccent(getSavedThemeAccent(), isDark);

createRoot(document.getElementById("root")!).render(<App />);
