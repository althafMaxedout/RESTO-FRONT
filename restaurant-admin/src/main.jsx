import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { StaffTheme } from "../../shared/StaffTheme.jsx";
import "@fontsource-variable/geist";
import "./admin.css";
import "./dashboard.css";
import "./operations.css";
import "./theme.css";

createRoot(document.getElementById("root")).render(<StrictMode><StaffTheme storageKey="restaurant-admin-theme"><App /></StaffTheme></StrictMode>);
