import { useState, type FormEvent } from 'react';
import './ManagementFlows.css';
export type ManagementPage =
  | 'transfer-request'
  | 'transfer-review'
  | 'member-comment'
  | 'member-kpi-context'
  | 'root-category';
export function ManagementFlows({
  kind,
  onBack,
}: {
  kind: ManagementPage;
  onBack: () => void;
}) {
  const [member, setMember] = useState('');
  const [destination, setDestination] = useState('');
  const [reason, setReason] = useState('');
  const [decision, setDecision] = useState('');
  const [comment, setComment] = useState('');
  const [category, setCategory] = useState('');
  const [message, setMessage] = useState('');
  const titles: Record<ManagementPage, string> = {
    'transfer-request': 'Request Member Transfer',
    'transfer-review': 'Review Transfer Request',
    'member-comment': 'Add Contextual Comment',
    'member-kpi-context': 'KPI Context Form',
    'root-category': 'Manage Root-Cause Categories',
  };
  const rules: Record<ManagementPage, string[]> = {
    'transfer-request': [
      'Team Leader requests transfers but cannot approve or execute them',
      'Destination eligibility and both scopes require server verification',
      'Preserve membership and transfer history',
    ],
    'transfer-review': [
      'Only authorized Admin can approve or reject within assigned scope',
      'Both origin and destination must be within permitted authority',
      'Record decision reason, effective date and history',
    ],
    'member-comment': [
      'Comment must relate to an own or authorized case',
      'Changes to KPI status, formula or values are forbidden',
      'Comments and revisions require auditing',
    ],
    'member-kpi-context': [
      'Member may provide contextual information for authorized KPI period',
      'Context cannot override deterministic KPI observations',
      'Unauthorized records return access denied',
    ],
    'root-category': [
      'Authorized Admin manages categories within assigned scope; Super Admin has governance authority',
      'Referenced categories are deactivated, never hard deleted',
      'Mutations must be audited and historical references retained',
    ],
  };
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage(
      'Form reviewed locally only. No server action, transfer, context submission or category change occurred.',
    );
  };
  return (
    <div className="mf-shell">
      <header>
        <div>
          <p>ROLE-SCOPED MANAGEMENT · UI PREVIEW</p>
          <span>Authorization = Role + Scope + Permission</span>
        </div>
        <button onClick={onBack} type="button" className="mf-back">
          Back
        </button>
      </header>
      <div className="mf-columns">
        <section className="mf-card">
          <h3>Configuration and review</h3>
          <form onSubmit={submit}>
            {kind === 'transfer-request' && (
              <>
                <label>
                  Member in assigned Team *
                  <select
                    required
                    value={member}
                    onChange={(e) => setMember(e.target.value)}
                  >
                    <option value="">Select Member</option>
                    <option>Amaya Silva</option>
                    <option>Sahan Perera</option>
                  </select>
                </label>
                <label>
                  Eligible destination Team *
                  <select
                    required
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                  >
                    <option value="">Select destination</option>
                    <option>Operations Support Team</option>
                    <option>Field Operations Team</option>
                  </select>
                </label>
                <label>
                  Reason for transfer *
                  <textarea
                    required
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    rows={4}
                    placeholder="Skills alignment or capacity needs"
                  />
                </label>
                <label>
                  Additional context
                  <textarea rows={3} placeholder="Optional supporting note" />
                </label>
              </>
            )}
            {kind === 'transfer-review' && (
              <>
                <div className="mf-info">
                  Pending request: Member from Support → Field Operations · awaiting
                  scoped Admin review
                </div>
                <label>
                  Decision *
                  <select
                    required
                    value={decision}
                    onChange={(e) => setDecision(e.target.value)}
                  >
                    <option value="">Choose decision</option>
                    <option value="APPROVE">Approve (preview)</option>
                    <option value="REJECT">Reject (preview)</option>
                  </select>
                </label>
                <label>
                  Decision reason *
                  <textarea
                    required
                    rows={4}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Document reviewed scope, eligibility and rationale"
                  />
                </label>
                <label>
                  Effective date *<input required type="date" />
                </label>
              </>
            )}
            {(kind === 'member-comment' || kind === 'member-kpi-context') && (
              <>
                <div className="mf-info">
                  {kind === 'member-comment'
                    ? 'Authorized case: ALT-214'
                    : 'Authorized KPI: Escalation timeliness · current observation period'}
                </div>
                <label>
                  {kind === 'member-comment'
                    ? 'Contextual comment'
                    : 'KPI period context'}{' '}
                  *
                  <textarea
                    required
                    rows={6}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder="Record relevant factual context"
                  />
                </label>
                <label className="mf-confirm">
                  <input type="checkbox" required /> I understand that this information
                  cannot alter KPI truth.
                </label>
              </>
            )}
            {kind === 'root-category' && (
              <>
                <div className="mf-info">
                  Existing categories: Operational bottleneck · Data quality impact ·
                  Process exception
                </div>
                <label>
                  Category name *
                  <input
                    required
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    placeholder="Category display name"
                  />
                </label>
                <label>
                  Management action *
                  <select
                    required
                    value={decision}
                    onChange={(e) => setDecision(e.target.value)}
                  >
                    <option value="">Choose action</option>
                    <option>Create authorized category</option>
                    <option>Deactivate existing category</option>
                  </select>
                </label>
                <label>
                  Change reason *
                  <textarea
                    required
                    rows={3}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
              </>
            )}
            <button type="submit">
              {kind === 'transfer-request'
                ? 'Review and submit'
                : kind === 'transfer-review'
                  ? 'Review decision'
                  : kind === 'root-category'
                    ? 'Review category change'
                    : 'Submit context'}{' '}
              · Preview
            </button>
          </form>
          {message && (
            <div role="status" className="mf-status">
              {message}
            </div>
          )}
        </section>
        <aside className="mf-card">
          <h3>Rules and safeguards</h3>
          {rules[kind].map((x) => (
            <p className="mf-rule" key={x}>
              {x}
            </p>
          ))}
          <div className="mf-warning">
            Demo interface only. Permissions, ownership, history, approvals and audit
            records must be implemented and verified server-side.
          </div>
        </aside>
      </div>
    </div>
  );
}
