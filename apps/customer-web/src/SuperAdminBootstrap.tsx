import { useState, type FormEvent } from 'react';
import './SuperAdminBootstrap.css';
type Props = { onBack: () => void };
const titles = [
  'Initial Super Admin activation',
  'Secure account setup',
  'Mandatory two-factor authentication',
  'Account recovery setup',
];
const subtitles = [
  'Deployment-issued one-time bootstrap verification',
  'Set password using approved password policy',
  'Scan approved TOTP enrollment QR (design placeholder)',
  'Display recovery codes once after verified enrollment',
];
export function SuperAdminBootstrap({ onBack }: Props) {
  const [step, setStep] = useState(0);
  const [verified, setVerified] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [totp, setTotp] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [warning, setWarning] = useState('');
  const advance = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setWarning('');
    if (step === 1 && password !== confirmation) {
      setWarning('Password and confirmation do not match.');
      return;
    }
    if (step === 3 && !accepted) {
      setWarning('Confirm recovery-code handling before continuing.');
      return;
    }
    if (step === 3) {
      setVerified(true);
      return;
    }
    setStep((x) => x + 1);
  };
  return (
    <div className="sa-bootstrap">
      <div className="sa-bootstrap-steps" aria-label="Super Admin activation progress">
        {titles.map((title, index) => (
          <div
            key={title}
            className={
              index === step
                ? 'sa-bootstrap-step active'
                : index < step
                  ? 'sa-bootstrap-step done'
                  : 'sa-bootstrap-step'
            }
          >
            <span>{index + 1}</span>
            <small>{title}</small>
          </div>
        ))}
      </div>
      {verified ? (
        <>
          <h2>Activation walkthrough completed</h2>
          <p className="onboard-description">
            All four Figma bootstrap stages were reviewed in this frontend demonstration.
            The application did not validate a deployment token, persist a password,
            enroll TOTP, generate recovery codes, or activate an account.
          </p>
          <div className="onboard-info">
            Actual first-time onboarding begins only after verified MFA and backend
            authorization.
          </div>
          <button
            type="button"
            className="onboard-primary"
            onClick={() => {
              window.location.hash = '/preview/super-admin/first-time-setup';
            }}
          >
            Preview First-Time Configuration
          </button>
          <button type="button" className="onboard-link" onClick={onBack}>
            Return to start
          </button>
        </>
      ) : (
        <>
          <p className="onboard-progress">STEP {step + 1} OF 4 · DEPLOYMENT BOOTSTRAP</p>
          <h2>{titles[step]}</h2>
          <p className="onboard-description">{subtitles[step]}</p>
          <div className="onboard-info">SUPER ADMIN / SECURE FIRST-TIME SETUP</div>
          <form key={step} onSubmit={advance}>
            {step === 0 && (
              <>
                <label>
                  Enter authorized one-time bootstrap secret
                  <input
                    type="password"
                    autoComplete="off"
                    required
                    minLength={1}
                    placeholder="Use sample characters only"
                  />
                </label>
                <p className="onboard-note">
                  Token is single-use; expiry is deployment policy, not assumed 24 hours.
                  In production it must be checked and consumed server-side.
                </p>
              </>
            )}
            {step === 1 && (
              <>
                <label>
                  New password
                  <input
                    required
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Sample password only"
                  />
                </label>
                <label>
                  Confirm password
                  <input
                    required
                    type="password"
                    autoComplete="new-password"
                    minLength={8}
                    value={confirmation}
                    onChange={(e) => setConfirmation(e.target.value)}
                    placeholder="Repeat sample password"
                  />
                </label>
                <p className="onboard-note">
                  Bootstrap credential must be consumed after successful use. Password
                  policy must be validated by the backend.
                </p>
              </>
            )}
            {step === 2 && (
              <>
                <div
                  className="sa-bootstrap-qr"
                  aria-label="TOTP enrollment QR placeholder"
                >
                  <div aria-hidden="true" className="sa-bootstrap-qr-symbol">
                    ▦
                  </div>
                  <strong>Enrollment QR placeholder</strong>
                  <small>Actual QR and secret must come from the secure backend.</small>
                </div>
                <label>
                  Enter current authenticator code
                  <input
                    required
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    value={totp}
                    onChange={(e) => setTotp(e.target.value)}
                    placeholder="000000"
                  />
                </label>
                <p className="onboard-note">
                  After verified enrollment, generate one-time recovery codes securely. No
                  enrollment occurs in this preview.
                </p>
              </>
            )}
            {step === 3 && (
              <>
                <div className="sa-bootstrap-recovery">
                  <strong>Recovery codes: protected</strong>
                  <p>
                    Recovery codes are displayed once only after successful MFA
                    enrollment. This prototype does not generate or show any recovery
                    code.
                  </p>
                </div>
                <label className="sa-bootstrap-check">
                  <input
                    type="checkbox"
                    checked={accepted}
                    onChange={(e) => setAccepted(e.target.checked)}
                    required
                  />{' '}
                  Acknowledge recovery handling: securely save codes and never expose them
                  again.
                </label>
                <p className="onboard-note">
                  Super Admin account recovery is operator-assisted and audited.
                </p>
              </>
            )}
            {warning && (
              <p role="alert" className="onboard-warning">
                {warning}
              </p>
            )}
            <div className="onboard-actions">
              {step > 0 && (
                <button
                  type="button"
                  className="onboard-secondary"
                  onClick={() => {
                    setStep((x) => x - 1);
                    setWarning('');
                  }}
                >
                  Back
                </button>
              )}
              <button type="submit" className="onboard-primary">
                {
                  [
                    'Verify & Continue',
                    'Save Password',
                    'Verify MFA',
                    'Continue to Onboarding',
                  ][step]
                }{' '}
                · Preview
              </button>
            </div>
          </form>
          <button className="onboard-link" onClick={onBack}>
            Return to start
          </button>
        </>
      )}
      <p className="sa-bootstrap-safety">
        Privacy · Never display secrets in plaintext logs. Demonstration only: do not
        enter real tokens, passwords or authenticator codes.
      </p>
    </div>
  );
}
