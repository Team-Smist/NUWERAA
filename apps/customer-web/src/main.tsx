import React from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';
function App(){return <main className="mx-auto max-w-3xl p-10"><p className="text-sm uppercase tracking-widest text-slate-500">Team SMIST · Development scaffold</p><h1 className="my-4 text-3xl font-bold">NUWERAA Customer Application</h1><p>Foundational workspace only. Authentication, tenant access, KPI processing and billing are not implemented.</p><p className="mt-5 rounded-md border p-4">Next: connect authorized workflows to the NestJS backend.</p></main>}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);
