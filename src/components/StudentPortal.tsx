import { useEffect, useMemo, useState } from 'react';
import { signOut } from 'firebase/auth';
import {
  AlertTriangle,
  ArrowLeft,
  Bell,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  MapPin,
  Megaphone,
  Search,
  User as UserIcon,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import {
  computeRemindersForTransactions,
  INITIAL_DEPARTMENTS,
  isTransactionOverdue,
  rankAndSortBooks,
} from '../lib/constants';
import {
  fetchAnnouncements,
  fetchBooks,
  fetchDepartments,
  fetchLibrarySettings,
  fetchStudentNotifications,
  fetchStudentTransactions,
  markNotificationRead,
  updateOwnStudentDemoPin,
  type AuthSessionState,
} from '../lib/firestoreService';
import type {
  Announcement,
  AppNotification,
  Book,
  BorrowTransaction,
  Department,
  LibrarySettings,
} from '../types';
import { AiAssistantWidget } from './AiAssistantWidget';
import { BookCover } from './BookCover';

interface StudentPortalProps {
  session: AuthSessionState;
}

type StudentView = 'home' | 'catalogue' | 'detail' | 'borrowed' | 'reminders' | 'profile';

export function StudentPortal({ session }: StudentPortalProps) {
  const [view, setView] = useState<StudentView>('home');
  const [departments, setDepartments] = useState<Department[]>(INITIAL_DEPARTMENTS);
  const [books, setBooks] = useState<Book[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [settings, setSettings] = useState<LibrarySettings>({
    id: 'config',
    maxBorrowLimitPerStudent: 1,
    defaultLoanDays: 14,
    rackNamingPattern: 'DEPT-R01',
    shelvesPerRack: 4,
    estimatedTotalRacks: 50,
    updatedBy: 'system',
  });
  const [transactions, setTransactions] = useState<BorrowTransaction[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDeptId, setSelectedDeptId] = useState<string>('all');
  const [selectedBook, setSelectedBook] = useState<Book | null>(null);

  const student = session.studentRecord;
  const [activePinDisplay, setActivePinDisplay] = useState(student?.activationCode || '');
  const [showPinValue, setShowPinValue] = useState(false);
  const [currentPinInput, setCurrentPinInput] = useState('');
  const [newPinInput, setNewPinInput] = useState('');
  const [confirmNewPinInput, setConfirmNewPinInput] = useState('');
  const [pinBusy, setPinBusy] = useState(false);
  const [pinError, setPinError] = useState('');
  const [pinSuccess, setPinSuccess] = useState('');

  useEffect(() => {
    setActivePinDisplay(student?.activationCode || '');
  }, [student?.activationCode]);

  const loadData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [deptRows, bookRows, annRows, cfg] = await Promise.all([
        fetchDepartments(),
        fetchBooks(),
        fetchAnnouncements().catch(() => [] as Announcement[]),
        fetchLibrarySettings().catch(() => settings),
      ]);
      const fallbackImageById = new Map(INITIAL_DEPARTMENTS.map((d) => [d.id, d.imageUrl || '']));
      const mergedDepts =
        deptRows.length > 0
          ? deptRows
              .sort((a, b) => a.order - b.order)
              .map((d) => ({
                ...d,
                imageUrl: d.imageUrl || fallbackImageById.get(d.id) || '',
              }))
          : INITIAL_DEPARTMENTS;

      setDepartments(mergedDepts);
      setBooks(bookRows);
      setAnnouncements(annRows.filter((a) => a.active));
      setSettings(cfg);

      if (student) {
        const [txRows, notifRows] = await Promise.all([
          fetchStudentTransactions(student.id),
          fetchStudentNotifications(student.id),
        ]);
        setTransactions(txRows);
        setNotifications(notifRows);
      }
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load RACLIB catalogue.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student?.id]);

  // Alphabetical A-Z sorting for student view, or relevance + A-Z when searching
  const visibleBooks = useMemo(() => {
    const deptFiltered =
      selectedDeptId === 'all'
        ? books
        : books.filter((b) => b.departmentId === selectedDeptId);
    return rankAndSortBooks(deptFiltered, searchQuery);
  }, [books, selectedDeptId, searchQuery]);

  const deptCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of books) {
      map.set(b.departmentId, (map.get(b.departmentId) || 0) + 1);
    }
    return map;
  }, [books]);

  const activeBorrows = useMemo(
    () => transactions.filter((t) => t.status === 'borrowed'),
    [transactions]
  );

  const returnedBorrows = useMemo(
    () => transactions.filter((t) => t.status === 'returned'),
    [transactions]
  );

  const reminderAlerts = useMemo(
    () => computeRemindersForTransactions(transactions),
    [transactions]
  );

  const selectedDepartment = useMemo(
    () => departments.find((d) => d.id === selectedDeptId) || null,
    [departments, selectedDeptId]
  );

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setView('catalogue');
  };

  const openDepartment = (deptId: string) => {
    setSelectedDeptId(deptId);
    setSearchQuery('');
    setView('catalogue');
  };

  const openBookDetails = (book: Book) => {
    setSelectedBook(book);
    setView('detail');
  };

  const hasSampleBooks = books.some((b) => b.isSampleData);

  return (
    <div className="min-h-screen bg-[#EDE3D2] text-[#232818] flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-[#F5EFE4]/90 backdrop-blur-md border-b border-[#B7A78C]/60">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => {
              setSelectedDeptId('all');
              setSearchQuery('');
              setView('home');
            }}
            className="font-display text-2xl font-semibold tracking-wide text-[#343A25] whitespace-nowrap shrink-0"
          >
            RACLIB
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5C5142]">
            <button
              type="button"
              onClick={() => {
                setSelectedDeptId('all');
                setSearchQuery('');
                setView('home');
              }}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                view === 'home' ? 'text-[#343A25] font-semibold underline underline-offset-4' : 'hover:text-[#343A25]'
              }`}
            >
              Departments
            </button>
            <button
              type="button"
              onClick={() => setView('catalogue')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                view === 'catalogue' || view === 'detail'
                  ? 'text-[#343A25] font-semibold underline underline-offset-4'
                  : 'hover:text-[#343A25]'
              }`}
            >
              Catalogue
            </button>
            <button
              type="button"
              onClick={() => setView('borrowed')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                view === 'borrowed' ? 'text-[#343A25] font-semibold underline underline-offset-4' : 'hover:text-[#343A25]'
              }`}
            >
              My Borrowed
            </button>
            <button
              type="button"
              onClick={() => setView('reminders')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                view === 'reminders' ? 'text-[#343A25] font-semibold underline underline-offset-4' : 'hover:text-[#343A25]'
              }`}
            >
              Reminders{reminderAlerts.length > 0 ? ` (${reminderAlerts.length})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setView('profile')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                view === 'profile' ? 'text-[#343A25] font-semibold underline underline-offset-4' : 'hover:text-[#343A25]'
              }`}
            >
              My Profile
            </button>
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => void signOut(auth)}
              className="px-4 py-2 text-xs font-medium text-[#343A25] border border-[#B7A78C] rounded-xl hover:bg-[#D6C8B2]/70 transition-colors whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          </div>
        </div>

        {/* Mobile Secondary Navigation Row */}
        <div className="md:hidden border-t border-[#B7A78C]/40 px-4 py-2 flex items-center gap-5 overflow-x-auto text-xs font-medium text-[#5C5142]">
          <button
            type="button"
            onClick={() => setView('home')}
            className={`whitespace-nowrap shrink-0 ${view === 'home' ? 'text-[#343A25] font-semibold underline underline-offset-4' : ''}`}
          >
            Departments
          </button>
          <button
            type="button"
            onClick={() => setView('catalogue')}
            className={`whitespace-nowrap shrink-0 ${view === 'catalogue' ? 'text-[#343A25] font-semibold underline underline-offset-4' : ''}`}
          >
            Catalogue
          </button>
          <button
            type="button"
            onClick={() => setView('borrowed')}
            className={`whitespace-nowrap shrink-0 ${view === 'borrowed' ? 'text-[#343A25] font-semibold underline underline-offset-4' : ''}`}
          >
            My Borrowed ({activeBorrows.length})
          </button>
          <button
            type="button"
            onClick={() => setView('reminders')}
            className={`whitespace-nowrap shrink-0 ${view === 'reminders' ? 'text-[#343A25] font-semibold underline underline-offset-4' : ''}`}
          >
            Reminders ({reminderAlerts.length})
          </button>
          <button
            type="button"
            onClick={() => setView('profile')}
            className={`whitespace-nowrap shrink-0 ${view === 'profile' ? 'text-[#343A25] font-semibold underline underline-offset-4' : ''}`}
          >
            My Profile
          </button>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-8">
        {/* Student Profile Strip */}
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-6 border-b border-[#B7A78C]/60">
          <div>
            <p className="text-xs font-mono-code text-[#5C5142]">
              {student?.rollNumber} <span aria-hidden="true">·</span> {student?.departmentName}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#343A25] mt-1">
              Welcome, {student?.fullName || session.displayName}
            </h1>
          </div>
          <div className="flex items-center gap-4 text-xs text-[#5C5142] tabular-nums">
            <span>
              Active Borrowed: <strong className="text-[#343A25]">{activeBorrows.length}</strong> / {settings.maxBorrowLimitPerStudent}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              RACLIB Volumes: <strong className="text-[#343A25]">{books.length}</strong>
            </span>
          </div>
        </div>

        {reminderAlerts.length > 0 && view !== 'reminders' && (
          <div className="p-4 rounded-2xl border border-[#B7A78C] bg-[#F5EFE4] flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-[#8C5B2D] shrink-0 mt-0.5" />
              <div className="text-sm text-[#232818]">
                <p className="font-semibold text-[#343A25]">Return Reminder</p>
                <p className="text-xs text-[#5C5142] mt-0.5">{reminderAlerts[0].message}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setView('reminders')}
              className="px-4 py-2 bg-[#343A25] text-[#EDE3D2] text-xs font-medium rounded-xl hover:bg-[#232818] transition-colors whitespace-nowrap shrink-0"
            >
              View Reminders
            </button>
          </div>
        )}

        {loadError && (
          <div className="p-4 rounded-xl border border-[#B87A68] bg-[#F3E2DC] text-sm text-[#6E2A1E]">
            {loadError}
          </div>
        )}

        {/* Smart Search Bar */}
        {(view === 'home' || view === 'catalogue') && (
          <section className="raclib-glass border border-[#B7A78C]/60 rounded-2xl p-4 sm:p-5 space-y-3.5 shadow-sm">
            <form onSubmit={handleSearchSubmit} className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#5C5142] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    if (view === 'home' && e.target.value.trim().length > 0) {
                      setView('catalogue');
                    }
                  }}
                  placeholder="Search RACLIB by title, author, subject, department, or Book ID..."
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-[#F5EFE4]/90 border border-[#B7A78C] rounded-xl text-[#232818] placeholder-[#5C5142]/70 focus:outline-none focus:border-[#343A25]"
                />
              </div>
              <button
                type="submit"
                className="px-5 py-2.5 bg-[#343A25] text-[#EDE3D2] text-sm font-medium rounded-xl hover:bg-[#232818] transition-colors whitespace-nowrap shrink-0"
              >
                Search Library
              </button>
            </form>

            <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C5142]">
              <span>Popular topics:</span>
              {['Thirukkural', 'Python', 'Artificial Intelligence', 'Data Science', 'Biochemistry', 'Banking'].map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => {
                    setSelectedDeptId('all');
                    setSearchQuery(term);
                    setView('catalogue');
                  }}
                  className="px-2.5 py-1 bg-[#F5EFE4]/80 border border-[#B7A78C]/50 hover:border-[#343A25] text-[#343A25] rounded-lg transition-colors"
                >
                  {term}
                </button>
              ))}
            </div>
          </section>
        )}

        {/* HOME VIEW: Explore Departments + Active Library Announcements */}
        {view === 'home' && (
          <section className="space-y-8">
            {announcements.length > 0 && (
              <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/70 rounded-2xl p-5 space-y-3 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Megaphone className="w-4 h-4 text-[#343A25]" />
                    <h2 className="font-display text-base font-semibold text-[#343A25]">
                      Library Announcements
                    </h2>
                  </div>
                  <span className="text-[11px] font-medium text-[#5C5142]">
                    {announcements.length} active notice{announcements.length === 1 ? '' : 's'}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {announcements.slice(0, 4).map((ann) => (
                    <div
                      key={ann.id}
                      className="p-3.5 rounded-xl bg-[#EDE3D2]/70 border border-[#B7A78C]/50 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-wider text-[#5C5142]">
                        <span>{ann.pinned ? 'Pinned Notice' : ann.category.replace('_', ' ')}</span>
                        {ann.isSampleData && <span>DEMO</span>}
                      </div>
                      <p className="text-sm font-semibold text-[#343A25]">{ann.title}</p>
                      <p className="text-xs text-[#5C5142] leading-relaxed">{ann.message}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#343A25]">
                  Explore Departments
                </h2>
                <p className="text-sm text-[#5C5142] mt-1">
                  Choose your department to explore the library.
                </p>
              </div>
              {hasSampleBooks && (
                <span className="text-[11px] font-medium tracking-wider uppercase text-[#5C5142]">
                  DEMO / SAMPLE CATALOGUE ACTIVE
                </span>
              )}
            </div>

            {loading ? (
              <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="aspect-square raclib-glass border border-[#B7A78C]/40 rounded-2xl animate-pulse" />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
                {departments.map((dept) => {
                  const count = deptCounts.get(dept.id) || 0;
                  return (
                    <button
                      key={dept.id}
                      type="button"
                      onClick={() => openDepartment(dept.id)}
                      className="group text-left raclib-glass border border-[#B7A78C]/60 rounded-2xl overflow-hidden shadow-sm hover:shadow-md hover:border-[#343A25] transition-all duration-300 flex flex-col"
                    >
                      <div className="relative w-full aspect-square overflow-hidden bg-[#D6C8B2]">
                        {dept.imageUrl ? (
                          <img
                            src={dept.imageUrl}
                            alt={`${dept.name} department books`}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center bg-[#D6C8B2] text-[#343A25]">
                            <BookOpen className="w-8 h-8 opacity-60" />
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-[#232818]/35 via-transparent to-transparent opacity-60 group-hover:opacity-35 transition-opacity" />
                      </div>

                      <div className="p-3.5 sm:p-4 bg-[#F5EFE4]/70 backdrop-blur-sm flex-1 flex flex-col justify-between gap-1.5 border-t border-[#B7A78C]/40">
                        <h3 className="font-display text-sm sm:text-base font-semibold text-[#343A25] leading-snug line-clamp-2">
                          {dept.name}
                        </h3>
                        <p className="text-[11px] text-[#5C5142] font-mono-code tabular-nums">
                          {dept.code} <span aria-hidden="true">·</span> {count} {count === 1 ? 'book' : 'books'}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* CATALOGUE / DEPARTMENT / SEARCH RESULTS VIEW */}
        {view === 'catalogue' && (
          <section className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDeptId('all');
                    setSearchQuery('');
                    setView('home');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#343A25] hover:underline"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back to Explore Departments
                </button>
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#343A25]">
                  {selectedDepartment ? selectedDepartment.name : 'RACLIB Catalogue'}
                </h2>
                <p className="text-xs text-[#5C5142]">
                  {searchQuery.trim()
                    ? `Showing ${visibleBooks.length} match${visibleBooks.length === 1 ? '' : 'es'} ranked by relevance and alphabetical order`
                    : `Showing ${visibleBooks.length} book${visibleBooks.length === 1 ? '' : 's'} sorted alphabetically (A–Z)`}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <select
                  aria-label="Filter by department"
                  value={selectedDeptId}
                  onChange={(e) => setSelectedDeptId(e.target.value)}
                  className="px-3.5 py-2 text-xs bg-[#F5EFE4] border border-[#B7A78C] rounded-xl text-[#343A25] focus:outline-none focus:border-[#343A25]"
                >
                  <option value="all">All 15 Departments</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.order}. {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {visibleBooks.length === 0 ? (
              <div className="raclib-glass border border-[#B7A78C]/60 rounded-2xl p-10 text-center space-y-3">
                <BookOpen className="w-8 h-8 text-[#5C5142] mx-auto" />
                <h3 className="font-display text-lg font-semibold text-[#343A25]">No matching books found</h3>
                <p className="text-sm text-[#5C5142] max-w-md mx-auto">
                  {books.length === 0
                    ? 'The RACLIB catalogue does not have books loaded yet. Ask an administrator to initialize the catalogue.'
                    : 'No catalogue entries match your current department filter or search keywords.'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDeptId('all');
                    setSearchQuery('');
                  }}
                  className="px-4 py-2 text-xs font-medium bg-[#343A25] text-[#EDE3D2] rounded-xl hover:bg-[#232818]"
                >
                  Reset Search &amp; Filters
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {visibleBooks.map((book) => {
                  const total = book.totalCopies ?? 1;
                  const avail = book.availableCopies ?? (book.availability === 'available' ? 1 : 0);
                  return (
                    <button
                      key={book.id}
                      type="button"
                      onClick={() => openBookDetails(book)}
                      className="text-left bg-[#F5EFE4]/85 border border-[#B7A78C]/60 rounded-2xl p-4 hover:border-[#343A25] hover:shadow-md transition-all flex gap-4"
                    >
                      <div className="w-24 shrink-0">
                        <BookCover
                          title={book.title}
                          author={book.author}
                          departmentName={book.departmentName}
                          coverUrl={book.coverUrl}
                        />
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col justify-between">
                        <div className="space-y-1">
                          <p className="text-[11px] text-[#5C5142] truncate">
                            {book.departmentName}
                          </p>
                          <h3 className="font-display text-sm font-semibold text-[#343A25] line-clamp-2 leading-snug">
                            {book.title}
                          </h3>
                          <p className="text-xs text-[#5C5142] truncate">{book.author}</p>
                        </div>

                        <div className="pt-3 mt-2 border-t border-[#B7A78C]/40 space-y-1 text-xs">
                          <div className="flex items-center gap-1.5 text-[#343A25] font-mono-code text-[11px]">
                            <MapPin className="w-3.5 h-3.5 text-[#5C5142] shrink-0" />
                            <span>{book.rackId} → {book.shelfNumber}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2 tabular-nums">
                            <span
                              className={`font-medium ${
                                book.availability === 'available'
                                  ? 'text-[#343A25]'
                                  : book.availability === 'borrowed'
                                    ? 'text-[#8C5B2D]'
                                    : 'text-[#5C5142]'
                              }`}
                            >
                              {book.availability === 'available'
                                ? `Available (${avail}/${total})`
                                : book.availability === 'borrowed'
                                  ? `All Borrowed (0/${total})`
                                  : 'Maintenance'}
                            </span>
                            {book.isSampleData && (
                              <span className="text-[10px] text-[#5C5142] font-medium">SAMPLE</span>
                            )}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* BOOK DETAILS VIEW */}
        {view === 'detail' && selectedBook && (
          <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => setView('catalogue')}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-[#343A25] hover:underline"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Catalogue
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedDeptId('all');
                  setSearchQuery('');
                  setView('home');
                }}
                className="text-xs font-medium text-[#343A25] hover:underline"
              >
                Explore Departments
              </button>
            </div>

            <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/70 rounded-2xl p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-8 shadow-sm">
              <div className="md:col-span-4 flex justify-center md:justify-start">
                <BookCover
                  title={selectedBook.title}
                  author={selectedBook.author}
                  departmentName={selectedBook.departmentName}
                  coverUrl={selectedBook.coverUrl}
                  size="lg"
                />
              </div>

              <div className="md:col-span-8 space-y-6">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#5C5142]">
                    <span className="font-mono-code font-medium text-[#343A25]">{selectedBook.bookId}</span>
                    <span aria-hidden="true">→</span>
                    <span>{selectedBook.departmentName}</span>
                    <span aria-hidden="true">→</span>
                    <span className="font-mono-code">{selectedBook.rackId}</span>
                    <span aria-hidden="true">→</span>
                    <span className="font-mono-code">{selectedBook.shelfNumber}</span>
                    {selectedBook.isSampleData && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#8C5B2D] font-medium">DEMO / SAMPLE DATA</span>
                      </>
                    )}
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#343A25] text-balance">
                    {selectedBook.title}
                  </h2>
                  <p className="text-base text-[#5C5142]">By {selectedBook.author}</p>
                </div>

                {/* Location & Copy Availability Box */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-[#EDE3D2]/80 border border-[#B7A78C]/60 rounded-xl">
                  <div>
                    <p className="text-xs text-[#5C5142]">Rack Number</p>
                    <p className="text-base font-semibold text-[#343A25] font-mono-code mt-0.5">
                      {selectedBook.rackId}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#5C5142]">Shelf Number</p>
                    <p className="text-base font-semibold text-[#343A25] font-mono-code mt-0.5">
                      {selectedBook.shelfNumber}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-[#5C5142]">Copy Availability</p>
                    <p
                      className={`text-base font-semibold mt-0.5 inline-flex items-center gap-1.5 tabular-nums ${
                        selectedBook.availability === 'available'
                          ? 'text-[#343A25]'
                          : selectedBook.availability === 'borrowed'
                            ? 'text-[#8C5B2D]'
                            : 'text-[#5C5142]'
                      }`}
                    >
                      {selectedBook.availability === 'available' ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <Clock className="w-4 h-4" />
                      )}
                      {selectedBook.availability === 'available'
                        ? `${selectedBook.availableCopies ?? 1} of ${selectedBook.totalCopies ?? 1} Available`
                        : selectedBook.availability === 'borrowed'
                          ? `0 of ${selectedBook.totalCopies ?? 1} (Borrowed)`
                          : 'Maintenance'}
                    </p>
                  </div>
                </div>

                {selectedBook.description && (
                  <div className="space-y-1.5">
                    <h3 className="font-display text-sm font-semibold text-[#343A25]">About This Book</h3>
                    <p className="text-sm text-[#5C5142] leading-relaxed max-w-prose">
                      {selectedBook.description}
                    </p>
                  </div>
                )}

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 pt-4 border-t border-[#B7A78C]/50 text-sm">
                  <div>
                    <dt className="text-xs text-[#5C5142]">Subject Area</dt>
                    <dd className="text-[#232818] font-medium">{selectedBook.subject || selectedBook.departmentName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5C5142]">Publisher &amp; Year</dt>
                    <dd className="text-[#232818] font-medium">
                      {selectedBook.publisher || 'Not specified'}
                      {selectedBook.publicationYear ? ` (${selectedBook.publicationYear})` : ''}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5C5142]">Edition</dt>
                    <dd className="text-[#232818] font-medium">{selectedBook.edition || 'Not specified'}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5C5142]">ISBN</dt>
                    <dd className="text-[#232818] font-mono-code">{selectedBook.isbn || 'Not listed'}</dd>
                  </div>
                </dl>
              </div>
            </div>
          </section>
        )}

        {/* MY BORROWED BOOKS & HISTORY */}
        {view === 'borrowed' && (
          <section className="space-y-8">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#343A25]">
                My Borrowed Books
              </h2>
              <p className="text-sm text-[#5C5142] mt-1">
                Active loans and borrowing history for roll number{' '}
                <span className="font-mono-code font-medium text-[#343A25]">{student?.rollNumber}</span>.
              </p>
            </div>

            <div className="space-y-4">
              <h3 className="font-display text-lg font-semibold text-[#343A25]">
                Currently Borrowed ({activeBorrows.length})
              </h3>
              {activeBorrows.length === 0 ? (
                <div className="bg-[#F5EFE4]/85 border border-[#B7A78C]/60 rounded-2xl p-6 text-sm text-[#5C5142]">
                  You do not have any currently borrowed books. You may borrow up to {settings.maxBorrowLimitPerStudent}{' '}
                  {settings.maxBorrowLimitPerStudent === 1 ? 'book' : 'books'} at the RACLIB circulation desk.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4">
                  {activeBorrows.map((tx) => {
                    const overdue = isTransactionOverdue(tx);
                    return (
                      <div
                        key={tx.id}
                        className="bg-[#F5EFE4]/90 border border-[#B7A78C]/70 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm"
                      >
                        <div className="flex items-start gap-4">
                          <BookCover title={tx.bookTitle} coverUrl={tx.bookCoverUrl} size="sm" />
                          <div className="space-y-1">
                            <p className="text-xs text-[#5C5142] font-mono-code">
                              {tx.bookId} {tx.isSampleData ? '· DEMO / SAMPLE DATA' : ''}
                            </p>
                            <h4 className="font-display text-base font-semibold text-[#343A25]">{tx.bookTitle}</h4>
                            <p className="text-xs text-[#5C5142] tabular-nums">
                              Issued: {tx.issueDate} <span aria-hidden="true">·</span> Due:{' '}
                              <strong className="text-[#343A25]">{tx.dueDate}</strong>
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span
                            className={`text-xs font-semibold inline-flex items-center gap-1.5 ${
                              overdue ? 'text-[#8A3B2B]' : 'text-[#343A25]'
                            }`}
                          >
                            {overdue ? <AlertTriangle className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
                            {overdue ? 'Overdue — Return Soon' : 'Active Loan'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="space-y-4">
              <h3 className="font-display text-lg font-semibold text-[#343A25]">
                Returned Book History ({returnedBorrows.length})
              </h3>
              {returnedBorrows.length === 0 ? (
                <div className="bg-[#F5EFE4]/85 border border-[#B7A78C]/60 rounded-2xl p-6 text-sm text-[#5C5142]">
                  No previously returned books recorded yet.
                </div>
              ) : (
                <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/70 rounded-2xl overflow-x-auto shadow-sm">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-[#B7A78C]/50 bg-[#D6C8B2]/50 text-xs text-[#5C5142]">
                      <tr>
                        <th className="py-3 px-4 font-medium">Book ID</th>
                        <th className="py-3 px-4 font-medium">Title</th>
                        <th className="py-3 px-4 font-medium">Issue Date</th>
                        <th className="py-3 px-4 font-medium">Due Date</th>
                        <th className="py-3 px-4 font-medium">Returned Date</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#B7A78C]/30 tabular-nums">
                      {returnedBorrows.map((tx) => (
                        <tr key={tx.id} className="hover:bg-[#EDE3D2]/50">
                          <td className="py-3 px-4 font-mono-code text-xs text-[#5C5142]">{tx.bookId}</td>
                          <td className="py-3 px-4 font-medium text-[#343A25]">{tx.bookTitle}</td>
                          <td className="py-3 px-4 text-[#5C5142]">{tx.issueDate}</td>
                          <td className="py-3 px-4 text-[#5C5142]">{tx.dueDate}</td>
                          <td className="py-3 px-4 text-[#5C5142]">{tx.actualReturnDate || '—'}</td>
                          <td className="py-3 px-4 text-[#343A25] font-medium">Returned</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>
        )}

        {/* IN-APP REMINDERS & NOTIFICATIONS */}
        {view === 'reminders' && (
          <section className="space-y-6">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#343A25]">
                Return Reminders &amp; Notifications
              </h2>
              <p className="text-sm text-[#5C5142] mt-1">
                Reminders notify you 2 days before the due date, on the due date, and flag overdue loans until returned.
              </p>
            </div>

            <div className="space-y-3">
              {reminderAlerts.length === 0 ? (
                <div className="bg-[#F5EFE4]/85 border border-[#B7A78C]/60 rounded-2xl p-6 text-sm text-[#5C5142] flex items-center gap-3">
                  <CheckCircle2 className="w-5 h-5 text-[#343A25] shrink-0" />
                  <span>No upcoming due-date alerts or overdue books.</span>
                </div>
              ) : (
                reminderAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className={`p-4 rounded-2xl border flex items-start gap-3 ${
                      alert.kind === 'overdue'
                        ? 'bg-[#F3E2DC] border-[#B87A68] text-[#6E2A1E]'
                        : 'bg-[#F5EFE4] border-[#B7A78C] text-[#343A25]'
                    }`}
                  >
                    <Bell className="w-4 h-4 mt-0.5 shrink-0" />
                    <div className="text-sm">
                      <p className="font-semibold">
                        {alert.kind === 'overdue'
                          ? 'Overdue Notice'
                          : alert.kind === 'due_today'
                            ? 'Due Today'
                            : 'Due in 2 Days'}
                      </p>
                      <p className="text-xs mt-0.5 opacity-90">{alert.message}</p>
                    </div>
                  </div>
                ))
              )}
            </div>

            {notifications.length > 0 && (
              <div className="space-y-3">
                <h3 className="font-display text-lg font-semibold text-[#343A25]">
                  Circulation Activity Feed
                </h3>
                <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/70 rounded-2xl divide-y divide-[#B7A78C]/40">
                  {notifications.map((n) => (
                    <div key={n.id} className="p-4 flex items-center justify-between gap-4">
                      <div className="space-y-0.5">
                        <p className="text-sm text-[#232818]">{n.message}</p>
                        <p className="text-xs text-[#5C5142]">{n.read ? 'Read' : 'Unread'}</p>
                      </div>
                      {!n.read && (
                        <button
                          type="button"
                          onClick={() => {
                            void markNotificationRead(n.id).then(() =>
                              setNotifications((prev) =>
                                prev.map((item) => (item.id === n.id ? { ...item, read: true } : item))
                              )
                            );
                          }}
                          className="text-xs font-medium text-[#343A25] hover:underline whitespace-nowrap shrink-0"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
            {announcements.length > 0 && (
              <div className="space-y-3">
                <h3 className="font-display text-lg font-semibold text-[#343A25]">
                  Library Notices &amp; Updates
                </h3>
                <div className="space-y-3">
                  {announcements.map((ann) => (
                    <div
                      key={ann.id}
                      className="bg-[#F5EFE4]/90 border border-[#B7A78C]/70 rounded-2xl p-4 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px] text-[#5C5142]">
                        <span className="uppercase tracking-wider font-medium">
                          {ann.pinned ? 'Pinned · ' : ''}{ann.category.replace('_', ' ')}
                        </span>
                        <span>{ann.createdByName}</span>
                      </div>
                      <h4 className="font-display text-base font-semibold text-[#343A25]">{ann.title}</h4>
                      <p className="text-xs text-[#5C5142] leading-relaxed">{ann.message}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {/* MY PROFILE & DEMO PIN RESET */}
        {view === 'profile' && student && (
          <section className="space-y-6">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#343A25]">
                Student Profile &amp; Demo PIN
              </h2>
              <p className="text-sm text-[#5C5142] mt-1">
                Verified college identity, circulation allowance, and self-service Demo PIN management.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-[#F5EFE4]/90 border border-[#B7A78C]/70 rounded-2xl p-6 space-y-5 shadow-sm">
                <div className="flex items-center gap-3 pb-4 border-b border-[#B7A78C]/50">
                  <div className="w-11 h-11 rounded-xl bg-[#343A25] text-[#EDE3D2] flex items-center justify-center shrink-0">
                    <UserIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-lg font-semibold text-[#343A25]">{student.fullName}</h3>
                    <p className="text-xs font-mono-code text-[#5C5142]">{student.rollNumber}</p>
                  </div>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                  <div>
                    <dt className="text-xs text-[#5C5142]">Department</dt>
                    <dd className="font-medium text-[#232818] mt-0.5">{student.departmentName}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5C5142]">Batch / Year</dt>
                    <dd className="font-medium text-[#232818] mt-0.5">
                      {student.year || (student.admissionYear ? `20${student.admissionYear} Batch` : 'College Student')}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5C5142]">Account Status</dt>
                    <dd className="font-medium text-[#343A25] mt-0.5">Active (Demo PIN Verified)</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5C5142]">Borrowing Allowance</dt>
                    <dd className="font-medium text-[#232818] mt-0.5 tabular-nums">
                      {activeBorrows.length} of {settings.maxBorrowLimitPerStudent} active · {transactions.length} total loans
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-[#5C5142]">Active Demo PIN</dt>
                    <dd className="mt-0.5 flex items-center gap-2">
                      <span className="font-mono-code font-semibold text-[#343A25]">
                        {showPinValue ? activePinDisplay : '••••••••'}
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowPinValue((v) => !v)}
                        className="text-xs text-[#5C5142] hover:text-[#343A25] inline-flex items-center gap-1"
                      >
                        {showPinValue ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        {showPinValue ? 'Hide' : 'Show'}
                      </button>
                    </dd>
                  </div>
                  {student.collegeEmail && (
                    <div>
                      <dt className="text-xs text-[#5C5142]">College Contact</dt>
                      <dd className="text-[#232818] mt-0.5 break-all">{student.collegeEmail}</dd>
                    </div>
                  )}
                </dl>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setPinError('');
                  setPinSuccess('');
                  if (newPinInput.trim().toUpperCase() !== confirmNewPinInput.trim().toUpperCase()) {
                    setPinError('New Demo PIN and Confirm Demo PIN do not match.');
                    return;
                  }
                  setPinBusy(true);
                  try {
                    const updatedPin = await updateOwnStudentDemoPin({
                      student: { ...student, activationCode: activePinDisplay },
                      currentPin: currentPinInput,
                      newPin: newPinInput,
                    });
                    setActivePinDisplay(updatedPin);
                    setCurrentPinInput('');
                    setNewPinInput('');
                    setConfirmNewPinInput('');
                    setPinSuccess(`Your Demo PIN has been updated to ${updatedPin}.`);
                  } catch (err) {
                    setPinError(err instanceof Error ? err.message : 'Unable to update Demo PIN.');
                  } finally {
                    setPinBusy(false);
                  }
                }}
                className="lg:col-span-5 bg-[#F5EFE4]/90 border border-[#B7A78C]/70 rounded-2xl p-6 space-y-4 shadow-sm h-fit"
              >
                <div className="flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#343A25]" />
                  <h3 className="font-display text-base font-semibold text-[#343A25]">
                    Change / Reset Demo PIN
                  </h3>
                </div>
                <p className="text-xs text-[#5C5142]">
                  Set a memorable 4–32 character Demo PIN (letters, numbers, or hyphens) for quick logins.
                </p>

                {pinError && (
                  <div className="p-3 rounded-xl border border-[#B87A68] bg-[#F3E2DC] text-xs text-[#6E2A1E]">
                    {pinError}
                  </div>
                )}
                {pinSuccess && (
                  <div className="p-3 rounded-xl border border-[#343A25]/40 bg-[#E6EAD8] text-xs text-[#232818]">
                    {pinSuccess}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#343A25] mb-1">Current Demo PIN</label>
                  <input
                    type="text"
                    value={currentPinInput}
                    onChange={(e) => setCurrentPinInput(e.target.value)}
                    placeholder="Enter current PIN"
                    className="w-full px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl font-mono-code uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#343A25] mb-1">New Demo PIN</label>
                  <input
                    type="text"
                    value={newPinInput}
                    onChange={(e) => setNewPinInput(e.target.value)}
                    placeholder="e.g. DEMO-2026"
                    className="w-full px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl font-mono-code uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#343A25] mb-1">Confirm New Demo PIN</label>
                  <input
                    type="text"
                    value={confirmNewPinInput}
                    onChange={(e) => setConfirmNewPinInput(e.target.value)}
                    placeholder="Re-enter new PIN"
                    className="w-full px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl font-mono-code uppercase"
                  />
                </div>
                <button
                  type="submit"
                  disabled={pinBusy}
                  className="w-full py-2.5 text-xs font-medium bg-[#343A25] text-[#EDE3D2] rounded-xl hover:bg-[#232818] disabled:opacity-50"
                >
                  {pinBusy ? 'Updating PIN...' : 'Update My Demo PIN'}
                </button>
              </form>
            </div>
          </section>
        )}
      </main>

      <AiAssistantWidget books={books} onSelectBook={openBookDetails} />
    </div>
  );
}
