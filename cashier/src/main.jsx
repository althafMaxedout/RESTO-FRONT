import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { StaffTheme } from "../../shared/StaffTheme.jsx";
import "../../shared/operations.css";
import "./style.css";

createRoot(document.getElementById("root")).render(<StrictMode><StaffTheme storageKey="cashier-theme"><App /></StaffTheme></StrictMode>);
