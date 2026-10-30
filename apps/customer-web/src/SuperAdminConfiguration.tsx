import { useState, type FormEvent } from 'react';
import './SuperAdminConfiguration.css';
type Mode = 'structure' | 'source';
type Unit = { id: string; name: string; parent: string };
type Team = { name: string; unit: string };
type Source = {
  name: string;
  connector: string;
  scope: string;
  secretRef: string;
  state: 'DRAFT' | 'TESTING';
};
const connectorTypes = [
  'Approved database connector',
  'Approved API connector',
  'Approved file connector',
];
export function SuperAdminConfiguration({
  mode,
  navigate,
}: {
  mode: Mode;
  navigate: (slug: string) => void;
}) {
  const [units, setUnits] = useState<Unit[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [unitName, setUnitName] = useState('');
  const [parent, setParent] = useState('');
  const [teamName, setTeamName] = useState('');
  const [teamUnit, setTeamUnit] = useState('');
  const [sourceName, setSourceName] = useState('');
  const [connector, setConnector] = useState('');
  const [scope, setScope] = useState('');
  const [secretRef, setSecretRef] = useState('');
  const [notice, setNotice] = useState('');
  const addUnit = (e: FormEvent) => {
    e.preventDefault();
    const name = unitName.trim();
    if (!name || units.some((x) => x.name.toLowerCase() === name.toLowerCase())) {
      setNotice('Enter a unique OrganizationUnit name.');
      return;
    }
    setUnits((p) => [...p, { id: 'unit-' + (p.length + 1), name, parent }]);
    setUnitName('');
    setParent('');
    setNotice(
      'OrganizationUnit added to this local preview only. No backend record created.',
    );
  };
  const addTeam = (e: FormEvent) => {
    e.preventDefault();
    if (!teamUnit || !teamName.trim()) {
      setNotice('Select an existing unit and enter a Team name.');
      return;
    }
    setTeams((p) => [...p, { name: teamName.trim(), unit: teamUnit }]);
    setTeamName('');
    setNotice(
      'Team added to local preview only. Membership assignments require authorized APIs.',
    );
  };
  const addSource = (e: FormEvent) => {
    e.preventDefault();
    if (!sourceName.trim() || !connector || !scope || !secretRef.trim()) {
      setNotice(
        'Complete source name, approved connector, scope and managed secret reference.',
      );
      return;
    }
    setSources((p) => [
      ...p,
      { name: sourceName.trim(), connector, scope, secretRef, state: 'DRAFT' },
    ]);
    setSourceName('');
    setSecretRef('');
    setNotice(
      'Source recorded as DRAFT in local preview. Connection testing and activation require a secure backend.',
    );
  };
  return (
    <div className="sac-root">
      <p className="sac-intro">SUPER ADMIN · FIRST-TIME CONFIGURATION · PREVIEW ONLY</p>
      <nav className="sac-tabs" aria-label="Setup stages">
        <button
          aria-current={mode === 'structure' ? 'step' : undefined}
          onClick={() => navigate('configure-structure')}
        >
          1. Organization structure
        </button>
        <button
          aria-current={mode === 'source' ? 'step' : undefined}
          onClick={() => navigate('configure-source')}
        >
          2. Data sources
        </button>
        <button onClick={() => navigate('17')}>3. Review readiness</button>
      </nav>
      {mode === 'structure' ? (
        <div className="sac-grid">
          <section className="sac-card">
            <h3>Create OrganizationUnit</h3>
            <p>
              Dynamic parent/child hierarchy. No fixed Branch, Division or Department
              levels.
            </p>
            <form onSubmit={addUnit}>
              <label>
                Unit name *
                <input
                  required
                  value={unitName}
                  onChange={(e) => setUnitName(e.target.value)}
                  placeholder="e.g. Operations"
                />
              </label>
              <label>
                Parent unit
                <select value={parent} onChange={(e) => setParent(e.target.value)}>
                  <option value="">Organization (top-level)</option>
                  {units.map((x) => (
                    <option value={x.id} key={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit">Add unit · Preview</button>
            </form>
          </section>
          <section className="sac-card">
            <h3>Create Team</h3>
            <p>
              Teams belong to an OrganizationUnit; membership/transfer history is
              preserved by the backend.
            </p>
            <form onSubmit={addTeam}>
              <label>
                Team name *
                <input
                  required
                  value={teamName}
                  onChange={(e) => setTeamName(e.target.value)}
                  placeholder="e.g. Customer Support"
                />
              </label>
              <label>
                Parent OrganizationUnit *
                <select
                  required
                  value={teamUnit}
                  onChange={(e) => setTeamUnit(e.target.value)}
                >
                  <option value="">Choose unit</option>
                  {units.map((x) => (
                    <option value={x.id} key={x.id}>
                      {x.name}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" disabled={!units.length}>
                Add Team · Preview
              </button>
            </form>
          </section>
          <section className="sac-card sac-wide">
            <h3>Organization → OrganizationUnit → Team</h3>
            {!units.length ? (
              <p>No units added in this preview. Create a top-level unit to begin.</p>
            ) : (
              <div className="sac-tree">
                {units.map((x) => (
                  <div key={x.id}>
                    <strong>{x.name}</strong>
                    <span>
                      {x.parent
                        ? 'Child of ' +
                          (units.find((y) => y.id === x.parent)?.name || 'unit')
                        : 'Top-level unit'}
                    </span>
                    {teams
                      .filter((t) => t.unit === x.id)
                      .map((t) => (
                        <small key={t.name}>Team: {t.name}</small>
                      ))}
                  </div>
                ))}
              </div>
            )}
            <button
              type="button"
              className="sac-next"
              onClick={() => navigate('configure-source')}
            >
              Continue to Data Sources →
            </button>
          </section>
        </div>
      ) : (
        <div className="sac-grid">
          <section className="sac-card">
            <h3>Add organization-owned data source</h3>
            <p>
              New sources begin in DRAFT. Do not enter an actual password, connection
              string or API key in this demonstration.
            </p>
            <form onSubmit={addSource}>
              <label>
                Data source name *
                <input
                  required
                  value={sourceName}
                  onChange={(e) => setSourceName(e.target.value)}
                  placeholder="Support Operations Source"
                />
              </label>
              <label>
                Approved connector type *
                <select
                  required
                  value={connector}
                  onChange={(e) => setConnector(e.target.value)}
                >
                  <option value="">Select connector</option>
                  {connectorTypes.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                Authorized source scope *
                <select required value={scope} onChange={(e) => setScope(e.target.value)}>
                  <option value="">Select scoped owner</option>
                  <option>Organization-wide governance</option>
                  <option>Authorized OrganizationUnit (configure in backend)</option>
                </select>
              </label>
              <label>
                Managed secret reference identifier *
                <input
                  required
                  value={secretRef}
                  onChange={(e) => setSecretRef(e.target.value)}
                  placeholder="Vault reference ID only"
                />
              </label>
              <button type="submit">Add DRAFT source · Preview</button>
            </form>
          </section>
          <section className="sac-card">
            <h3>Source activation gates</h3>
            <div className="sac-gates">
              {[
                'Successful connection test',
                'Required Physical Field → Semantic Variable mappings',
                'Valid raw data validation configuration',
                'Acceptable OpenMetadata quality profiling',
                'Authorized Super Admin activation',
              ].map((x) => (
                <div key={x}>
                  <span>Not verified</span>
                  {x}
                </div>
              ))}
            </div>
            <p>
              <strong>DRAFT → TESTING → ACTIVE</strong> only after all gates pass. FAILED
              and DISABLED sources never feed processing.
            </p>
            <div className="sac-actions">
              <button type="button" onClick={() => navigate('7')}>
                Semantic Mappings
              </button>
              <button type="button" onClick={() => navigate('8')}>
                Data Quality
              </button>
              <button type="button" onClick={() => navigate('17')}>
                Review & Launch
              </button>
            </div>
          </section>
          <section className="sac-card sac-wide">
            <h3>Configured source preview</h3>
            {sources.length ? (
              sources.map((x, i) => (
                <div className="sac-source" key={i}>
                  <strong>{x.name}</strong>
                  <span>
                    {x.connector} · {x.scope}
                  </span>
                  <b>{x.state}</b>
                  <small>
                    Connection test and activation unavailable without backend
                  </small>
                </div>
              ))
            ) : (
              <p>No sources added yet.</p>
            )}
            <p>No secrets, test results or KPI observations are stored.</p>
          </section>
        </div>
      )}
      {notice && (
        <p className="sac-status" role="status">
          {notice}
        </p>
      )}
      <p className="sac-disclaimer">
        All changes exist only in component state and disappear on navigation or refresh.
        Production requires backend Role + Scope + Permission checks, managed secrets,
        validation and audit.
      </p>
    </div>
  );
}
