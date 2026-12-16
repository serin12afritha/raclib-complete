import { useEffect, useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import {
  ArrowLeft,
  BookMarked,
  ChevronDown,
  ChevronUp,
  HelpCircle,
  KeyRound,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { apiFetchJson } from '../lib/apiClient';
import { auth, googleProvider } from '../lib/firebase';
import {
  DEMO_STUDENT_ACCOUNTS,
  HERO_LIBRARY_IMAGE,
  normalizeRollNumber,
} from '../lib/constants';
import { loginStudentWithDemoPin, type AuthSessionState } from '../lib/firestoreService';

interface EntryAuthViewProps {
  session: AuthSessionState | null;
  onSessionRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  authNotice: string;
}

type PortalChoice = 'choice' | 'student' | 'admin';

export function EntryAuthView({
  session,
  onSessionRefresh,
  onError,
  authNotice,
}: EntryAuthViewProps) {
  const [selectedPortal, setSelectedPortal] = useState<PortalChoice>('choice');

  // Simplified Student Demo Login state
  const [rollNumber, setRollNumber] = useState('');
  const [demoPin, setDemoPin] = useState('');
  const [showDemoAccounts, setShowDemoAccounts] = useState(false);
  const [showPinHelp, setShowPinHelp] = useState(false);

  // Admin Demo Passcode Helper state (server-verified via env vars, optional alongside Google Sign-In)
  const [showStaffPasscodeBox, setShowStaffPasscodeBox] = useState(false);
  const [demoAdminConfigured, setDemoAdminConfigured] = useState<boolean | null>(null);
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPasscode, setStaffPasscode] = useState('');
  const [staffVerifyMessage, setStaffVerifyMessage] = useState('');
  const [showRecoveryGuide, setShowRecoveryGuide] = useState(false);

  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState('');

  useEffect(() => {
    if (selectedPortal !== 'admin' || !showStaffPasscodeBox || demoAdminConfigured !== null) {
      return;
    }
    let active = true;
    void apiFetchJson<{ configured?: boolean }>('/api/auth/admin-demo-status').then((res) => {
      if (!active) return;
      if (res.ok) {
        setDemoAdminConfigured(Boolean(res.data.configured));
      } else {
        setDemoAdminConfigured(false);
      }
    });
    return () => {
      active = false;
    };
  }, [selectedPortal, showStaffPasscodeBox, demoAdminConfigured]);

  const handleGoogleAdminSignIn = async () => {
    setBusy(true);
    setLocalError('');
    try {
      await signInWithPopup(auth, googleProvider);
      await onSessionRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const clean = msg.includes('popup-closed')
        ? 'Sign-in window was closed before completing.'
        : msg;
      setLocalError(clean);
      onError(clean);
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyDemoStaffPasscode = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');
    setStaffVerifyMessage('');
    if (!staffEmail.trim() || !staffPasscode.trim()) {
      setLocalError('Enter both staff email and demo passcode.');
      return;
    }
    setBusy(true);
    try {
      const res = await apiFetchJson<{ verified?: boolean; role?: string; email?: string }>(
        '/api/auth/admin-demo-verify',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            email: staffEmail.trim(),
            passcode: staffPasscode.trim(),
          }),
        }
      );
      if (!res.ok || !res.data.verified) {
        setLocalError(res.data.error || 'Could not verify demo staff passcode.');
        return;
      }
      setStaffVerifyMessage(
        `Demo passcode verified for ${res.data.email} (${res.data.role === 'super_admin' ? 'Super Admin' : 'Admin'}). Click "Sign In with Google" above using this account to authorize database access.`
      );
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Unable to reach passcode verification API.');
    } finally {
      setBusy(false);
    }
  };

  const handleStudentDemoLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');

    const normalized = normalizeRollNumber(rollNumber);
    if (!normalized) {
      setLocalError('Please enter your College Roll Number.');
      return;
    }
    if (!demoPin.trim()) {
      setLocalError('Please enter your Demo PIN.');
      return;
    }

    setBusy(true);
    try {
      await loginStudentWithDemoPin({
        rollNumber: normalized,
        demoPin,
      });
      await onSessionRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setLocalError(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#EDE3D2] flex flex-col text-[#232818]">
      {/* Top Bar */}
      <header className="w-full border-b border-[#B7A78C]/60 bg-[#F5EFE4]/85 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <span className="font-display text-2xl font-semibold tracking-wide text-[#343A25] whitespace-nowrap shrink-0">
            RACLIB
          </span>
          <span className="hidden sm:block text-xs tracking-wider uppercase text-[#5C5142] whitespace-nowrap truncate">
            College Library Discovery &amp; Circulation
          </span>
          <div className="shrink-0">
            {session ? (
              <button
                type="button"
                onClick={() => void signOut(auth)}
                className="px-4 py-2 text-xs font-medium text-[#343A25] border border-[#B7A78C] rounded-xl hover:bg-[#D6C8B2]/60 transition-colors whitespace-nowrap shrink-0"
              >
                Sign Out
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSelectedPortal('choice');
                  setLocalError('');
                }}
                className="px-4 py-2 text-xs font-medium text-[#343A25] border border-[#B7A78C] rounded-xl hover:bg-[#D6C8B2]/60 transition-colors whitespace-nowrap shrink-0"
              >
                Portal Selection
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left editorial architectural showcase */}
        <section className="lg:col-span-6 flex flex-col justify-between raclib-glass border border-[#B7A78C]/60 rounded-2xl overflow-hidden shadow-sm">
          <div className="relative h-64 sm:h-80 overflow-hidden bg-[#D6C8B2]">
            <img
              src={HERO_LIBRARY_IMAGE}
              alt="Sunlit college library reading hall with wooden bookshelves"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#232818]/85 via-[#232818]/30 to-transparent" />
            <div className="absolute bottom-6 left-6 right-6 text-[#EDE3D2]">
              <p className="text-[11px] font-medium tracking-widest uppercase text-[#D6C8B2]">
                RACLIB Academic Archive
              </p>
              <h1 className="font-display mt-1.5 text-2xl sm:text-3xl font-semibold leading-tight text-balance">
                Discover books by department, locate exact shelves, and manage borrowing with calm precision.
              </h1>
            </div>
          </div>

          <div className="p-6 sm:p-8 space-y-6 flex-1 flex flex-col justify-between bg-[#F5EFE4]/65">
            <div className="space-y-4">
              <h2 className="font-display text-lg font-semibold text-[#343A25]">
                Designed for Students &amp; Librarians
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-[#5C5142]">
                <div className="p-4 bg-[#EDE3D2]/80 border border-[#B7A78C]/50 rounded-xl space-y-1">
                  <p className="font-semibold text-[#343A25]">15 Academic Departments</p>
                  <p className="text-xs leading-relaxed">
                    Explore subject-curated collections with rack &amp; shelf precision from Tamil to Biotechnology.
                  </p>
                </div>
                <div className="p-4 bg-[#EDE3D2]/80 border border-[#B7A78C]/50 rounded-xl space-y-1">
                  <p className="font-semibold text-[#343A25]">Instant Demo PIN Login</p>
                  <p className="text-xs leading-relaxed">
                    Students sign in directly with College Roll Number and Demo PIN — no email verification or Google popup needed.
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-[#B7A78C]/40 text-xs text-[#5C5142] flex flex-wrap items-center gap-x-3 gap-y-1">
              <span>RACLIB Catalogue</span>
              <span aria-hidden="true">·</span>
              <span>Live Copy Availability</span>
              <span aria-hidden="true">·</span>
              <span>AI Discovery Assistant</span>
            </div>
          </div>
        </section>

        {/* Right authentication workflow */}
        <section className="lg:col-span-6 bg-[#F5EFE4]/90 border border-[#B7A78C]/70 rounded-2xl p-6 sm:p-8 flex flex-col justify-center shadow-sm">
          {(authNotice || session?.role === 'disabled_admin') && (
            <div className="mb-6 p-4 rounded-xl border border-[#B87A68] bg-[#F3E2DC] text-sm text-[#6E2A1E] space-y-1">
              <p className="font-semibold">Access Notice</p>
              <p className="text-xs leading-relaxed">
                {session?.role === 'disabled_admin'
                  ? 'This administrator account has been disabled by the Super Admin. Contact your library Super Admin to reactivate access.'
                  : authNotice}
              </p>
            </div>
          )}

          {selectedPortal === 'choice' && (
            <div className="space-y-6">
              <div className="space-y-2">
                <p className="text-xs font-medium tracking-widest uppercase text-[#5C5142]">
                  Welcome to RACLIB
                </p>
                <h2 className="font-display text-3xl font-semibold text-[#343A25]">
                  Select Your Portal
                </h2>
                <p className="text-sm text-[#5C5142]">
                  Choose whether you are signing in as a student or a library administrator.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setLocalError('');
                    setSelectedPortal('student');
                  }}
                  className="text-left p-5 bg-[#EDE3D2]/70 border border-[#B7A78C]/70 rounded-2xl hover:border-[#343A25] hover:bg-[#D6C8B2]/60 transition-all flex items-start gap-4"
                >
                  <div className="w-11 h-11 rounded-xl bg-[#343A25] text-[#EDE3D2] flex items-center justify-center shrink-0">
                    <BookMarked className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-display text-lg font-semibold text-[#343A25]">1. Student Demo Login</h3>
                    <p className="text-xs text-[#5C5142] leading-relaxed">
                      Sign in immediately using your College Roll Number and Demo PIN to browse books, locate shelves, and view loans.
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setLocalError('');
                    setSelectedPortal('admin');
                  }}
                  className="text-left p-5 bg-[#EDE3D2]/70 border border-[#B7A78C]/70 rounded-2xl hover:border-[#343A25] hover:bg-[#D6C8B2]/60 transition-all flex items-start gap-4"
                >
                  <div className="w-11 h-11 rounded-xl bg-[#D6C8B2] border border-[#B7A78C] text-[#343A25] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-display text-lg font-semibold text-[#343A25]">2. Admin / Librarian</h3>
                    <p className="text-xs text-[#5C5142] leading-relaxed">
                      Manage books, copies, rack layouts, student Demo PINs, issue/return circulation, announcements, and staff access.
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {selectedPortal === 'student' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPortal('choice');
                    setLocalError('');
                  }}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5C5142] hover:text-[#343A25]"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
                <span className="text-xs font-medium tracking-wider uppercase text-[#5C5142]">
                  RACLIB Student Portal
                </span>
              </div>

              <div className="space-y-1.5">
                <h2 className="font-display text-2xl font-semibold text-[#343A25]">
                  Student Demo Login
                </h2>
                <p className="text-sm text-[#5C5142]">
                  Enter your College Roll Number and Demo PIN. No email verification or Google login is needed.
                </p>
              </div>

              {localError && (
                <div className="p-3.5 rounded-xl border border-[#B87A68] bg-[#F3E2DC] text-xs text-[#6E2A1E] leading-relaxed font-medium">
                  {localError}
                </div>
              )}

              <form onSubmit={handleStudentDemoLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#343A25] mb-1.5">
                    College Roll Number
                  </label>
                  <input
                    type="text"
                    value={rollNumber}
                    onChange={(e) => setRollNumber(e.target.value)}
                    placeholder="e.g. AI&ML24-01, CS25-02, N&D25-05, TAM26-01"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl text-[#232818] focus:outline-none focus:border-[#343A25] font-mono-code uppercase"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#343A25] mb-1.5">
                    Demo PIN
                  </label>
                  <input
                    type="text"
                    value={demoPin}
                    onChange={(e) => setDemoPin(e.target.value)}
                    placeholder="e.g. AIML-4821, CS-7392"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl text-[#232818] focus:outline-none focus:border-[#343A25] font-mono-code uppercase"
                  />
                </div>

                <button
                  type="submit"
                  disabled={busy}
                  className="w-full py-2.5 px-4 bg-[#343A25] text-[#EDE3D2] text-sm font-medium rounded-xl hover:bg-[#232818] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2"
                >
                  <KeyRound className="w-4 h-4" />
                  {busy ? 'Signing Into Library...' : 'Login with Roll Number & Demo PIN'}
                </button>
              </form>

              {/* Demo Accounts Quick-Fill Drawer */}
              <div className="border border-[#B7A78C]/70 rounded-xl bg-[#EDE3D2]/55 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowDemoAccounts((v) => !v)}
                  className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-[#343A25] hover:bg-[#D6C8B2]/40 transition-colors"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    Demo Student Accounts (1-Click Fill)
                  </span>
                  {showDemoAccounts ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showDemoAccounts && (
                  <div className="px-4 pb-3 pt-1 space-y-2 border-t border-[#B7A78C]/40">
                    <p className="text-[11px] text-[#5C5142]">
                      Sample accounts from the 900 pre-seeded student records (each student accesses only their own profile):
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {DEMO_STUDENT_ACCOUNTS.map((demo) => (
                        <button
                          key={demo.rollNumber}
                          type="button"
                          onClick={() => {
                            setRollNumber(demo.rollNumber);
                            setDemoPin(demo.demoPin);
                            setLocalError('');
                          }}
                          className="text-left p-2.5 bg-[#F5EFE4] border border-[#B7A78C]/70 rounded-lg hover:border-[#343A25] transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono-code text-xs font-semibold text-[#343A25]">
                              {demo.rollNumber}
                            </span>
                            <span className="font-mono-code text-[11px] text-[#5C5142]">
                              {demo.demoPin}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#5C5142] mt-0.5 truncate">
                            {demo.name} · {demo.department}
                          </p>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Forgot / Reset PIN Help */}
              <div className="border border-[#B7A78C]/60 rounded-xl bg-[#F5EFE4]/70 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowPinHelp((v) => !v)}
                  className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-medium text-[#5C5142] hover:text-[#343A25]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5" />
                    Forgot or need to reset your Demo PIN?
                  </span>
                  {showPinHelp ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showPinHelp && (
                  <div className="px-4 pb-3 pt-1 text-xs text-[#5C5142] space-y-1.5 border-t border-[#B7A78C]/40">
                    <p>
                      <strong className="text-[#343A25]">In Student Portal:</strong> Once logged in, open <em>My Profile</em> to change your Demo PIN anytime.
                    </p>
                    <p>
                      <strong className="text-[#343A25]">From Librarian Desk:</strong> Admins can view, customize, or reset any student&apos;s Demo PIN in <em>Admin Dashboard → Student Records</em>.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {selectedPortal === 'admin' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedPortal('choice');
                    setLocalError('');
                    setStaffVerifyMessage('');
                  }}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5C5142] hover:text-[#343A25]"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back
                </button>
                <span className="text-xs font-medium tracking-wider uppercase text-[#5C5142]">
                  RACLIB Administrator Portal
                </span>
              </div>

              <div className="space-y-2">
                <h2 className="font-display text-2xl font-semibold text-[#343A25]">
                  Librarian &amp; Admin Sign In
                </h2>
                <p className="text-sm text-[#5C5142] leading-relaxed">
                  Super Admins and authorized Librarians sign in with verified Google Authentication so database write permissions are strictly enforced.
                </p>
              </div>

              {localError && (
                <div className="p-3.5 rounded-xl border border-[#B87A68] bg-[#F3E2DC] text-xs text-[#6E2A1E]">
                  {localError}
                </div>
              )}

              {staffVerifyMessage && (
                <div className="p-3.5 rounded-xl border border-[#343A25]/40 bg-[#E6EAD8] text-xs text-[#232818]">
                  {staffVerifyMessage}
                </div>
              )}

              <div className="p-4 rounded-xl border border-[#B7A78C]/60 bg-[#EDE3D2]/70 space-y-2 text-xs text-[#5C5142]">
                <p className="font-semibold text-[#343A25]">Role Hierarchy</p>
                <p>
                  <strong className="text-[#343A25]">Super Admin:</strong> Manages staff accounts, library settings, sample data controls, announcements, and full catalogue access.
                </p>
                <p>
                  <strong className="text-[#343A25]">Admin:</strong> Invited individually by Super Admin. Adds books, manages student Demo PINs, posts announcements, and records circulation.
                </p>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleAdminSignIn}
                className="w-full py-3 px-4 bg-[#343A25] text-[#EDE3D2] text-sm font-medium rounded-xl hover:bg-[#232818] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2"
              >
                <ShieldCheck className="w-4 h-4" />
                {busy ? 'Verifying Administrator...' : 'Sign In with Google (Admin / Super Admin)'}
              </button>

              {/* Optional Server-Verified Demo Staff Passcode Check */}
              <div className="border border-[#B7A78C]/70 rounded-xl bg-[#EDE3D2]/50 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowStaffPasscodeBox((v) => !v)}
                  className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-medium text-[#343A25] hover:bg-[#D6C8B2]/40 transition-colors"
                >
                  <span>Demo Staff Passcode Verification (Env-Configured)</span>
                  {showStaffPasscodeBox ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showStaffPasscodeBox && (
                  <div className="px-4 pb-4 pt-2 border-t border-[#B7A78C]/40 space-y-3">
                    {demoAdminConfigured === false ? (
                      <p className="text-[11px] text-[#5C5142] leading-relaxed">
                        Optional server passcode verification is not configured yet. Configure{' '}
                        <code className="font-mono-code">DEMO_SUPER_ADMIN_EMAIL</code> &amp;{' '}
                        <code className="font-mono-code">DEMO_SUPER_ADMIN_PASSCODE</code> in environment variables, or use Google Sign-In directly above.
                      </p>
                    ) : (
                      <form onSubmit={handleVerifyDemoStaffPasscode} className="space-y-2.5">
                        <input
                          type="email"
                          value={staffEmail}
                          onChange={(e) => setStaffEmail(e.target.value)}
                          placeholder="Staff Google Email"
                          className="w-full px-3 py-2 text-xs bg-[#F5EFE4] border border-[#B7A78C] rounded-lg"
                        />
                        <input
                          type="password"
                          value={staffPasscode}
                          onChange={(e) => setStaffPasscode(e.target.value)}
                          placeholder="Server Demo Passcode"
                          className="w-full px-3 py-2 text-xs bg-[#F5EFE4] border border-[#B7A78C] rounded-lg"
                        />
                        <button
                          type="submit"
                          disabled={busy}
                          className="w-full py-2 text-xs font-medium bg-[#D6C8B2] text-[#343A25] rounded-lg hover:bg-[#B7A78C]/70"
                        >
                          Verify Staff Passcode
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>

              {/* Admin Recovery Guide */}
              <div className="border border-[#B7A78C]/60 rounded-xl bg-[#F5EFE4]/70 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowRecoveryGuide((v) => !v)}
                  className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-medium text-[#5C5142] hover:text-[#343A25]"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5" />
                    Admin Account Recovery Guide
                  </span>
                  {showRecoveryGuide ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showRecoveryGuide && (
                  <div className="px-4 pb-3 pt-1 text-xs text-[#5C5142] space-y-1 border-t border-[#B7A78C]/40 leading-relaxed">
                    <p>
                      <strong className="text-[#343A25]">1. Primary Super Admin:</strong> Always sign in with the bootstrapped Super Admin Google account.
                    </p>
                    <p>
                      <strong className="text-[#343A25]">2. Locked or Disabled Librarian:</strong> Super Admin can open <em>Admin Management</em> to Reactivate or click <em>Recover UID</em> so the staff member can sign in again seamlessly.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
