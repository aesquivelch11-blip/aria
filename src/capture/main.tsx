import React from "react";
import ReactDOM from "react-dom/client";
import { CaptureApp } from "./CaptureApp";
import "./capture.css";

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("Capture root element #root not found");
ReactDOM.createRoot(rootEl).render(
  <React.StrictMode>
    <CaptureApp />
  </React.StrictMode>,
);
