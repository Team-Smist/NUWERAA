import React from "react";
import { createRoot } from "react-dom/client";
import { PLATFORM_ROLES } from "@nuweraa/shared";
import "./style.css";

function App(): React.JSX.Element {
  return (
    <main className="console-shell">
      <aside className="sidebar">
        <div className="brand"><span>N</span> NUWERAA</div>
        <p className="nav-label">CONTROL LAYER</p>
        <div className="nav-item active">Overview</div>
        <div className="nav-item">Tenant Operations</div>
        <div className="nav-item">Support & Recovery</div>
        <div className="nav-item">Platform Audit</div>
        <div className="nav-item">Health & Incidents</div>
        <div className="sidebar-note">Platform access remains separate from customer roles.</div>
      </aside>
      <section className="content">
        <header><span>Platform Operations</span><span className="env-tag">LOCAL DEVELOPMENT</span></header>
        <div className="welcome">
          <p className="eyebrow">TEAM SMIST · CONTROL CONSOLE FOUNDATION</p>
          <h1>Platform control, with clear boundaries.</h1>
          <p>This shell is ready for authorized platform workflows. Authentication, tenant operations and support actions are not implemented in this scaffold.</p>
        </div>
        <div className="grid">
          <article><small>PLATFORM ROLE DOMAINS</small><strong>{PLATFORM_ROLES.length}</strong><p>Separate operator roles defined in shared contracts</p></article>
          <article><small>ACCESS MODEL</small><strong>Role + Scope + Permission</strong><p>Backend/API enforcement is mandatory</p></article>
          <article><small>WORKSPACE STATUS</small><strong>Scaffold</strong><p>Operational modules will be integrated by Member 05</p></article>
        </div>
      </section>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode><App /></React.StrictMode>,
);
