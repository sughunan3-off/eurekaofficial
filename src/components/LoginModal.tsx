import React, { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, Check, Copy, ExternalLink, LogOut, ShieldCheck, Users, X } from 'lucide-react';
import { useFestival } from '../context/FestivalContext';
import { useToast } from '../context/ToastContext';
import { FIREBASE_PROJECT_ID } from '../lib/firebase';
import type { PageView } from '../types/festival';

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (targetPage: PageView) => void;
}

function GoogleMark() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function LoginModal({ open, onClose, onAuthenticated }: LoginModalProps) {
  const { session, loginWithGoogle, logout } = useFestival();
  const { notify } = useToast();

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [unauthorizedHost, setUnauthorizedHost] = useState('');
  const [copiedHost, setCopiedHost] = useState(false);
  const [unassignedEmail, setUnassignedEmail] = useState('');

  const handleFirebaseSignIn = async () => {
    setErrorMsg('');
    setUnauthorizedHost('');
    setUnassignedEmail('');
    setSubmitting(true);
    try {
      const sess = await loginWithGoogle();
      if (sess.role === 'admin') {
        notify(`Signed in as Admin (${sess.email}). Live Cloud Firestore connected.`, 'success');
        onClose();
        onAuthenticated('admin');
        return;
      }
      if (sess.role === 'team_leader') {
        notify(`Signed in as Team Leader (${sess.teamName || sess.email}).`, 'success');
        onClose();
        onAuthenticated('team-leader');
        return;
      }
      setUnassignedEmail(sess.email);
    } catch (err) {
      const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
      const msg = err instanceof Error ? err.message : 'Unable to sign in with Firebase.';
      if (code === 'auth/unauthorized-domain' || msg.includes('auth/unauthorized-domain')) {
        const host = typeof window !== 'undefined' ? window.location.hostname : '';
        setUnauthorizedHost(host || 'this domain');
      } else if (code === 'auth/popup-closed-by-user' || msg.includes('popup-closed-by-user')) {
        setErrorMsg('Sign-in window was closed before completing authentication.');
      } else if (code === 'auth/popup-blocked' || msg.includes('popup-blocked')) {
        setErrorMsg('Your browser blocked the Google sign-in popup. Please allow popups for this site and try again.');
      } else {
        setErrorMsg(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyHost = async () => {
    if (!unauthorizedHost) return;
    try {
      await navigator.clipboard.writeText(unauthorizedHost);
      setCopiedHost(true);
      notify(`Copied "${unauthorizedHost}" to clipboard.`, 'info');
      setTimeout(() => setCopiedHost(false), 2000);
    } catch {
      notify('Select and copy the domain shown above.', 'warning');
    }
  };

  const handleSwitchAccount = async () => {
    setErrorMsg('');
    setUnauthorizedHost('');
    setUnassignedEmail('');
    setSubmitting(true);
    try {
      await logout();
      await handleFirebaseSignIn();
    } catch {
      setSubmitting(false);
    }
  };

  const activeUnassigned = unassignedEmail || (session?.mode === 'firebase' && session.role === 'viewer' ? session.email : '');
  const firebaseAuthSettingsUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          onClick={onClose}
          className="no-print fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 12 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900">Portal Sign In</h2>
                <p className="mt-1 text-sm text-slate-500">
                  One-step Firebase sign-in for Festival Administrators and Team Leaders.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close login modal"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 hover:border-slate-300 transition-colors cursor-pointer"
              >
                <X className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="mt-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-amber-800">
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>Festival Admins</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                    Opens the Admin Console and Live Cloud Firestore together in a single sign-in.
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-cyan-800">
                    <Users className="h-4 w-4 shrink-0" />
                    <span>Team Leaders</span>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                    Requires your Firebase (Google) account assigned to your house by the Admin.
                  </p>
                </div>
              </div>

              {unauthorizedHost && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 space-y-3">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="h-4.5 w-4.5 text-rose-700 shrink-0 mt-0.5" />
                    <div className="text-xs text-rose-950 space-y-1 min-w-0">
                      <p className="font-semibold">Domain Not Yet Authorized in Firebase</p>
                      <p className="text-rose-900/90 leading-relaxed">
                        Add this site&apos;s domain to <span className="font-semibold">Firebase Console → Authentication → Settings → Authorized domains</span>, then click Sign In again:
                      </p>
                      <div className="mt-2 flex items-center gap-2 rounded-lg border border-rose-200 bg-white px-2.5 py-1.5">
                        <code className="flex-1 truncate font-mono text-[11px] font-semibold text-slate-800">
                          {unauthorizedHost}
                        </code>
                        <button
                          type="button"
                          onClick={handleCopyHost}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                        >
                          {copiedHost ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                          <span>{copiedHost ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="pl-7">
                    <a
                      href={firebaseAuthSettingsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800 transition-colors"
                    >
                      <span>Open Firebase Authorized Domains</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </div>
                </div>
              )}

              {activeUnassigned && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2.5">
                  <div className="flex items-start gap-2.5">
                    <AlertCircle className="h-4.5 w-4.5 text-amber-700 shrink-0 mt-0.5" />
                    <div className="text-xs text-amber-950 space-y-1">
                      <p className="font-semibold">
                        Account not yet assigned a portal role
                      </p>
                      <p className="text-amber-900/90 leading-relaxed">
                        You signed in with <span className="font-mono font-semibold">{activeUnassigned}</span>. Ask the Festival Admin to add this exact email under <span className="font-semibold">Admin → Users &amp; Leaders</span>, or switch to your authorized Google account.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pl-7">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={handleSwitchAccount}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 transition-colors cursor-pointer disabled:opacity-60"
                    >
                      Switch Google Account
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await logout();
                        setUnassignedEmail('');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-100/60 transition-colors cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      Sign Out
                    </button>
                  </div>
                </div>
              )}

              {errorMsg && (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
                  {errorMsg}
                </p>
              )}

              <button
                type="button"
                disabled={submitting}
                onClick={handleFirebaseSignIn}
                className="flex w-full items-center justify-center gap-3 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-900 shadow-xs hover:border-cyan-500 hover:bg-slate-50 transition-all disabled:opacity-60 cursor-pointer"
              >
                <GoogleMark />
                <span>
                  {submitting
                    ? 'Connecting Firebase Account...'
                    : unauthorizedHost
                      ? 'Retry Firebase Sign In'
                      : 'Sign in with Firebase (Google Account)'}
                </span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
