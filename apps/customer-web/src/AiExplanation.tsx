import { useState } from 'react';
import type { Role } from './roleConfig';
import './AiExplanation.css';
export function AiExplanation({ role, onBack }: { role: Role; onBack: () => void }) {
  const [topic, setTopic] = useState('KPI performance');
  const [view, setView] = useState(false);
  return (
    <section className="ai-preview">
      <div className="ai-preview-intro">
        <p>AI ASSISTANT · AUTHORIZED SCOPE · FRONTEND PREVIEW</p>
        <p>
          AI may explain deterministic KPI results and suggest possible causes. Its
          suggestions are advisory and require human verification.
        </p>
      </div>
      <div className="ai-preview-grid">
        <div className="ai-preview-panel">
          <h3>Explanation request</h3>
          <label htmlFor="ai-topic">What would you like explained?</label>
          <select
            id="ai-topic"
            value={topic}
            onChange={(e) => {
              setTopic(e.target.value);
              setView(false);
            }}
          >
            <option>KPI performance</option>
            <option>Unusual KPI changes</option>
            <option>Alert and follow-up context</option>
            <option>Data freshness and quality</option>
          </select>
          <p>
            Role: {role.replace('-', ' ')}. Actual scope and input filtering require
            backend authorization.
          </p>
          <button type="button" onClick={() => setView(true)}>
            Preview explanation
          </button>
          <button type="button" className="ai-preview-secondary" onClick={onBack}>
            Back to dashboard
          </button>
        </div>
        <div className="ai-preview-panel">
          <h3>AI explanation</h3>
          {view ? (
            <div role="status">
              <strong>Illustrative explanation only</strong>
              <p>
                Selected topic: {topic}. An approved AI adapter could summarize authorized
                KPI observations, configuration and quality context. Any proposed cause is
                an unverified hypothesis.
              </p>
              <p>No AI model was called; no private source data was transmitted.</p>
            </div>
          ) : (
            <p>Select a topic and preview the explanation workflow.</p>
          )}
          <p>
            AI cannot change KPI truth, approve transfers, modify sources, or
            automatically resolve alerts.
          </p>
        </div>
      </div>
    </section>
  );
}
