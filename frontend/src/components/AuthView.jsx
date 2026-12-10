/**
 * @fileoverview Authentication Gateway Component (AuthView.jsx).
 *
 * Implements email/password sign-in, account creation with multiplayer color selection,
 * Google OAuth 2.0 sign-in, password reset requests, and token validation inside the
 * Collide 2.0 Event Horizon / Mineral Studio visual language.
 *
 * @module components/AuthView
 */

import React, { useState, useEffect } from 'react';
import {
  loginUser,
  registerUser,
  verifyEmail,
  googleLogin,
  getAuthConfig,
  requestPasswordReset,
  validateResetToken,
  resetPassword,
  formatErrorMessage,
} from '../services/api';
import { Eye, EyeOff, Check, ArrowLeft, KeyRound, Sun, Moon } from 'lucide-react';
import GalaxyCanvas from './GalaxyCanvas';
import CollideLogo from './CollideLogo';

const USER_COLORS = ['#38BDF8', '#A78BFA', '#34D399', '#FB923C', '#F472B6'];

export default function AuthView({
  onAuthSuccess,
  initialTab = 'signin',
  initialResetToken,
  onClearResetToken,
  onBackToLanding,
}) {
  const [activeTab, setActiveTab] = useState(initialResetToken ? 'reset' : initialTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [avatarColor, setAvatarColor] = useState(USER_COLORS[0]);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleClientId, setGoogleClientId] = useState('');

  const [resetToken, setResetToken] = useState(initialResetToken || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [tokenValidating, setTokenValidating] = useState(false);
  const [tokenValid, setTokenValid] = useState(false);
  const [resetTargetEmail, setResetTargetEmail] = useState('');
  const [resetSuccess, setResetSuccess] = useState(false);

  const [isLight, setIsLight] = useState(
    () =>
      document.documentElement.classList.contains('light') ||
      localStorage.getItem('collabide_theme') === 'light'
  );

  const toggleTheme = () => {
    document.documentElement.classList.add('theme-transition');
    setTimeout(() => document.documentElement.classList.remove('theme-transition'), 260);
    const nextIsLight = !isLight;
    setIsLight(nextIsLight);
    if (nextIsLight) {
      document.documentElement.classList.remove('dark');
      document.documentElement.classList.add('light');
      document.documentElement.setAttribute('data-theme', 'light');
      localStorage.setItem('collabide_theme', 'light');
    } else {
      document.documentElement.classList.remove('light');
      document.documentElement.classList.add('dark');
      document.documentElement.setAttribute('data-theme', 'dark');
      localStorage.setItem('collabide_theme', 'vs-dark');
    }
  };

  useEffect(() => {
    if (!initialResetToken && (initialTab === 'signin' || initialTab === 'signup')) {
      setActiveTab(initialTab);
    }
  }, [initialTab, initialResetToken]);

  useEffect(() => {
    async function loadConfig() {
      try {
        const config = await getAuthConfig();
        setGoogleClientId(config.googleClientId);
      } catch (err) {
        console.warn('Failed to load auth config:', err);
      }
    }
    loadConfig();
  }, []);

  useEffect(() => {
    if (initialResetToken) {
      setResetToken(initialResetToken);
      setActiveTab('reset');
      validateToken(initialResetToken);
    }
  }, [initialResetToken]);

  const validateToken = async (token) => {
    try {
      setTokenValidating(true);
      setError('');
      const data = await validateResetToken(token);
      if (data.valid) {
        setTokenValid(true);
        setResetTargetEmail(data.email || '');
      } else {
        setTokenValid(false);
        setError(data.message || 'Invalid or expired password reset link.');
      }
    } catch (err) {
      setTokenValid(false);
      setError(formatErrorMessage(err, 'Invalid or expired reset link. Reset links expire after 30 minutes.'));
    } finally {
      setTokenValidating(false);
    }
  };

  const handleGoogleSignIn = () => {
    if (!googleClientId) {
      setError('Google sign-in is still loading. Please try again in a moment.');
      return;
    }
    if (!window.google) {
      setError('Google sign-in is unavailable. Please check your connection or ad blocker.');
      return;
    }

    try {
      const client = window.google.accounts.oauth2.initTokenClient({
        client_id: googleClientId,
        scope: 'openid email profile',
        callback: async (tokenResponse) => {
          if (tokenResponse && tokenResponse.access_token) {
            setLoading(true);
            setError('');
            try {
              const data = await googleLogin(tokenResponse.access_token);
              onAuthSuccess(data.user);
            } catch (err) {
              setError(formatErrorMessage(err, 'Google authentication failed. Please try again.'));
            } finally {
              setLoading(false);
            }
          }
        },
        error_callback: (err) => {
          if (err && (err.type === 'popup_closed' || err.error === 'popup_closed_by_user')) {
            setError('Google sign-in window was closed.');
          } else {
            setError('Unable to sign in with Google. Please try again.');
          }
        },
      });
      client.requestAccessToken();
    } catch {
      setError('Unable to initialize Google sign-in. Please try again.');
    }
  };

  const handleAuthSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');

    if (activeTab === 'signin') {
      setLoading(true);
      try {
        const data = await loginUser({ email, password });
        onAuthSuccess(data.user);
      } catch (err) {
        setError(formatErrorMessage(err, 'Sign in failed. Check your email and password and try again.'));
      } finally {
        setLoading(false);
      }
    } else {
      if (!displayName.trim()) {
        setError('Please enter a display name.');
        return;
      }
      if (!signupComplexityValid) {
        setError('Password must meet all requirements listed below.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }

      setLoading(true);
      try {
        const data = await registerUser({ email, password, displayName: displayName.trim(), avatarColor });
        if (data.verificationToken) {
          try {
            await verifyEmail(data.verificationToken);
            const loginData = await loginUser({ email, password });
            onAuthSuccess(loginData.user);
            return;
          } catch (autoErr) {
            console.warn('Auto-verification failed, falling back to sign-in:', autoErr);
          }
        }
        setMessage(data.message || 'Account created. You can sign in now.');
        setActiveTab('signin');
        setPassword('');
        setConfirmPassword('');
      } catch (err) {
        setError(formatErrorMessage(err, 'Could not create account. Please try again.'));
      } finally {
        setLoading(false);
      }
    }
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    if (!email) {
      setError('Please enter your email address.');
      return;
    }
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await requestPasswordReset(email.trim().toLowerCase());
      setMessage(res.message || 'If that email is registered, a password reset link has been sent.');
    } catch (err) {
      setError(formatErrorMessage(err, 'Could not send reset link. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');

    if (!newPassword || !confirmPassword) {
      setError('Please fill in both password fields.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    const PASSWORD_REGEX = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/;
    if (!PASSWORD_REGEX.test(newPassword)) {
      setError('Password must be at least 8 characters and include uppercase, lowercase, a number, and a symbol.');
      return;
    }

    setLoading(true);
    try {
      const res = await resetPassword({ token: resetToken, newPassword });
      setResetSuccess(true);
      setMessage(res.message || 'Password updated. All previous sessions have been signed out.');
      onClearResetToken?.();
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      setError(formatErrorMessage(err, 'Could not reset password. The link may have expired.'));
    } finally {
      setLoading(false);
    }
  };

  const signupHasLength = password.length >= 8;
  const signupHasUpper = /[A-Z]/.test(password);
  const signupHasLower = /[a-z]/.test(password);
  const signupHasNumber = /\d/.test(password);
  const signupHasSpecial = /[^A-Za-z0-9]/.test(password);
  const signupPasswordsMatch = password.length > 0 && password === confirmPassword;
  const signupComplexityValid =
    signupHasLength && signupHasUpper && signupHasLower && signupHasNumber && signupHasSpecial;

  const hasLength = newPassword.length >= 8;
  const hasUpper = /[A-Z]/.test(newPassword);
  const hasLower = /[a-z]/.test(newPassword);
  const hasNumber = /\d/.test(newPassword);
  const hasSpecial = /[^A-Za-z0-9]/.test(newPassword);
  const passwordsMatch = newPassword.length > 0 && newPassword === confirmPassword;
  const resetComplexityValid =
    hasLength && hasUpper && hasLower && hasNumber && hasSpecial && passwordsMatch;

  const inputClass =
    'w-full h-11 bg-surface-elevated border border-outline rounded-lg px-3.5 text-[13px] text-on-surface placeholder:text-on-surface-muted/65 transition-colors focus:border-accent-nebula focus:outline-none focus:ring-1 focus:ring-accent-nebula/40';

  return (
    <div className="h-screen w-full flex bg-surface text-on-surface font-ui overflow-hidden">
      {/* Left Ambient Event Horizon Stage (Desktop) */}
      <section className="hidden lg:flex w-[52%] h-full shrink-0 relative bg-[#04040a] text-[#f1f4ff] p-10 flex-col justify-between overflow-hidden border-r border-white/10">
        <div className="absolute inset-0 pointer-events-none">
          <GalaxyCanvas mode="eclipse" />
        </div>
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'radial-gradient(ellipse at center, rgba(4,4,10,0.38) 0%, rgba(4,4,10,0.68) 100%)',
          }}
        />

        <div className="relative z-10 flex items-center justify-between">
          {onBackToLanding ? (
            <button
              type="button"
              onClick={onBackToLanding}
              className="text-white/95 hover:text-white transition-colors cursor-pointer"
            >
              <CollideLogo size={18} />
            </button>
          ) : (
            <CollideLogo size={18} />
          )}

          {onBackToLanding ? (
            <button
              type="button"
              onClick={onBackToLanding}
              className="inline-flex items-center gap-1.5 text-xs text-white/55 hover:text-white transition-colors cursor-pointer"
            >
              <ArrowLeft size={13} />
              <span>Home</span>
            </button>
          ) : null}
        </div>

        <div className="relative z-10 max-w-md my-auto">
          <h1 className="display-editorial hero-gradient-text text-[42px] leading-[1.08]">
            Open a tab. Start building together.
          </h1>
          <p className="text-sm text-white/60 mt-4 leading-relaxed max-w-sm">
            Write code with your team in real time, talk inside your workspace, and run projects from any browser.
          </p>
        </div>

        <div className="relative z-10 flex items-center justify-between text-xs text-white/40">
          <span>Browser-native IDE</span>
          <span>Zero local setup</span>
        </div>
      </section>

      {/* Right Swiss Auth Surface */}
      <section className="w-full lg:w-[48%] h-full overflow-y-auto bg-surface relative">
        <div className="min-h-full flex flex-col justify-between p-6 sm:p-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 lg:hidden">
            {onBackToLanding ? (
              <button
                type="button"
                onClick={onBackToLanding}
                className="text-on-surface hover:opacity-80 transition-opacity cursor-pointer"
              >
                <CollideLogo size={17} />
              </button>
            ) : (
              <CollideLogo size={17} />
            )}
          </div>
          <div className="ml-auto flex items-center gap-2">
            {onBackToLanding ? (
              <button
                type="button"
                onClick={onBackToLanding}
                className="lg:hidden px-2.5 py-1.5 text-xs text-on-surface-muted hover:text-on-surface transition-colors cursor-pointer"
              >
                Home
              </button>
            ) : null}
            <button
              onClick={toggleTheme}
              type="button"
              className="w-9 h-9 rounded-lg border border-outline-subtle bg-surface-panel text-on-surface-variant hover:text-on-surface hover:bg-surface-hover transition-colors flex items-center justify-center cursor-pointer"
              title={`Switch to ${isLight ? 'Dark' : 'Light'} Mode`}
              aria-label={`Switch to ${isLight ? 'Dark' : 'Light'} Mode`}
            >
              {isLight ? <Moon size={16} /> : <Sun size={16} />}
            </button>
          </div>
        </div>

        <div className="w-full max-w-[390px] mx-auto my-auto py-8">
          {/* Heading & Tab Switcher */}
          {(activeTab === 'signin' || activeTab === 'signup') && (
            <div className="mb-7">
              <h2 className="display-editorial text-[28px] text-on-surface">
                {activeTab === 'signin' ? 'Welcome back' : 'Create your account'}
              </h2>
              <p className="text-[13px] text-on-surface-muted mt-1.5">
                {activeTab === 'signin'
                  ? 'Sign in to open your workspaces.'
                  : 'Get started in seconds — no installation needed.'}
              </p>

              <div className="flex border-b border-outline-subtle mt-6">
                <button
                  type="button"
                  className={`flex-1 pb-3 text-[13px] font-medium transition-colors border-b-2 cursor-pointer ${
                    activeTab === 'signin'
                      ? 'text-on-surface border-accent-nebula'
                      : 'text-on-surface-muted border-transparent hover:text-on-surface'
                  }`}
                  onClick={() => {
                    setActiveTab('signin');
                    setError('');
                    setMessage('');
                  }}
                >
                  Sign in
                </button>
                <button
                  type="button"
                  className={`flex-1 pb-3 text-[13px] font-medium transition-colors border-b-2 cursor-pointer ${
                    activeTab === 'signup'
                      ? 'text-on-surface border-accent-nebula'
                      : 'text-on-surface-muted border-transparent hover:text-on-surface'
                  }`}
                  onClick={() => {
                    setActiveTab('signup');
                    setError('');
                    setMessage('');
                  }}
                >
                  Create account
                </button>
              </div>
            </div>
          )}

          {activeTab === 'forgot' && (
            <div className="mb-6 space-y-2">
              <button
                type="button"
                onClick={() => {
                  setActiveTab('signin');
                  setError('');
                  setMessage('');
                }}
                className="inline-flex items-center gap-1.5 text-xs text-on-surface-muted hover:text-on-surface transition-colors cursor-pointer mb-2"
              >
                <ArrowLeft size={14} />
                <span>Back to sign in</span>
              </button>
              <h2 className="display-editorial text-[26px] text-on-surface">Reset your password</h2>
              <p className="text-[13px] text-on-surface-muted leading-relaxed">
                Enter your email and we&apos;ll send a single-use reset link valid for 30 minutes.
              </p>
            </div>
          )}

          {activeTab === 'reset' && (
            <div className="mb-6 space-y-2">
              <div className="inline-flex items-center gap-1.5 text-xs text-accent-nebula font-code mb-1">
                <KeyRound size={13} />
                <span>Password recovery</span>
              </div>
              <h2 className="display-editorial text-[26px] text-on-surface">Set a new password</h2>
              {resetTargetEmail ? (
                <p className="text-[13px] text-on-surface-muted">
                  Updating account <span className="text-on-surface font-code">{resetTargetEmail}</span>
                </p>
              ) : (
                <p className="text-[13px] text-on-surface-muted leading-relaxed">
                  Choose a strong new password. Existing sessions will be signed out for security.
                </p>
              )}
            </div>
          )}

          {error ? (
            <div className="mb-5 px-3.5 py-2.5 bg-red-500/10 border border-accent-red/35 rounded-lg text-accent-red text-xs leading-relaxed">
              {error}
            </div>
          ) : null}

          {message ? (
            <div className="mb-5 px-3.5 py-2.5 bg-emerald-500/10 border border-accent-green/35 rounded-lg text-accent-green text-xs leading-relaxed">
              {message}
            </div>
          ) : null}

          {/* Sign In / Create Account Form */}
          {(activeTab === 'signin' || activeTab === 'signup') && (
            <form className="space-y-4" onSubmit={handleAuthSubmit}>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-on-surface-variant" htmlFor="email">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@team.dev"
                  className={inputClass}
                />
              </div>

              {activeTab === 'signup' && (
                <>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-on-surface-variant" htmlFor="displayName">
                      Display name
                    </label>
                    <input
                      id="displayName"
                      type="text"
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Alex Rivera"
                      className={inputClass}
                    />
                  </div>

                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-on-surface-variant">Cursor color</span>
                    <div className="flex items-center gap-2.5 pt-0.5">
                      {USER_COLORS.map((color) => {
                        const selected = avatarColor === color;
                        return (
                          <button
                            key={color}
                            type="button"
                            onClick={() => setAvatarColor(color)}
                            aria-label={`Select cursor color ${color}`}
                            className={`w-6 h-6 rounded-full transition-transform cursor-pointer flex items-center justify-center ${
                              selected ? 'scale-110 ring-2 ring-offset-2 ring-offset-surface ring-on-surface' : 'opacity-75 hover:opacity-100'
                            }`}
                            style={{ backgroundColor: color }}
                          >
                            {selected ? <Check size={12} className="text-[#050608]" strokeWidth={3} /> : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-medium text-on-surface-variant" htmlFor="password">
                    Password
                  </label>
                  {activeTab === 'signin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('forgot');
                        setError('');
                        setMessage('');
                      }}
                      className="text-xs text-on-surface-muted hover:text-on-surface transition-colors cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className={`${inputClass} pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-muted hover:text-on-surface transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              {activeTab === 'signup' && (
                <>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-on-surface-variant" htmlFor="signupConfirmPassword">
                      Confirm password
                    </label>
                    <div className="relative">
                      <input
                        id="signupConfirmPassword"
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className={`${inputClass} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-muted hover:text-on-surface transition-colors cursor-pointer"
                      >
                        {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-surface-panel border border-outline-subtle grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                    <div className={`flex items-center gap-1.5 ${signupHasLength ? 'text-accent-green' : 'text-on-surface-muted'}`}>
                      <Check size={12} className={signupHasLength ? 'opacity-100' : 'opacity-25'} />
                      <span>8+ characters</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${signupHasUpper ? 'text-accent-green' : 'text-on-surface-muted'}`}>
                      <Check size={12} className={signupHasUpper ? 'opacity-100' : 'opacity-25'} />
                      <span>Uppercase letter</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${signupHasLower ? 'text-accent-green' : 'text-on-surface-muted'}`}>
                      <Check size={12} className={signupHasLower ? 'opacity-100' : 'opacity-25'} />
                      <span>Lowercase letter</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${signupHasNumber ? 'text-accent-green' : 'text-on-surface-muted'}`}>
                      <Check size={12} className={signupHasNumber ? 'opacity-100' : 'opacity-25'} />
                      <span>Number</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${signupHasSpecial ? 'text-accent-green' : 'text-on-surface-muted'}`}>
                      <Check size={12} className={signupHasSpecial ? 'opacity-100' : 'opacity-25'} />
                      <span>Symbol</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${signupPasswordsMatch ? 'text-accent-green' : 'text-on-surface-muted'}`}>
                      <Check size={12} className={signupPasswordsMatch ? 'opacity-100' : 'opacity-25'} />
                      <span>Passwords match</span>
                    </div>
                  </div>
                </>
              )}

              <button
                type="submit"
                disabled={
                  loading ||
                  (activeTab === 'signup' && (!signupComplexityValid || !signupPasswordsMatch))
                }
                className="btn-cta w-full h-11 rounded-lg text-[13px] font-semibold flex items-center justify-center cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed mt-2"
              >
                {loading
                  ? 'Please wait...'
                  : activeTab === 'signin'
                  ? 'Sign in'
                  : 'Create account'}
              </button>

              <div className="relative py-2">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-outline-subtle" />
                </div>
                <div className="relative flex justify-center text-[11px]">
                  <span className="bg-surface px-3 text-on-surface-muted">or</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="w-full h-11 border border-outline bg-surface-panel hover:bg-surface-hover transition-colors rounded-lg flex items-center justify-center gap-2.5 text-[13px] font-medium text-on-surface cursor-pointer"
              >
                <img
                  src="https://www.gstatic.com/images/branding/product/1x/gsa_512dp.png"
                  alt=""
                  className="w-4 h-4 object-contain"
                />
                <span>Continue with Google</span>
              </button>
            </form>
          )}

          {/* Forgot Password Form */}
          {activeTab === 'forgot' && (
            <form className="space-y-4" onSubmit={handleForgotSubmit}>
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-on-surface-variant" htmlFor="forgotEmail">
                  Email address
                </label>
                <input
                  id="forgotEmail"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@team.dev"
                  className={inputClass}
                />
              </div>

              <button
                type="submit"
                disabled={loading}
                className="btn-cta w-full h-11 rounded-lg text-[13px] font-semibold flex items-center justify-center cursor-pointer disabled:opacity-45"
              >
                {loading ? 'Sending link...' : 'Send reset link'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('signin');
                  setError('');
                  setMessage('');
                }}
                className="w-full h-10 border border-outline bg-transparent hover:bg-surface-hover transition-colors rounded-lg text-xs text-on-surface-variant hover:text-on-surface cursor-pointer"
              >
                Cancel
              </button>
            </form>
          )}

          {/* Set New Password Form */}
          {activeTab === 'reset' && (
            <div>
              {tokenValidating ? (
                <div className="py-12 flex flex-col items-center justify-center gap-3">
                  <div className="w-6 h-6 border-2 border-accent-nebula border-t-transparent rounded-full animate-spin" />
                  <p className="text-xs text-on-surface-muted">Verifying reset link...</p>
                </div>
              ) : resetSuccess ? (
                <div className="space-y-5 py-4 text-center">
                  <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/10 border border-accent-green/40 flex items-center justify-center text-accent-green">
                    <Check size={24} />
                  </div>
                  <div>
                    <h3 className="text-base font-medium text-on-surface">Password updated</h3>
                    <p className="text-xs text-on-surface-muted mt-1 leading-relaxed">
                      You can now sign in with your new password.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('signin');
                      setError('');
                      setMessage('');
                      setResetSuccess(false);
                    }}
                    className="btn-cta w-full h-11 rounded-lg text-[13px] font-semibold cursor-pointer"
                  >
                    Sign in
                  </button>
                </div>
              ) : !tokenValid && error ? (
                <div className="space-y-3 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('forgot');
                      setError('');
                      setMessage('');
                    }}
                    className="btn-cta w-full h-11 rounded-lg text-[13px] font-semibold cursor-pointer"
                  >
                    Request new reset link
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('signin');
                      setError('');
                      setMessage('');
                    }}
                    className="w-full h-10 border border-outline hover:bg-surface-hover rounded-lg text-xs text-on-surface-variant cursor-pointer"
                  >
                    Back to sign in
                  </button>
                </div>
              ) : (
                <form className="space-y-4" onSubmit={handleResetSubmit}>
                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-on-surface-variant" htmlFor="newPassword">
                      New password
                    </label>
                    <div className="relative">
                      <input
                        id="newPassword"
                        type={showNewPassword ? 'text' : 'password'}
                        required
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Enter new password"
                        className={`${inputClass} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowNewPassword(!showNewPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-muted hover:text-on-surface cursor-pointer"
                      >
                        {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-medium text-on-surface-variant" htmlFor="confirmPassword">
                      Confirm new password
                    </label>
                    <div className="relative">
                      <input
                        id="confirmPassword"
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        className={`${inputClass} pr-11`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-muted hover:text-on-surface cursor-pointer"
                      >
                        {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>
                  </div>

                  <div className="p-3 rounded-lg bg-surface-panel border border-outline-subtle grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                    <div className={`flex items-center gap-1.5 ${hasLength ? 'text-accent-green' : 'text-on-surface-muted'}`}>
                      <Check size={12} className={hasLength ? 'opacity-100' : 'opacity-25'} />
                      <span>8+ characters</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${hasUpper ? 'text-accent-green' : 'text-on-surface-muted'}`}>
                      <Check size={12} className={hasUpper ? 'opacity-100' : 'opacity-25'} />
                      <span>Uppercase letter</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${hasLower ? 'text-accent-green' : 'text-on-surface-muted'}`}>
                      <Check size={12} className={hasLower ? 'opacity-100' : 'opacity-25'} />
                      <span>Lowercase letter</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${hasNumber ? 'text-accent-green' : 'text-on-surface-muted'}`}>
                      <Check size={12} className={hasNumber ? 'opacity-100' : 'opacity-25'} />
                      <span>Number</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${hasSpecial ? 'text-accent-green' : 'text-on-surface-muted'}`}>
                      <Check size={12} className={hasSpecial ? 'opacity-100' : 'opacity-25'} />
                      <span>Symbol</span>
                    </div>
                    <div className={`flex items-center gap-1.5 ${passwordsMatch ? 'text-accent-green' : 'text-on-surface-muted'}`}>
                      <Check size={12} className={passwordsMatch ? 'opacity-100' : 'opacity-25'} />
                      <span>Passwords match</span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loading || !resetComplexityValid}
                    className="btn-cta w-full h-11 rounded-lg text-[13px] font-semibold flex items-center justify-center cursor-pointer disabled:opacity-45"
                  >
                    {loading ? 'Updating password...' : 'Update password'}
                  </button>
                </form>
              )}
            </div>
          )}
        </div>

        <div className="h-4" />
        </div>
      </section>
    </div>
  );
}
