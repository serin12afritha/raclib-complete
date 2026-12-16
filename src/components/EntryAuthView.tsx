import { useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { ArrowLeft, BookMarked, KeyRound, ShieldCheck, UserCheck, UserPlus } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { HERO_LIBRARY_IMAGE, normalizeRollNumber } from '../lib/constants';
import {
  activateStudentAccountWithCode,
  loginStudentWithRollPassword,
  type AuthSessionState,
} from '../lib/firestoreService';

interface EntryAuthViewProps {
  session: AuthSessionState | null;
  onSessionRefresh: () => Promise<void>;
  onError: (msg: string) => void;
  authNotice: string;
}

type PortalChoice = 'choice' | 'student' | 'admin';
type StudentAuthScreen = 'options' | 'activate' | 'login';

export function EntryAuthView({
  session,
  onSessionRefresh,
  onError,
  authNotice,
}: EntryAuthViewProps) {
  const [selectedPortal, setSelectedPortal] = useState<PortalChoice>('choice');
  const [studentScreen, setStudentScreen] = useState<StudentAuthScreen>('options');

  // Student activation & login form fields
  const [rollNumber, setRollNumber] = useState('');
  const [activationCode, setActivationCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState('');

  const resetStudentFormState = (screen: StudentAuthScreen = 'options') => {
    setStudentScreen(screen);
    setPassword('');
    setConfirmPassword('');
    setLocalError('');
  };

  const handleGoogleAdminSignIn = async () => {
    setBusy(true);
    setLocalError('');
    try {
      await signInWithPopup(auth, googleProvider);
      await onSessionRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setLocalError(msg.includes('popup-closed') ? 'Sign-in window was closed before completing.' : msg);
    } finally {
      setBusy(false);
    }
  };

  const handleOptionalGoogleStudentSignIn = async () => {
    setBusy(true);
    setLocalError('');
    try {
      await signInWithPopup(auth, googleProvider);
      await onSessionRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const clean = msg.includes('popup-closed') ? 'Sign-in window was closed before completing.' : msg;
      setLocalError(clean);
      onError(clean);
    } finally {
      setBusy(false);
    }
  };

  const handleActivateStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');

    const normalized = normalizeRollNumber(rollNumber);
    if (!normalized) {
      setLocalError('Please enter your College Roll Number.');
      return;
    }
    if (!activationCode.trim()) {
      setLocalError('Please enter your unique Activation Code.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Create Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('Create Password and Confirm Password do not match.');
      return;
    }

    setBusy(true);
    try {
      await activateStudentAccountWithCode({
        rollNumber: normalized,
        activationCode,
        password,
        confirmPassword,
      });
      await onSessionRefresh();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setLocalError(msg);
    } finally {
      setBusy(false);
    }
  };

  const handleExistingStudentLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError('');

    const normalized = normalizeRollNumber(rollNumber);
    if (!normalized) {
      setLocalError('Please enter your College Roll Number.');
      return;
    }
    if (!password) {
      setLocalError('Please enter your Password.');
      return;
    }

    setBusy(true);
    try {
      await loginStudentWithRollPassword({
        rollNumber: normalized,
        password,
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
                  resetStudentFormState('options');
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
                  <p className="font-semibold text-[#343A25]">Roll-Number Access</p>
                  <p className="text-xs leading-relaxed">
                    First-time activation using unique college activation codes, personal password login, and loan history.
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
                    resetStudentFormState('options');
                    setSelectedPortal('student');
                  }}
                  className="text-left p-5 bg-[#EDE3D2]/70 border border-[#B7A78C]/70 rounded-2xl hover:border-[#343A25] hover:bg-[#D6C8B2]/60 transition-all flex items-start gap-4"
                >
                  <div className="w-11 h-11 rounded-xl bg-[#343A25] text-[#EDE3D2] flex items-center justify-center shrink-0">
                    <BookMarked className="w-5 h-5" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="font-display text-lg font-semibold text-[#343A25]">1. Student</h3>
                    <p className="text-xs text-[#5C5142] leading-relaxed">
                      Activate your college roll number for first-time access or sign in to explore departments and track borrowed books.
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
                      Manage books, copies, rack &amp; shelf layouts, student activation codes, issue/return circulation, and staff access.
                    </p>
                  </div>
                </button>
              </div>
            </div>
          )}

          {selectedPortal === 'student' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between gap-4">
                <button
                  type="button"
                  onClick={() => {
                    if (studentScreen !== 'options') {
                      resetStudentFormState('options');
                    } else {
                      setSelectedPortal('choice');
                      resetStudentFormState('options');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5C5142] hover:text-[#343A25]"
                >
                  <ArrowLeft className="w-4 h-4" />
                  {studentScreen !== 'options' ? 'Student Options' : 'Back'}
                </button>
                <span className="text-xs font-medium tracking-wider uppercase text-[#5C5142]">
                  RACLIB Student Portal
                </span>
              </div>

              {/* Dedicated Student Options Screen (2 choices) */}
              {studentScreen === 'options' && (
                <div className="space-y-6">
                  <div className="space-y-1.5">
                    <h2 className="font-display text-2xl font-semibold text-[#343A25]">
                      Student Access
                    </h2>
                    <p className="text-sm text-[#5C5142]">
                      Choose whether you are activating your library account for the first time or logging into an existing account.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4">
                    <button
                      type="button"
                      onClick={() => resetStudentFormState('activate')}
                      className="text-left p-5 bg-[#EDE3D2]/75 border border-[#B7A78C]/80 rounded-2xl hover:border-[#343A25] hover:bg-[#D6C8B2]/60 transition-all flex items-start gap-4"
                    >
                      <div className="w-11 h-11 rounded-xl bg-[#343A25] text-[#EDE3D2] flex items-center justify-center shrink-0">
                        <UserPlus className="w-5 h-5" />
                      </div>
                      <div className="space-y-1">
                        <h3 className="font-display text-lg font-semibold text-[#343A25]">
                          First Time Here? / Activate Your Account
                        </h3>
                        <p className="text-xs text-[#5C5142] leading-relaxed">
                          Link your pre-registered college roll number using your unique Activation Code and create a personal password.
                        </p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => resetStudentFormState('login')}
                      className="text-left p-5 bg-[#EDE3D2]/75 border border-[#B7A78C]/80 rounded-2xl hover:border-[#343A25] hover:bg-[#D6C8B2]/60 transition-all flex items-start gap-4"
                    >
                      <div className="w-11 h-11 rounded-xl bg-[#D6C8B2] border border-[#B7A78C] text-[#343A25] flex items-center justify-center shrink-0">
                        <KeyRound className="w-5 h-5" />
                      </div>
                      <div className="space-y-1">
                        <h3 className="font-display text-lg font-semibold text-[#343A25]">
                          Already Registered? / Student Login
                        </h3>
                        <p className="text-xs text-[#5C5142] leading-relaxed">
                          Sign in directly with your activated College Roll Number and personal password.
                        </p>
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {/* Option 1: First-Time Student Activation */}
              {studentScreen === 'activate' && (
                <div className="space-y-5">
                  <div className="space-y-1.5">
                    <h2 className="font-display text-2xl font-semibold text-[#343A25]">
                      Activate Your Student Account
                    </h2>
                    <p className="text-sm text-[#5C5142]">
                      Enter your pre-registered college roll number, unique activation code from the library, and create your password.
                    </p>
                  </div>

                  {localError && (
                    <div className="p-3.5 rounded-xl border border-[#B87A68] bg-[#F3E2DC] text-xs text-[#6E2A1E] leading-relaxed font-medium">
                      {localError}
                    </div>
                  )}

                  <form onSubmit={handleActivateStudentSubmit} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-[#343A25] mb-1.5">
                        College Roll Number
                      </label>
                      <input
                        type="text"
                        value={rollNumber}
                        onChange={(e) => setRollNumber(e.target.value)}
                        placeholder="e.g. TAM24-01, AI&ML24-01, N&D25-05"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl text-[#232818] focus:outline-none focus:border-[#343A25] font-mono-code uppercase"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#343A25] mb-1.5">
                        Activation Code
                      </label>
                      <input
                        type="text"
                        value={activationCode}
                        onChange={(e) => setActivationCode(e.target.value)}
                        placeholder="e.g. AIML-4821, ND-5519"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl text-[#232818] focus:outline-none focus:border-[#343A25] font-mono-code uppercase"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-xs font-medium text-[#343A25] mb-1.5">
                          Create Password
                        </label>
                        <input
                          type="password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Minimum 6 characters"
                          className="w-full px-3.5 py-2.5 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl focus:outline-none focus:border-[#343A25]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-medium text-[#343A25] mb-1.5">
                          Confirm Password
                        </label>
                        <input
                          type="password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-enter password"
                          className="w-full px-3.5 py-2.5 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl focus:outline-none focus:border-[#343A25]"
                        />
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2.5 px-4 bg-[#343A25] text-[#EDE3D2] text-sm font-medium rounded-xl hover:bg-[#232818] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2"
                    >
                      <UserPlus className="w-4 h-4" />
                      {busy ? 'Activating Account...' : 'Activate Account'}
                    </button>
                  </form>

                  <div className="pt-2 border-t border-[#B7A78C]/40 flex items-center justify-between text-xs text-[#5C5142]">
                    <span>Already activated your roll number?</span>
                    <button
                      type="button"
                      onClick={() => resetStudentFormState('login')}
                      className="font-semibold text-[#343A25] hover:underline"
                    >
                      Go to Student Login
                    </button>
                  </div>
                </div>
              )}

              {/* Option 2: Existing Student Login */}
              {studentScreen === 'login' && (
                <div className="space-y-5">
                  <div className="space-y-1.5">
                    <h2 className="font-display text-2xl font-semibold text-[#343A25]">
                      Student Login
                    </h2>
                    <p className="text-sm text-[#5C5142]">
                      Sign in with your activated college roll number and personal password.
                    </p>
                  </div>

                  {localError && (
                    <div className="p-3.5 rounded-xl border border-[#B87A68] bg-[#F3E2DC] text-xs text-[#6E2A1E] leading-relaxed font-medium">
                      {localError}
                    </div>
                  )}

                  <form onSubmit={handleExistingStudentLogin} className="space-y-4">
                    <div>
                      <label className="block text-xs font-medium text-[#343A25] mb-1.5">
                        College Roll Number
                      </label>
                      <input
                        type="text"
                        value={rollNumber}
                        onChange={(e) => setRollNumber(e.target.value)}
                        placeholder="e.g. TAM24-01, AI&ML24-01, N&D25-05"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl text-[#232818] focus:outline-none focus:border-[#343A25] font-mono-code uppercase"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#343A25] mb-1.5">
                        Password
                      </label>
                      <input
                        type="password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl focus:outline-none focus:border-[#343A25]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full py-2.5 px-4 bg-[#343A25] text-[#EDE3D2] text-sm font-medium rounded-xl hover:bg-[#232818] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2"
                    >
                      <KeyRound className="w-4 h-4" />
                      {busy ? 'Signing In...' : 'Login'}
                    </button>
                  </form>

                  <div className="pt-2 border-t border-[#B7A78C]/40 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C5142]">
                    <span>First time using RACLIB?</span>
                    <button
                      type="button"
                      onClick={() => resetStudentFormState('activate')}
                      className="font-semibold text-[#343A25] hover:underline"
                    >
                      Activate Your Account
                    </button>
                  </div>

                  <div className="text-center">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleOptionalGoogleStudentSignIn}
                      className="inline-flex items-center gap-1.5 text-[11px] text-[#5C5142] hover:text-[#343A25] hover:underline disabled:opacity-50"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      Optional: Sign in with linked Google account
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {selectedPortal === 'admin' && (
            <div className="space-y-6">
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
                  RACLIB Administrator Portal
                </span>
              </div>

              <div className="space-y-2">
                <h2 className="font-display text-2xl font-semibold text-[#343A25]">
                  Librarian &amp; Admin Sign In
                </h2>
                <p className="text-sm text-[#5C5142] leading-relaxed">
                  Super Admins and authorized Librarians sign in securely with verified Google Authentication. All permissions are enforced server-side via Firestore Security Rules.
                </p>
              </div>

              {localError && (
                <div className="p-3.5 rounded-xl border border-[#B87A68] bg-[#F3E2DC] text-xs text-[#6E2A1E]">
                  {localError}
                </div>
              )}

              <div className="p-4 rounded-xl border border-[#B7A78C]/60 bg-[#EDE3D2]/70 space-y-2 text-xs text-[#5C5142]">
                <p className="font-semibold text-[#343A25]">Role Hierarchy</p>
                <p>
                  <strong className="text-[#343A25]">Super Admin:</strong> Manages staff accounts, library settings, sample data controls, and full catalogue access.
                </p>
                <p>
                  <strong className="text-[#343A25]">Admin:</strong> Created individually by Super Admin. Adds books, confirms covers, manages student activation codes, and records issue/return circulation.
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
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
