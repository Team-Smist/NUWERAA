import { useState, type FormEvent } from 'react';
import './onboarding.css';
import { SuperAdminBootstrap } from './SuperAdminBootstrap';

type Flow = 'welcome' | 'bootstrap' | 'invitation' | 'login';
const bootstrapSteps = [
  {
    title: 'Initial Super Admin activation',
    hint: 'Deployment-issued one-time bootstrap verification',
    label: 'Enter authorized one-time bootstrap secret',
    note: 'Bootstrap token is single-use; its expiry follows deployment policy.',
    action: 'Verify & Continue',
  },
  {
    title: 'Secure account setup',
    hint: 'Set password using approved password policy',
    label: 'New password',
    note: 'Bootstrap credential must be consumed after successful verification.',
    action: 'Save Password',
  },
  {
    title: 'Mandatory two-factor authentication',
    hint: 'Authenticator application (TOTP)',
    label: 'Current authenticator code',
    note: 'A secure backend supplies the enrollment QR and verifies codes.',
    action: 'Verify MFA',
  },
  {
    title: 'Account recovery setup',
    hint: 'One-time recovery codes',
    label: 'Recovery code handling',
    note: 'Codes are generated and displayed once only after verified enrollment.',
    action: 'Continue to Onboarding',
  },
];
const invitationSteps = [
  {
    title: 'Verify your invitation',
    hint: 'An authorized administrator invited you to NUWERAA.',
    label: 'One-time invitation token',
    note: 'Invitation expires after 24 hours and can only be used once.',
    action: 'Verify invitation',
  },
  {
    title: 'Create your password',
    hint: 'Activate your invited account',
    label: 'New password',
    note: 'Role, organization scope and team are assigned, not selected.',
    action: 'Set password',
  },
  {
    title: 'Enroll authenticator MFA',
    hint: 'Connect your authenticator app',
    label: 'Current authenticator code',
    note: 'MFA enrollment and verification require the backend.',
    action: 'Verify MFA',
  },
  {
    title: 'Secure your recovery codes',
    hint: 'Recovery codes are displayed once after enrollment',
    label: 'Recovery confirmation',
    note: 'Store codes securely; do not put recovery codes into this prototype.',
    action: 'Complete activation',
  },
];
export function Onboarding() {
  const [flow, setFlow] = useState<Flow>('welcome');
  const [step, setStep] = useState(0);
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [demoComplete, setDemoComplete] = useState(false);
  const isBootstrap = flow === 'bootstrap';
  const steps = isBootstrap ? bootstrapSteps : invitationSteps;
  const current = steps[step];
  const enter = (next: Flow) => {
    setFlow(next);
    setStep(0);
    setMessage('');
    setDemoComplete(false);
    setEmail('');
  };
  const nextStep = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setMessage('');
    if (step < 3) {
      setStep(step + 1);
    } else {
      setDemoComplete(true);
    }
  };
  return (
    <div className="onboard">
      {import.meta.env.DEV && (
        <div className="onboard-preview-controls">
          <span>Development preview only</span>
          <div className="onboard-preview-menu">
            <button
              type="button"
              className="onboard-skip"
              aria-label="Skip onboarding and preview Super Admin dashboard"
              onClick={() => {
                window.location.hash = '/preview/super-admin/0';
              }}
            >
              Skip onboarding
            </button>
            <div className="onboard-preview-links" aria-label="Choose role preview">
              <a href="#/preview/super-admin/0">Super Admin</a>
              <a href="#/preview/admin/0">Admin</a>
              <a href="#/preview/team-leader/0">Team Leader</a>
              <a href="#/preview/member/0">Member</a>
            </div>
          </div>
        </div>
      )}
      <aside className="onboard-aside">
        <div className="onboard-brand">
          NUWERAA <span>SMIST / CUSTOMER APPLICATION</span>
        </div>
        <div className="onboard-intro">
          <p className="onboard-overline">
            {flow === 'bootstrap'
              ? 'SECURE FIRST-TIME SETUP'
              : flow === 'invitation'
                ? 'INVITATION-ONLY ACTIVATION'
                : flow === 'login'
                  ? 'SECURE ACCESS'
                  : 'WELCOME'}
          </p>
          <h1>
            {flow === 'bootstrap'
              ? 'Organization governance begins after MFA.'
              : flow === 'invitation'
                ? 'Your organization. Your assigned scope.'
                : flow === 'login'
                  ? 'Your KPIs, clear and actionable.'
                  : 'A unified view of organizational performance.'}
          </h1>
          <p>
            {flow === 'bootstrap'
              ? 'Only an operator-provisioned, one-time deployment bootstrap can activate the first Super Admin.'
              : flow === 'invitation'
                ? 'An authorized administrator creates invitations. You cannot create an account or choose your role.'
                : flow === 'login'
                  ? 'Existing invited users only. Password and authenticator MFA are mandatory.'
                  : 'A governed, role-scoped KPI monitoring platform.'}
          </p>
        </div>
        <div className="onboard-aside-footer">TEAM SMIST · UNIVERSITY OF MORATUWA</div>
      </aside>
      <main className="onboard-main">
        <div className="onboard-panel">
          <div className="onboard-kicker">NUWERAA · UI PROTOTYPE</div>
          {flow === 'welcome' ? (
            <>
              <h2>Welcome to NUWERAA</h2>
              <p className="onboard-description">
                Select the appropriate entry workflow. Actual account eligibility and role
                assignment are determined by the backend.
              </p>
              <div className="onboard-choices">
                <button onClick={() => enter('login')}>
                  Sign in to an existing account
                </button>
                <button onClick={() => enter('invitation')}>
                  Activate an invitation
                </button>
                <button onClick={() => enter('bootstrap')}>
                  First Super Admin deployment setup
                </button>
              </div>
            </>
          ) : flow === 'login' ? (
            <>
              <h2>Sign in & MFA</h2>
              <p className="onboard-description">
                Existing invited accounts only · no public registration.
              </p>
              <div className="onboard-info">AUTHENTICATION</div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setMessage(
                    'Frontend preview only. No credentials were submitted or verified. Backend authentication and MFA are not implemented.',
                  );
                }}
              >
                <label>
                  Email address
                  <input
                    type="email"
                    autoComplete="username"
                    required
                    placeholder="name@example.org"
                  />
                </label>
                <label>
                  Password
                  <input
                    type="password"
                    autoComplete="current-password"
                    required
                    placeholder="••••••••"
                  />
                </label>
                <label>
                  Authenticator code
                  <input
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    autoComplete="one-time-code"
                    required
                    placeholder="000000"
                  />
                </label>
                <button className="onboard-primary" type="submit">
                  Sign in securely
                </button>
              </form>
              <button className="onboard-link" onClick={() => enter('invitation')}>
                Invitation activation
              </button>
            </>
          ) : flow === 'bootstrap' ? (
            <SuperAdminBootstrap onBack={() => enter('welcome')} />
          ) : demoComplete ? (
            <>
              <h2>Prototype steps completed</h2>
              <p className="onboard-description">
                These screens were navigated locally. No token was verified, password
                stored, MFA enrolled, recovery code generated, or account activated.
              </p>
              <div className="onboard-info">
                Backend integration required before advancing to organization setup or a
                dashboard.
              </div>
              <button className="onboard-primary" onClick={() => enter('welcome')}>
                Return to welcome
              </button>
            </>
          ) : (
            <>
              <div className="onboard-progress">
                STEP {step + 1} OF 4 ·{' '}
                {isBootstrap ? 'DEPLOYMENT BOOTSTRAP' : 'INVITATION ACTIVATION'}
              </div>
              <div className="onboard-progress-track">
                <div style={{ width: ((step + 1) / 4) * 100 + '%' }} />
              </div>
              <h2>{current.title}</h2>
              <p className="onboard-description">{current.hint}</p>
              <div className="onboard-info">
                {isBootstrap ? 'SUPER ADMIN / FIRST-TIME SETUP' : 'ACCOUNT ACTIVATION'}
              </div>
              <form key={flow + '-' + step} onSubmit={nextStep}>
                {flow === 'invitation' && step === 0 && (
                  <label>
                    Invitation email (read-only in production)
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="invited@example.org"
                      required
                    />
                  </label>
                )}
                <label>
                  {current.label}
                  {step === 3 ? (
                    <div className="onboard-confirm">
                      Backend-generated recovery codes must only be displayed after
                      verified MFA. This prototype deliberately shows none.
                    </div>
                  ) : (
                    <input
                      required
                      type={step === 0 || step === 1 ? 'password' : 'text'}
                      autoComplete="off"
                      placeholder={
                        step === 2
                          ? '6-digit code'
                          : 'Prototype input — do not enter real credentials'
                      }
                      minLength={step === 2 ? 6 : 1}
                      maxLength={step === 2 ? 6 : undefined}
                      pattern={step === 2 ? '[0-9]{6}' : undefined}
                    />
                  )}
                </label>
                <p className="onboard-note">{current.note}</p>
                <div className="onboard-actions">
                  {step > 0 && (
                    <button
                      className="onboard-secondary"
                      type="button"
                      onClick={() => setStep(step - 1)}
                    >
                      Back
                    </button>
                  )}
                  <button className="onboard-primary" type="submit">
                    {current.action} · Preview
                  </button>
                </div>
              </form>
            </>
          )}
          {message && (
            <div className="onboard-warning" role="status">
              {message}
            </div>
          )}
          <p className="onboard-disclaimer">
            UI simulation only. Do not enter real credentials, invitation tokens or
            recovery codes. No secure identity, access or session API is connected.
          </p>
          {flow !== 'welcome' && (
            <button className="onboard-link" onClick={() => enter('welcome')}>
              Return to start
            </button>
          )}
        </div>
      </main>
    </div>
  );
}
