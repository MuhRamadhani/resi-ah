import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./index.css";

// Default to Crisp Alabaster Light mode (toggleable to Matte Carbon Dark via ThemeToggle)
const savedTheme = localStorage.getItem("theme-v2");
if (savedTheme === "dark") {
  document.documentElement.classList.add("dark");
} else {
  document.documentElement.classList.remove("dark");
}

createRoot(document.getElementById("root")!).render(<App />);
