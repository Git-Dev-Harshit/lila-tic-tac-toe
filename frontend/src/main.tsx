// src/main.tsx
// This is the first file React runs.
// It mounts your <App /> component into the <div id="root"> in index.html.

import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);