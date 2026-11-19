import React from "react";
import { createRoot } from "react-dom/client";
import { API_VERSION, PERMISSION_CODES } from "@nuweraa/shared";
import "./style.css";

function App(): React.JSX.Element {
  return (
    <main className="page-shell">
      <header className="topbar">
        <div className="brand-mark">N</div>
        <span>NUWERAA</span>
        <span className="topbar-caption">Customer Application</span>
      </header>
      <section className="hero">
        <p className="eyebrow">TEAM SMIST · ENGINEERING FOUNDATION</p>
        <h1>Unified KPI monitoring starts here.</h1>
        <p className="intro">
          The customer application workspace is scaffolded. Authentication,
          organization-scoped authorization, data sources, KPI monitoring and
          alerts will be connected through the shared API contracts.
        </p>
        <div className="status-card">
          <span className="status-dot" />
          <div>
            <strong>Development scaffold is running</strong>
            <p>API contract version: {API_VERSION}</p>
          </div>
        </div>
        <div className="meta-row">
          <span>{PERMISSION_CODES.length} governed permission verbs</span>
          <span>Protected actions require backend authorization</span>
        </div>
      </section>
      <footer>NUWERAA · AI-Enabled Unified Multi-Source KPI Dashboard Platform</footer>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode><App /></React.StrictMode>,
);
