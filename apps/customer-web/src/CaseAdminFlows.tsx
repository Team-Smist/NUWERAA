import { useState, type FormEvent } from 'react';
import './CaseAdminFlows.css';
type Screen =
  | 'member-alert'
  | 'member-ack'
  | 'tl-alert'
  | 'tl-followup'
  | 'tl-resolve'
  | 'admin-team'
  | 'admin-invite';
export function CaseAdminFlows({
  screen,
  navigate,
}: {
  screen: Screen;
  navigate: (slug: string) => void;
}) {
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [owner, setOwner] = useState('');
  const [status, setStatus] = useState('IN_PROGRESS');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('');
  const [role, setRole] = useState('');
  const [team, setTeam] = useState('');
  const [feedback, setFeedback] = useState('');
  const [review, setReview] = useState(false);
  const member = screen.startsWith('member'),
    admin = screen.startsWith('admin');
  const titles: Record<Screen, string> = {
    'member-alert': 'My Alert Detail',
    'member-ack': 'Acknowledge Alert',
    'tl-alert': 'Alert Detail',
    'tl-followup': 'Follow-Up Detail',
    'tl-resolve': 'Resolve Authorized Alert',
    'admin-team': 'Create Team',
    'admin-invite': 'Invite User',
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setReview(true);
    setFeedback(
      'Local review only. Nothing has been submitted or changed on the server.',
    );
  };
  const cancel = () =>
    navigate(member ? '2' : admin ? (screen === 'admin-team' ? '2' : '4') : '4');
  const controls = (
    <div className="caf-rules">
      <h3>Authorization and workflow constraints</h3>
      {(admin
        ? [
            'Admin works only within assigned organization scope',
            'Admin may invite Team Leaders and Members, never Admins',
            'All mutations require audit and backend authorization',
          ]
        : member
          ? [
              'Member may acknowledge only with explicit ACK permission',
              'Acknowledgement never resolves an alert',
              'Member context or evidence never modifies KPI truth',
            ]
          : [
              'OPEN → ACKNOWLEDGED → RESOLVED',
              'Resolution requires a reason and completed mandatory follow-up',
              'Escalate after 60 minutes without acknowledgement, then another 4 hours to Super Admin',
            ]
      ).map((x) => (
        <p key={x}>{x}</p>
      ))}
    </div>
  );
  return (
    <div className="caf-root">
      <header className="caf-head">
        <div>
          <p>
            {admin
              ? 'ADMIN · ASSIGNED SCOPE'
              : member
                ? 'MEMBER · AUTHORIZED INFORMATION'
                : 'TEAM LEADER · ASSIGNED TEAM'}{' '}
            · PREVIEW
          </p>
          <span>
            {admin
              ? 'Role + Scope + Permission'
              : member
                ? 'Own and authorized alert information only'
                : 'Human-reviewed case handling, UTC-based escalation'}
          </span>
        </div>
        <button className="caf-back" onClick={cancel}>
          Back
        </button>
      </header>
      <div className="caf-layout">
        <section className="caf-card">
          {screen === 'member-alert' || screen === 'tl-alert' ? (
            <>
              <h3>Alert ALT-214 · Response time</h3>
              <div className="caf-data">
                {[
                  ['Severity', 'CRITICAL'],
                  ['State', 'OPEN'],
                  ['Related KPI', 'First Response Time'],
                  ['Observation', '4.2h; target ≤4.0h'],
                  ['Detected', '18 Oct 2026 · UTC'],
                  ['KPI truth', 'Deterministic, read-only'],
                ].map(([a, b]) => (
                  <div key={a}>
                    <span>{a}</span>
                    <strong>{b}</strong>
                  </div>
                ))}
              </div>
              <div className="caf-actions">
                {member ? (
                  <>
                    <button onClick={() => navigate('alert-ack')}>
                      Acknowledge alert →
                    </button>
                    <button
                      className="caf-light"
                      onClick={() => navigate('evidence-upload')}
                    >
                      Submit evidence →
                    </button>
                  </>
                ) : (
                  <>
                    <button onClick={() => navigate('investigate')}>
                      Open investigation →
                    </button>
                    <button onClick={() => navigate('followup')}>View follow-up →</button>
                    <button className="caf-light" onClick={() => navigate('resolve')}>
                      Resolution readiness →
                    </button>
                  </>
                )}
              </div>
            </>
          ) : screen === 'member-ack' ? (
            <>
              <h3>Confirm acknowledgement</h3>
              <div className="caf-data">
                <div>
                  <span>Alert</span>
                  <strong>ALT-214</strong>
                </div>
                <div>
                  <span>Current state</span>
                  <strong>OPEN</strong>
                </div>
                <div>
                  <span>Transition</span>
                  <strong>OPEN → ACKNOWLEDGED only</strong>
                </div>
              </div>
              <form onSubmit={submit}>
                <label>
                  Optional acknowledgement note
                  <textarea
                    rows={4}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Add context only if authorized"
                  />
                </label>
                <label className="caf-check">
                  <input type="checkbox" required /> I understand this only acknowledges
                  the alert and does not resolve it.
                </label>
                <button type="submit">Review acknowledgement · demo</button>
              </form>
            </>
          ) : screen === 'tl-followup' ? (
            <>
              <h3>Follow-up FUP-062</h3>
              <div className="caf-data">
                {[
                  ['Case', 'ALT-214'],
                  ['Owner', 'Amaya Silva'],
                  ['Due', '21 Oct 2026'],
                  ['Initial state', 'IN_PROGRESS'],
                  ['Mandatory', 'Required before resolution'],
                ].map(([a, b]) => (
                  <div key={a}>
                    <span>{a}</span>
                    <strong>{b}</strong>
                  </div>
                ))}
              </div>
              <form onSubmit={submit}>
                <label>
                  Status
                  <select value={status} onChange={(e) => setStatus(e.target.value)}>
                    {['NOT_STARTED', 'IN_PROGRESS', 'BLOCKED', 'COMPLETED'].map((x) => (
                      <option key={x}>{x}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Progress note
                  <textarea
                    rows={4}
                    required
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Record factual progress and blockers"
                  />
                </label>
                <button type="submit">Review follow-up update · demo</button>
              </form>
              <div className="caf-actions">
                <button className="caf-light" onClick={() => navigate('resolve')}>
                  Resolution readiness →
                </button>
              </div>
            </>
          ) : screen === 'tl-resolve' ? (
            <>
              <h3>Resolution requirements</h3>
              <div className="caf-data">
                <div>
                  <span>Acknowledgement</span>
                  <strong>Required; server-verified</strong>
                </div>
                <div>
                  <span>Mandatory follow-up</span>
                  <strong>Must be COMPLETED</strong>
                </div>
                <div>
                  <span>Resolution reason</span>
                  <strong>Required</strong>
                </div>
              </div>
              <form onSubmit={submit}>
                <label>
                  Resolution reason *
                  <textarea
                    required
                    rows={4}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Describe verified resolution and completed follow-up"
                  />
                </label>
                <label>
                  Assigned owner
                  <input
                    value={owner}
                    onChange={(e) => setOwner(e.target.value)}
                    placeholder="Authorized Team Leader (preview)"
                  />
                </label>
                <button type="submit">Review resolution · demo</button>
              </form>
              <p className="caf-notice">
                Resolution is disabled pending backend acknowledgement/follow-up checks,
                permission verification and audit.
              </p>
            </>
          ) : screen === 'admin-team' ? (
            <>
              <h3>Register scoped Team</h3>
              <form onSubmit={submit}>
                <label>
                  Team name *
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Customer Service - West"
                  />
                </label>
                <label>
                  Parent OrganizationUnit *
                  <select required value={unit} onChange={(e) => setUnit(e.target.value)}>
                    <option value="">Choose authorized unit</option>
                    <option>Operations / Support</option>
                    <option>Operations / Field</option>
                  </select>
                </label>
                <label>
                  Team Leader (optional)
                  <select>
                    <option>Assign later</option>
                    <option>Eligible Team Leader</option>
                  </select>
                </label>
                <label>
                  Membership start
                  <input type="date" />
                </label>
                <button type="submit">Review Team · demo</button>
              </form>
            </>
          ) : (
            <>
              <h3>Issue authorized invitation</h3>
              <form onSubmit={submit}>
                <label>
                  Work email *
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="user@example.org"
                  />
                </label>
                <label>
                  Role *
                  <select required value={role} onChange={(e) => setRole(e.target.value)}>
                    <option value="">Choose authorized role</option>
                    <option value="TEAM_LEADER">Team Leader</option>
                    <option value="MEMBER">Member</option>
                  </select>
                </label>
                <label>
                  Authorized Team *
                  <select required value={team} onChange={(e) => setTeam(e.target.value)}>
                    <option value="">Select team</option>
                    <option>Customer Support</option>
                    <option>Field Operations</option>
                  </select>
                </label>
                <p>
                  Single-use invitation; expires after 24 hours; password setup and TOTP
                  required.
                </p>
                <button type="submit">Review Invitation · demo</button>
              </form>
            </>
          )}
          {review && (
            <div role="status" className="caf-notice">
              {feedback}{' '}
              {screen === 'admin-invite' ? email : screen === 'admin-team' ? name : ''}
            </div>
          )}
        </section>
        <aside className="caf-card">
          {controls}
          <div className="caf-warning">
            Demonstration only: no account creation, invitation email, acknowledgement,
            follow-up update or resolution is performed.
          </div>
        </aside>
      </div>
    </div>
  );
}
