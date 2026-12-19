import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CheckCircle2,
  Crown,
  KeyRound,
  LogIn,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatCognitoError } from '../services/authService';
import { DiamondDivider, SnowCapDecor } from '../components/FestiveIllustrations';
import { isValidEmail } from '../utils/validation';

function resolveSafeRedirect(from) {
  if (typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')) {
    return from;
  }
  return '/dashboard';
}

export default function Login() {
  const {
    isMockMode,
    isCognitoConfigured,
    authModeLabel,
    login,
    cognitoLogin,
    cognitoRegister,
    cognitoConfirm,
    cognitoResendCode,
    cognitoForgotPassword,
    cognitoResetPassword,
  } = useAuth();

  // Local Mock Mode state
  const [form, setForm] = useState({ email: '', code: '' });

  // Amazon Cognito mode state
  const [authTab, setAuthTab] = useState('signin'); // 'signin' | 'register' | 'confirm' | 'forgot' | 'reset'
  const [cognitoForm, setCognitoForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    verificationCode: '',
    newPassword: '',
    confirmNewPassword: '',
  });
  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = resolveSafeRedirect(location.state?.from);

  const handleMockSubmit = (e) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!isValidEmail(form.email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!form.code.trim()) {
      setError('Please enter your exchange invitation code.');
      return;
    }

    try {
      login({ email: form.email, code: form.code });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message || 'Unable to sign in.');
    }
  };

  const handleDemoLogin = (email, code, target) => {
    setError('');
    setNotice('');
    try {
      login({ email, code });
      navigate(target, { replace: true });
    } catch (err) {
      setError(err.message || 'Could not start demo session.');
    }
  };

  const handleCognitoSignIn = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!isValidEmail(cognitoForm.email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!cognitoForm.password) {
      setError('Please enter your password.');
      return;
    }

    setBusy(true);
    try {
      const result = await cognitoLogin({
        email: cognitoForm.email,
        password: cognitoForm.password,
      });
      if (result.isSignedIn) {
        const target = redirectTo === '/login' ? '/create' : redirectTo;
        navigate(target, { replace: true });
      } else if (result.nextStep?.signInStep === 'CONFIRM_SIGN_UP') {
        setAuthTab('confirm');
        setNotice('Please verify your email address with the OTP code sent to your inbox before signing in.');
      } else if (result.nextStep?.signInStep === 'RESET_PASSWORD') {
        setAuthTab('forgot');
        setNotice('A password reset is required. Request a reset code below to set a new password.');
      } else {
        setNotice(`Additional verification required: ${result.nextStep?.signInStep || 'check email'}.`);
      }
    } catch (err) {
      if (err?.name === 'UserNotConfirmedException') {
        setAuthTab('confirm');
      }
      setError(formatCognitoError(err, 'Cognito sign-in failed.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCognitoRegister = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!cognitoForm.name.trim()) {
      setError('Please enter your display name.');
      return;
    }
    if (!isValidEmail(cognitoForm.email)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (cognitoForm.password.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (cognitoForm.password !== cognitoForm.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      const result = await cognitoRegister({
        email: cognitoForm.email,
        password: cognitoForm.password,
        name: cognitoForm.name,
      });
      if (result.isSignUpComplete) {
        setAuthTab('signin');
        setNotice('Account created! You can now sign in with your email and password.');
      } else {
        setAuthTab('confirm');
        setNotice('Verification code sent to your email. Enter it below to confirm your account.');
      }
    } catch (err) {
      setError(formatCognitoError(err, 'Cognito registration failed.'));
    } finally {
      setBusy(false);
    }
  };

  const handleCognitoConfirm = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!isValidEmail(cognitoForm.email)) {
      setError('Please enter the email address you registered with.');
      return;
    }
    if (!cognitoForm.verificationCode.trim()) {
      setError('Please enter the verification code from your email.');
      return;
    }

    setBusy(true);
    try {
      await cognitoConfirm({
        email: cognitoForm.email,
        code: cognitoForm.verificationCode,
      });
      setCognitoForm((prev) => ({ ...prev, verificationCode: '' }));
      setAuthTab('signin');
      setNotice('Email verified! Sign in with your password to continue.');
    } catch (err) {
      setError(formatCognitoError(err, 'Verification failed.'));
    } finally {
      setBusy(false);
    }
  };

  const handleResendCode = async () => {
    setError('');
    setNotice('');

    if (!isValidEmail(cognitoForm.email)) {
      setError('Enter your registered email address first to resend the verification code.');
      return;
    }

    setResending(true);
    try {
      const result = await cognitoResendCode(cognitoForm.email);
      setNotice(`A new verification code was sent to ${result.destination}.`);
    } catch (err) {
      setError(formatCognitoError(err, 'Could not resend verification code.'));
    } finally {
      setResending(false);
    }
  };

  const handleForgotPassword = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!isValidEmail(cognitoForm.email)) {
      setError('Please enter your account email address.');
      return;
    }

    setBusy(true);
    try {
      await cognitoForgotPassword(cognitoForm.email);
      setAuthTab('reset');
      setNotice('If an account exists for that email, a password reset code has been sent. Enter the code and your new password below.');
    } catch (err) {
      setError(formatCognitoError(err, 'Could not start password reset.'));
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!isValidEmail(cognitoForm.email)) {
      setError('Please enter your account email address.');
      return;
    }
    if (!cognitoForm.verificationCode.trim()) {
      setError('Please enter the reset code sent to your email.');
      return;
    }
    if (cognitoForm.newPassword.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }
    if (cognitoForm.newPassword !== cognitoForm.confirmNewPassword) {
      setError('New passwords do not match.');
      return;
    }

    setBusy(true);
    try {
      await cognitoResetPassword({
        email: cognitoForm.email,
        code: cognitoForm.verificationCode,
        newPassword: cognitoForm.newPassword,
      });
      setCognitoForm((prev) => ({
        ...prev,
        verificationCode: '',
        password: '',
        newPassword: '',
        confirmNewPassword: '',
      }));
      setAuthTab('signin');
      setNotice('Password reset successfully! Sign in with your new password.');
    } catch (err) {
      setError(formatCognitoError(err, 'Could not reset password.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="page-section">
      <div className="container" style={{ maxWidth: 920 }}>
        <div className="grid-2" style={{ alignItems: 'start', gap: 28 }}>
          <div className="card" style={{ padding: '30px 28px' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              <span className="badge badge-gold">
                {isMockMode ? <LogIn size={13} /> : <ShieldCheck size={13} />}
                {authModeLabel}
              </span>
            </div>

            <h1 className="page-title" style={{ marginBottom: 6 }}>
              Access Your Exchange
            </h1>
            <p className="page-subtitle" style={{ marginBottom: 22 }}>
              {isMockMode
                ? 'Local testing mode (no AWS connected). Sign in with the email and exchange code you used when creating or joining.'
                : 'Sign in securely with Amazon Cognito to create, join, and manage your private Secret Santa exchange.'}
            </p>

            {isMockMode ? (
              <div className="alert alert-info" style={{ marginBottom: 18 }}>
                <Sparkles size={17} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  Running in <strong>Local Mock Mode</strong>. Data is stored in your browser for local testing. To enable real AWS Cognito authentication, set <code>VITE_USE_MOCK_API=false</code> and Cognito pool env vars.
                </span>
              </div>
            ) : !isCognitoConfigured ? (
              <div className="alert alert-error" style={{ marginBottom: 18 }}>
                <AlertCircle size={17} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>
                  AWS mode is enabled, but <code>VITE_COGNITO_USER_POOL_ID</code> and <code>VITE_COGNITO_USER_POOL_CLIENT_ID</code> are missing in <code>frontend/.env</code>.
                </span>
              </div>
            ) : null}

            {notice && (
              <div className="alert alert-success" style={{ marginBottom: 18 }}>
                <CheckCircle2 size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{notice}</span>
              </div>
            )}

            {error && (
              <div className="alert alert-error" style={{ marginBottom: 18 }}>
                <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 2 }} />
                <span>{error}</span>
              </div>
            )}

            {isMockMode ? (
              <form onSubmit={handleMockSubmit} className="form-grid" noValidate>
                <div className="form-group">
                  <label htmlFor="login-email" className="form-label">
                    Email Address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    className="input"
                    placeholder="you@example.com"
                    value={form.email}
                    onChange={(e) => setForm((prev) => ({ ...prev, email: e.target.value }))}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="login-code" className="form-label">
                    Exchange Code
                  </label>
                  <input
                    id="login-code"
                    type="text"
                    className="input"
                    placeholder="e.g., XMAS26"
                    style={{ letterSpacing: '0.08em', fontWeight: 600 }}
                    value={form.code}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, code: e.target.value.toUpperCase() }))
                    }
                  />
                </div>

                <button type="submit" className="btn btn-primary btn-lg">
                  <LogIn size={17} />
                  Sign In (Local Mock)
                </button>
              </form>
            ) : (
              <>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
                  <button
                    type="button"
                    className={`btn btn-sm ${authTab === 'signin' ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => {
                      setAuthTab('signin');
                      setError('');
                    }}
                  >
                    <LogIn size={14} />
                    Sign In
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${authTab === 'register' ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => {
                      setAuthTab('register');
                      setError('');
                    }}
                  >
                    <UserPlus size={14} />
                    Create Account
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${authTab === 'confirm' ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => {
                      setAuthTab('confirm');
                      setError('');
                    }}
                  >
                    <KeyRound size={14} />
                    Verify Email
                  </button>
                  <button
                    type="button"
                    className={`btn btn-sm ${authTab === 'forgot' || authTab === 'reset' ? 'btn-primary' : 'btn-outline'}`}
                    onClick={() => {
                      setAuthTab('forgot');
                      setError('');
                    }}
                  >
                    <RefreshCw size={14} />
                    Reset Password
                  </button>
                </div>

                {authTab === 'signin' && (
                  <form onSubmit={handleCognitoSignIn} className="form-grid" noValidate>
                    <div className="form-group">
                      <label htmlFor="cognito-email" className="form-label">
                        Email Address
                      </label>
                      <input
                        id="cognito-email"
                        type="email"
                        autoComplete="email"
                        className="input"
                        placeholder="you@example.com"
                        value={cognitoForm.email}
                        onChange={(e) =>
                          setCognitoForm((prev) => ({ ...prev, email: e.target.value }))
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="cognito-password" className="form-label">
                        <span>Password</span>
                        <button
                          type="button"
                          className="btn-ghost"
                          style={{
                            border: 'none',
                            background: 'none',
                            padding: 0,
                            fontSize: '0.82rem',
                            color: 'var(--christmas-red)',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                          onClick={() => {
                            setAuthTab('forgot');
                            setError('');
                            setNotice('');
                          }}
                        >
                          Forgot password?
                        </button>
                      </label>
                      <input
                        id="cognito-password"
                        type="password"
                        autoComplete="current-password"
                        className="input"
                        placeholder="Enter your password"
                        value={cognitoForm.password}
                        onChange={(e) =>
                          setCognitoForm((prev) => ({ ...prev, password: e.target.value }))
                        }
                      />
                    </div>
                    <button
                      type="submit"
                      className="btn btn-primary btn-lg"
                      disabled={busy || !isCognitoConfigured}
                    >
                      {busy ? <span className="spinner" /> : <ShieldCheck size={17} />}
                      {busy ? 'Signing in...' : 'Sign In with Cognito'}
                    </button>
                  </form>
                )}

                {authTab === 'register' && (
                  <form onSubmit={handleCognitoRegister} className="form-grid" noValidate>
                    <div className="form-group">
                      <label htmlFor="reg-name" className="form-label">
                        Full Name
                      </label>
                      <input
                        id="reg-name"
                        type="text"
                        autoComplete="name"
                        className="input"
                        placeholder="Your name"
                        value={cognitoForm.name}
                        onChange={(e) =>
                          setCognitoForm((prev) => ({ ...prev, name: e.target.value }))
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="reg-email" className="form-label">
                        Email Address
                      </label>
                      <input
                        id="reg-email"
                        type="email"
                        autoComplete="email"
                        className="input"
                        placeholder="you@example.com"
                        value={cognitoForm.email}
                        onChange={(e) =>
                          setCognitoForm((prev) => ({ ...prev, email: e.target.value }))
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="reg-password" className="form-label">
                        Password
                      </label>
                      <input
                        id="reg-password"
                        type="password"
                        autoComplete="new-password"
                        className="input"
                        placeholder="Min 8 chars (upper, lower, number, symbol)"
                        value={cognitoForm.password}
                        onChange={(e) =>
                          setCognitoForm((prev) => ({ ...prev, password: e.target.value }))
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="reg-confirm-password" className="form-label">
                        Confirm Password
                      </label>
                      <input
                        id="reg-confirm-password"
                        type="password"
                        autoComplete="new-password"
                        className="input"
                        placeholder="Re-enter your password"
                        value={cognitoForm.confirmPassword}
                        onChange={(e) =>
                          setCognitoForm((prev) => ({ ...prev, confirmPassword: e.target.value }))
                        }
                      />
                    </div>
                    <button
                      type="submit"
                      className="btn btn-primary btn-lg"
                      disabled={busy || !isCognitoConfigured}
                    >
                      {busy ? <span className="spinner" /> : <UserPlus size={17} />}
                      {busy ? 'Creating account...' : 'Register with Cognito'}
                    </button>
                  </form>
                )}

                {authTab === 'confirm' && (
                  <form onSubmit={handleCognitoConfirm} className="form-grid" noValidate>
                    <div className="form-group">
                      <label htmlFor="confirm-email" className="form-label">
                        Email Address
                      </label>
                      <input
                        id="confirm-email"
                        type="email"
                        autoComplete="email"
                        className="input"
                        placeholder="you@example.com"
                        value={cognitoForm.email}
                        onChange={(e) =>
                          setCognitoForm((prev) => ({ ...prev, email: e.target.value }))
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="confirm-code" className="form-label">
                        Verification Code
                      </label>
                      <input
                        id="confirm-code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        className="input"
                        placeholder="6-digit code from email"
                        value={cognitoForm.verificationCode}
                        onChange={(e) =>
                          setCognitoForm((prev) => ({
                            ...prev,
                            verificationCode: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <button
                      type="submit"
                      className="btn btn-primary btn-lg"
                      disabled={busy || !isCognitoConfigured}
                    >
                      {busy ? <span className="spinner" /> : <KeyRound size={17} />}
                      {busy ? 'Verifying...' : 'Confirm Email'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      disabled={resending || busy || !isCognitoConfigured}
                      onClick={handleResendCode}
                    >
                      {resending ? <span className="spinner" /> : <RefreshCw size={14} />}
                      {resending ? 'Sending new code...' : 'Resend Verification Code'}
                    </button>
                  </form>
                )}

                {authTab === 'forgot' && (
                  <form onSubmit={handleForgotPassword} className="form-grid" noValidate>
                    <div className="form-group">
                      <label htmlFor="forgot-email" className="form-label">
                        Account Email Address
                      </label>
                      <input
                        id="forgot-email"
                        type="email"
                        autoComplete="email"
                        className="input"
                        placeholder="you@example.com"
                        value={cognitoForm.email}
                        onChange={(e) =>
                          setCognitoForm((prev) => ({ ...prev, email: e.target.value }))
                        }
                      />
                    </div>
                    <button
                      type="submit"
                      className="btn btn-primary btn-lg"
                      disabled={busy || !isCognitoConfigured}
                    >
                      {busy ? <span className="spinner" /> : <RefreshCw size={17} />}
                      {busy ? 'Sending reset code...' : 'Send Password Reset Code'}
                    </button>
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      onClick={() => {
                        setAuthTab('reset');
                        setError('');
                      }}
                    >
                      Already have a reset code?
                    </button>
                  </form>
                )}

                {authTab === 'reset' && (
                  <form onSubmit={handleResetPassword} className="form-grid" noValidate>
                    <div className="form-group">
                      <label htmlFor="reset-email" className="form-label">
                        Email Address
                      </label>
                      <input
                        id="reset-email"
                        type="email"
                        autoComplete="email"
                        className="input"
                        placeholder="you@example.com"
                        value={cognitoForm.email}
                        onChange={(e) =>
                          setCognitoForm((prev) => ({ ...prev, email: e.target.value }))
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="reset-code" className="form-label">
                        Reset OTP Code
                      </label>
                      <input
                        id="reset-code"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        className="input"
                        placeholder="6-digit code from email"
                        value={cognitoForm.verificationCode}
                        onChange={(e) =>
                          setCognitoForm((prev) => ({
                            ...prev,
                            verificationCode: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="reset-new-password" className="form-label">
                        New Password
                      </label>
                      <input
                        id="reset-new-password"
                        type="password"
                        autoComplete="new-password"
                        className="input"
                        placeholder="Min 8 chars (upper, lower, number, symbol)"
                        value={cognitoForm.newPassword}
                        onChange={(e) =>
                          setCognitoForm((prev) => ({ ...prev, newPassword: e.target.value }))
                        }
                      />
                    </div>
                    <div className="form-group">
                      <label htmlFor="reset-confirm-password" className="form-label">
                        Confirm New Password
                      </label>
                      <input
                        id="reset-confirm-password"
                        type="password"
                        autoComplete="new-password"
                        className="input"
                        placeholder="Re-enter your new password"
                        value={cognitoForm.confirmNewPassword}
                        onChange={(e) =>
                          setCognitoForm((prev) => ({
                            ...prev,
                            confirmNewPassword: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <button
                      type="submit"
                      className="btn btn-primary btn-lg"
                      disabled={busy || !isCognitoConfigured}
                    >
                      {busy ? <span className="spinner" /> : <KeyRound size={17} />}
                      {busy ? 'Resetting password...' : 'Reset Password'}
                    </button>
                  </form>
                )}
              </>
            )}

            <div
              style={{
                marginTop: 20,
                paddingTop: 16,
                borderTop: '1px solid var(--border-subtle)',
                display: 'flex',
                flexWrap: 'wrap',
                gap: 14,
                fontSize: '0.88rem',
              }}
            >
              <Link to="/create" style={{ color: 'var(--forest-green)', fontWeight: 600 }}>
                Create new exchange
              </Link>
              <span style={{ color: 'var(--text-muted)' }}>•</span>
              <Link to="/join" style={{ color: 'var(--christmas-red)', fontWeight: 600 }}>
                Join with invite code
              </Link>
            </div>
          </div>

          <div className="card-forest split-festive-panel" style={{ padding: '36px 28px' }}>
            <SnowCapDecor />
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, color: 'var(--gold)', fontSize: '0.8rem', fontWeight: 700, letterSpacing: '0.08em', marginBottom: 10 }}>
              <Sparkles size={14} />
              {isMockMode ? 'LOCAL MOCK DEMO ACCOUNTS' : 'SECURE AWS AUTHENTICATION'}
            </div>
            <h2 style={{ fontSize: '1.5rem', marginBottom: 10 }}>
              {isMockMode ? (
                <>
                  Try Pre-Seeded <em className="editorial-italic-gold">Exchanges</em>
                </>
              ) : (
                <>
                  Protected by <em className="editorial-italic-gold">Amazon Cognito</em>
                </>
              )}
            </h2>
            <p style={{ color: 'rgba(255, 249, 239, 0.82)', fontSize: '0.93rem', marginBottom: 16 }}>
              {isMockMode
                ? 'Jump straight into local browser demo accounts (no AWS required) to test organizer draws, restricted pairs, wishlists, notifications, and the Secret Santa reveal.'
                : 'Your password is verified by Amazon Cognito. API Gateway validates your JWT token on every request so private wishlists and Secret Santa matches stay protected.'}
            </p>
            <DiamondDivider light />
            <div style={{ marginBottom: 14 }} />

            {isMockMode ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div
                  style={{
                    background: 'rgba(255, 255, 255, 0.08)',
                    border: '1px solid rgba(255, 255, 255, 0.16)',
                    borderRadius: 16,
                    padding: 18,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 6 }}>
                    <span style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                      <Crown size={16} style={{ color: '#E5B85C' }} />
                      Organizer View (XMAS26)
                    </span>
                    <span className="badge badge-gold">Open Draw</span>
                  </div>
                  <p style={{ fontSize: '0.85rem', color: 'rgba(255, 249, 239, 0.78)', marginBottom: 14 }}>
                    Sign in as <strong>Ananya Sharma</strong>. 5 cross-city friends, 1 restricted pair
                    ready—click &ldquo;Generate Secret Santa&rdquo; or test dropout rematching.
                  </p>
                  <button
                    type="button"
                    className="btn btn-gold btn-sm"
                    onClick={() => handleDemoLogin('ananya@example.com', 'XMAS26', '/dashboard')}
                  >
                    Continue as Organizer
                  </button>
                </div>

                <div
                  style={{
                    background: 'rgba(255, 255, 255, 0.08)',
                    border: '1px solid rgba(255, 255, 255, 0.16)',
                    borderRadius: 16,
                    padding: 18,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 6 }}>
                    <span style={{ fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 7 }}>
                      <UserCheck size={16} style={{ color: '#E5B85C' }} />
                      Participant View (DEMO26)
                    </span>
                    <span className="badge badge-green">Draw Complete</span>
                  </div>
                  <p style={{ fontSize: '0.85rem', color: 'rgba(255, 249, 239, 0.78)', marginBottom: 14 }}>
                    Sign in as <strong>Sara Fernandes</strong>. Manage your private wishlist and unwrap
                    your Secret Santa match immediately.
                  </p>
                  <button
                    type="button"
                    className="btn btn-outline-light btn-sm"
                    onClick={() => handleDemoLogin('sara@example.com', 'DEMO26', '/reveal')}
                  >
                    Preview Secret Reveal
                  </button>
                </div>
              </div>
            ) : (
              <ul style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: '0.9rem', color: 'rgba(255, 249, 239, 0.85)', listStyle: 'none', padding: 0 }}>
                <li>• Email verification required before signing in</li>
                <li>• Short-lived JWT tokens verified by API Gateway</li>
                <li>• Zero AWS secrets stored in browser code</li>
                <li>• Strict per-user privacy on wishlists &amp; assignments</li>
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
