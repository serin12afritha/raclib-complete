import { useEffect, useMemo, useState } from 'react';
import { signOut } from 'firebase/auth';
import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  BookOpen,
  BookPlus,
  Building2,
  CheckCircle2,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  KeyRound,
  Layers,
  LayoutDashboard,
  Megaphone,
  Menu,
  Pencil,
  RefreshCw,
  RotateCcw,
  Shield,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import {
  addDaysIso,
  DEFAULT_SHELVES,
  INITIAL_DEPARTMENTS,
  isTransactionOverdue,
  normalizeRollNumber,
  parseStudentCsv,
  rankAndSortBooks,
  SAMPLE_STUDENT_CSV_TEMPLATE,
  todayIsoDate,
  toFirestoreSafeId,
} from '../lib/constants';
import {
  addSingleStudent,
  clearSampleDataRecords,
  createAdminAccount,
  deleteAnnouncement,
  deleteBook,
  ensureInitialSeedOnce,
  fetchAdminActivityLogs,
  fetchAdminDirectory,
  fetchAllBorrowTransactions,
  fetchAllStudents,
  fetchAnnouncements,
  fetchBooks,
  fetchDepartments,
  fetchLibrarySettings,
  fetchRacks,
  generateUniqueActivationCode,
  importStudentsFromCsv,
  issueBookTransaction,
  recoverAdminDirectoryUid,
  returnBookTransaction,
  saveAnnouncement,
  saveDepartment,
  saveRack,
  seedSampleLibraryDataset,
  toggleAdminAccountStatus,
  updateLibrarySettings,
  updateStudentActivationCode,
  type AuthSessionState,
} from '../lib/firestoreService';
import type {
  AdminActivityLog,
  AdminDirectoryEntry,
  Announcement,
  AnnouncementCategory,
  Book,
  BorrowTransaction,
  Department,
  LibrarySettings,
  Rack,
  StudentRecord,
} from '../types';
import { AdminBookEditor } from './AdminBookEditor';
import { BookCover } from './BookCover';

type AdminNavSection =
  | 'dashboard'
  | 'catalogue'
  | 'add_book'
  | 'departments'
  | 'racks'
  | 'issue_book'
  | 'return_book'
  | 'borrowed_books'
  | 'overdue_books'
  | 'students'
  | 'announcements'
  | 'admin_management'
  | 'activity_history';

interface AdminDashboardProps {
  session: AuthSessionState;
}

export function AdminDashboard({ session }: AdminDashboardProps) {
  const isSuperAdmin = session.role === 'super_admin';
  const actor = {
    uid: session.firebaseUser.uid,
    email: session.email,
    name: session.displayName,
    role: (isSuperAdmin ? 'super_admin' : 'admin') as 'admin' | 'super_admin',
  };

  const [section, setSection] = useState<AdminNavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [departments, setDepartments] = useState<Department[]>([]);
  const [racks, setRacks] = useState<Rack[]>([]);
  const [books, setBooks] = useState<Book[]>([]);
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [transactions, setTransactions] = useState<BorrowTransaction[]>([]);
  const [adminDirectory, setAdminDirectory] = useState<AdminDirectoryEntry[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [logs, setLogs] = useState<AdminActivityLog[]>([]);
  const [settings, setSettings] = useState<LibrarySettings>({
    id: 'config',
    maxBorrowLimitPerStudent: 1,
    defaultLoanDays: 14,
    rackNamingPattern: 'DEPT-R01 (Configurable)',
    shelvesPerRack: 4,
    estimatedTotalRacks: 50,
    updatedBy: session.email,
  });

  const [loading, setLoading] = useState(true);
  const [bannerError, setBannerError] = useState('');
  const [bannerSuccess, setBannerSuccess] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const [progressNote, setProgressNote] = useState('');

  // Catalogue view state
  const [editingBook, setEditingBook] = useState<Book | null>(null);
  const [catalogueQuery, setCatalogueQuery] = useState('');
  const [catalogueDeptFilter, setCatalogueDeptFilter] = useState('all');
  const [catalogueSortMode, setCatalogueSortMode] = useState<'physical' | 'az'>('physical');
  const [cataloguePage, setCataloguePage] = useState(0);

  // Issue Book form state
  const [issueRollInput, setIssueRollInput] = useState('');
  const [selectedIssueBookId, setSelectedIssueBookId] = useState('');
  const [confirmIssueBookId, setConfirmIssueBookId] = useState('');
  const [issueDate, setIssueDate] = useState(todayIsoDate());
  const [issueDuration, setIssueDuration] = useState(14);
  const [issueDueDate, setIssueDueDate] = useState(addDaysIso(todayIsoDate(), 14));

  // Return Book form state
  const [returnRollInput, setReturnRollInput] = useState('');
  const [returnDate, setReturnDate] = useState(todayIsoDate());

  // Department form state (add or edit)
  const [editingDept, setEditingDept] = useState<Department | null>(null);
  const [deptName, setDeptName] = useState('');
  const [deptCode, setDeptCode] = useState('');
  const [deptOrder, setDeptOrder] = useState(16);
  const [deptDesc, setDeptDesc] = useState('');

  // Rack form state (add or edit)
  const [editingRack, setEditingRack] = useState<Rack | null>(null);
  const [rackCode, setRackCode] = useState('');
  const [rackDeptId, setRackDeptId] = useState('dept-01');
  const [rackShelvesText, setRackShelvesText] = useState('S1, S2, S3, S4');
  const [rackNotes, setRackNotes] = useState('');

  // Announcement form state
  const [editingAnn, setEditingAnn] = useState<Announcement | null>(null);
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annCategory, setAnnCategory] = useState<AnnouncementCategory>('general');
  const [annPinned, setAnnPinned] = useState(false);
  const [annActive, setAnnActive] = useState(true);

  // Student filter, Demo PIN management, single-add & CSV import state
  const [studentQuery, setStudentQuery] = useState('');
  const [studentDeptFilter, setStudentDeptFilter] = useState('all');
  const [studentYearFilter, setStudentYearFilter] = useState('all');
  const [studentStatusFilter, setStudentStatusFilter] = useState<'all' | 'pending' | 'activated'>('all');
  const [studentPage, setStudentPage] = useState(0);
  const [editingCodeStudentId, setEditingCodeStudentId] = useState<string | null>(null);
  const [customCodeInput, setCustomCodeInput] = useState('');
  const [confirmResetStudentId, setConfirmResetStudentId] = useState<string | null>(null);
  const [newStuRoll, setNewStuRoll] = useState('');
  const [newStuName, setNewStuName] = useState('');
  const [newStuDeptId, setNewStuDeptId] = useState('dept-12');
  const [newStuEmail, setNewStuEmail] = useState('');
  const [newStuYear, setNewStuYear] = useState('II Year');
  const [newStuCustomPin, setNewStuCustomPin] = useState('');
  const [csvText, setCsvText] = useState('');
  const [csvPreviewCount, setCsvPreviewCount] = useState<number | null>(null);

  // Super Admin management state
  const [newAdminStaffId, setNewAdminStaffId] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<'admin' | 'super_admin'>('admin');

  const refreshAll = async () => {
    setLoading(true);
    setBannerError('');
    try {
      const seedRes = await ensureInitialSeedOnce(actor, (msg) => setProgressNote(msg));
      if (!seedRes.alreadySeeded && seedRes.studentsAdded > 0) {
        setBannerSuccess(
          `Initialized 15 RACLIB departments and seeded ${seedRes.studentsAdded} student records, ${seedRes.booksAdded} books, and ${seedRes.racksAdded} racks.`
        );
      }

      const [deptRows, rackRows, bookRows, stuRows, txRows, annRows, logRows, cfg] = await Promise.all([
        fetchDepartments(),
        fetchRacks(),
        fetchBooks(),
        fetchAllStudents(),
        fetchAllBorrowTransactions(),
        fetchAnnouncements().catch(() => [] as Announcement[]),
        fetchAdminActivityLogs(),
        fetchLibrarySettings(),
      ]);
      setDepartments(deptRows.sort((a, b) => a.order - b.order));
      setRacks(rackRows);
      setBooks(bookRows);
      setStudents(stuRows);
      setTransactions(txRows);
      setAnnouncements(annRows);
      setLogs(logRows);
      setSettings(cfg);
      setIssueDuration(cfg.defaultLoanDays);
      setIssueDueDate(addDaysIso(todayIsoDate(), cfg.defaultLoanDays));

      if (isSuperAdmin) {
        const dirRows = await fetchAdminDirectory();
        setAdminDirectory(dirRows);
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Unable to load RACLIB dashboard data.');
    } finally {
      setLoading(false);
      setProgressNote('');
    }
  };

  useEffect(() => {
    void refreshAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.firebaseUser.uid]);

  const activeBorrows = useMemo(
    () => transactions.filter((t) => t.status === 'borrowed'),
    [transactions]
  );

  const overdueBorrows = useMemo(
    () => activeBorrows.filter((t) => isTransactionOverdue(t)),
    [activeBorrows]
  );

  const availableBooks = useMemo(
    () => books.filter((b) => b.availability === 'available' && (b.availableCopies ?? 1) > 0),
    [books]
  );

  const displayedCatalogue = useMemo(() => {
    const deptFiltered =
      catalogueDeptFilter === 'all'
        ? books
        : books.filter((b) => b.departmentId === catalogueDeptFilter);
    const filtered = catalogueQuery.trim()
      ? rankAndSortBooks(deptFiltered, catalogueQuery)
      : [...deptFiltered];
    if (catalogueSortMode === 'physical' && !catalogueQuery.trim()) {
      return filtered.sort((a, b) => a.physicalOrderIndex - b.physicalOrderIndex);
    }
    return filtered.sort((a, b) => a.title.localeCompare(b.title));
  }, [books, catalogueDeptFilter, catalogueQuery, catalogueSortMode]);

  const pagedCatalogue = useMemo(() => {
    const pageSize = 50;
    const start = cataloguePage * pageSize;
    return displayedCatalogue.slice(start, start + pageSize);
  }, [displayedCatalogue, cataloguePage]);

  const studentActivationStats = useMemo(() => {
    const activated = students.filter((s) => s.activated).length;
    return {
      total: students.length,
      activated,
      pending: students.length - activated,
    };
  }, [students]);

  const filteredStudents = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    return students.filter((s) => {
      if (studentDeptFilter !== 'all' && s.departmentId !== studentDeptFilter) return false;
      if (studentYearFilter !== 'all' && s.admissionYear !== studentYearFilter) return false;
      if (studentStatusFilter === 'activated' && !s.activated) return false;
      if (studentStatusFilter === 'pending' && s.activated) return false;
      if (!q) return true;
      return (
        s.rollNumber.toLowerCase().includes(q) ||
        s.fullName.toLowerCase().includes(q) ||
        s.departmentName.toLowerCase().includes(q) ||
        s.activationCode.toLowerCase().includes(q)
      );
    });
  }, [students, studentQuery, studentDeptFilter, studentYearFilter, studentStatusFilter]);

  const pagedStudents = useMemo(() => {
    const pageSize = 50;
    const start = studentPage * pageSize;
    return filteredStudents.slice(start, start + pageSize);
  }, [filteredStudents, studentPage]);

  const matchedIssueStudent = useMemo(() => {
    const norm = normalizeRollNumber(issueRollInput);
    if (!norm) return null;
    return students.find((s) => s.rollNormalized === norm) || null;
  }, [students, issueRollInput]);

  const selectedIssueBook = useMemo(
    () => availableBooks.find((b) => b.id === selectedIssueBookId) || null,
    [availableBooks, selectedIssueBookId]
  );

  const matchedReturnStudent = useMemo(() => {
    const norm = normalizeRollNumber(returnRollInput);
    if (!norm) return null;
    return students.find((s) => s.rollNormalized === norm) || null;
  }, [students, returnRollInput]);

  const returnStudentActiveLoans = useMemo(() => {
    if (!matchedReturnStudent) return [];
    return activeBorrows.filter((t) => t.studentDocId === matchedReturnStudent.id);
  }, [activeBorrows, matchedReturnStudent]);

  const hasSampleRecords = useMemo(
    () =>
      books.some((b) => b.isSampleData) ||
      students.some((s) => s.isSampleData) ||
      racks.some((r) => r.isSampleData) ||
      transactions.some((t) => t.isSampleData),
    [books, students, racks, transactions]
  );

  const handleSeedSampleData = async () => {
    setBusyAction(true);
    setBannerError('');
    setBannerSuccess('');
    setProgressNote('Starting sample seed...');
    try {
      const res = await seedSampleLibraryDataset(actor, (msg) => setProgressNote(msg));
      setBannerSuccess(
        `Synced 15 RACLIB departments and seeded ${res.racksAdded} racks, ${res.booksAdded} books, and ${res.studentsAdded} student roll records (DEMO / SAMPLE DATA).`
      );
      await refreshAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not seed sample data.');
    } finally {
      setBusyAction(false);
      setProgressNote('');
    }
  };

  const handleClearSampleData = async () => {
    if (!window.confirm('Remove all records marked DEMO / SAMPLE DATA? Real college records and custom edits remain untouched.')) {
      return;
    }
    setBusyAction(true);
    setBannerError('');
    setBannerSuccess('');
    setProgressNote('Clearing sample records...');
    try {
      const removed = await clearSampleDataRecords(actor, (msg) => setProgressNote(msg));
      setBannerSuccess(`Removed ${removed} sample demonstration records. Ready for verified college records.`);
      await refreshAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not clear sample data.');
    } finally {
      setBusyAction(false);
      setProgressNote('');
    }
  };

  const handleIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBannerError('');
    setBannerSuccess('');

    if (!matchedIssueStudent) {
      setBannerError('Enter a valid pre-authorized student roll number.');
      return;
    }
    if (matchedIssueStudent.activeBorrowCount >= settings.maxBorrowLimitPerStudent) {
      setBannerError(
        `Borrowing limit reached: ${matchedIssueStudent.fullName} (${matchedIssueStudent.rollNumber}) already has ${matchedIssueStudent.activeBorrowCount} active borrowed book (limit: ${settings.maxBorrowLimitPerStudent}).`
      );
      return;
    }
    if (!selectedIssueBook) {
      setBannerError('Select an available book to issue.');
      return;
    }
    if (confirmIssueBookId.trim().toUpperCase() !== selectedIssueBook.bookId.toUpperCase()) {
      setBannerError(`Confirm the exact Book ID "${selectedIssueBook.bookId}" before issuing.`);
      return;
    }

    setBusyAction(true);
    try {
      const txId = await issueBookTransaction({
        bookDocId: selectedIssueBook.id,
        studentDocId: matchedIssueStudent.id,
        issueDate,
        durationDays: Number(issueDuration) || 14,
        dueDate: issueDueDate,
        actor,
      });
      setBannerSuccess(
        `Book "${selectedIssueBook.title}" (${selectedIssueBook.bookId}) issued to ${matchedIssueStudent.rollNumber}. Transaction: ${txId}`
      );
      setIssueRollInput('');
      setSelectedIssueBookId('');
      setConfirmIssueBookId('');
      await refreshAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Book issue failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleReturnBook = async (tx: BorrowTransaction) => {
    if (!window.confirm(`Mark "${tx.bookTitle}" (${tx.bookId}) as returned by ${tx.studentRollNumber}?`)) {
      return;
    }
    setBusyAction(true);
    setBannerError('');
    setBannerSuccess('');
    try {
      await returnBookTransaction({
        txId: tx.id,
        actualReturnDate: returnDate,
        actor,
      });
      setBannerSuccess(`Marked "${tx.bookTitle}" as returned on ${returnDate}. Available copies updated.`);
      await refreshAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Book return failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deptName.trim() || !deptCode.trim()) return;
    setBusyAction(true);
    setBannerError('');
    try {
      const isNew = !editingDept;
      const id = editingDept?.id || toFirestoreSafeId(`dept-${String(deptOrder).padStart(2, '0')}-${deptCode}`);
      await saveDepartment(
        {
          id,
          order: Number(deptOrder) || departments.length + 1,
          name: deptName.trim(),
          code: deptCode.trim().toUpperCase(),
          description: deptDesc.trim(),
          imageUrl: editingDept?.imageUrl || '',
          isSampleData: editingDept?.isSampleData ?? false,
        },
        isNew,
        actor
      );
      setEditingDept(null);
      setDeptName('');
      setDeptCode('');
      setDeptDesc('');
      setDeptOrder(departments.length + 2);
      setBannerSuccess(isNew ? 'Department saved.' : 'Department updated.');
      await refreshAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not save department.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveRack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rackCode.trim()) return;
    const dept = departments.find((d) => d.id === rackDeptId);
    const shelves = rackShelvesText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);
    setBusyAction(true);
    setBannerError('');
    try {
      const isNew = !editingRack;
      const id = editingRack?.id || toFirestoreSafeId(rackCode);
      await saveRack(
        {
          id,
          rackCode: rackCode.trim().toUpperCase(),
          departmentId: rackDeptId,
          departmentName: dept?.name || 'General',
          shelfCount: shelves.length || 4,
          shelves: shelves.length ? shelves : DEFAULT_SHELVES,
          notes: rackNotes.trim(),
          isSampleData: editingRack?.isSampleData ?? false,
        },
        isNew,
        actor
      );
      setEditingRack(null);
      setRackCode('');
      setRackNotes('');
      setRackShelvesText('S1, S2, S3, S4');
      setBannerSuccess(isNew ? `Rack ${rackCode.toUpperCase()} configured.` : `Rack ${rackCode.toUpperCase()} updated.`);
      await refreshAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not save rack.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annMessage.trim()) return;
    setBusyAction(true);
    setBannerError('');
    try {
      const isNew = !editingAnn;
      const id = editingAnn?.id || `ANN_${Date.now()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      await saveAnnouncement(
        {
          id,
          title: annTitle.trim(),
          message: annMessage.trim(),
          category: annCategory,
          pinned: annPinned,
          active: annActive,
          createdByName: actor.name,
          createdByEmail: actor.email,
          isSampleData: false,
        },
        isNew,
        actor
      );
      setEditingAnn(null);
      setAnnTitle('');
      setAnnMessage('');
      setAnnCategory('general');
      setAnnPinned(false);
      setAnnActive(true);
      setBannerSuccess(isNew ? 'Library announcement published.' : 'Announcement updated.');
      await refreshAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not save announcement.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleAddSingleStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStuRoll.trim() || !newStuName.trim()) return;
    const dept = departments.find((d) => d.id === newStuDeptId);
    const existingCodes = new Set(students.map((st) => st.activationCode.toUpperCase()));
    const chosenPin = newStuCustomPin.trim()
      ? newStuCustomPin.trim().toUpperCase()
      : generateUniqueActivationCode(existingCodes, dept?.code || 'RAC');
    setBusyAction(true);
    setBannerError('');
    try {
      const created = await addSingleStudent(
        {
          rollNumber: newStuRoll.trim(),
          fullName: newStuName.trim(),
          departmentId: newStuDeptId,
          departmentName: dept?.name || 'General',
          collegeEmail: newStuEmail.trim(),
          year: newStuYear.trim(),
          activationCode: chosenPin,
          isSampleData: false,
        },
        actor
      );
      setBannerSuccess(`Student ${created.rollNumber} registered in RACLIB (Demo PIN: ${created.activationCode}).`);
      setNewStuRoll('');
      setNewStuName('');
      setNewStuEmail('');
      setNewStuCustomPin('');
      await refreshAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not add student.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleRegenerateStudentCode = async (student: StudentRecord, resetActivation = false) => {
    const existingCodes = new Set(
      students.filter((st) => st.id !== student.id).map((st) => st.activationCode.toUpperCase())
    );
    const deptPrefix = departments.find((d) => d.id === student.departmentId)?.code || 'RAC';
    const nextCode = generateUniqueActivationCode(existingCodes, deptPrefix);
    setBusyAction(true);
    setBannerError('');
    setBannerSuccess('');
    try {
      await updateStudentActivationCode({
        student,
        newCode: nextCode,
        resetActivation,
        actor,
      });
      setConfirmResetStudentId(null);
      setEditingCodeStudentId(null);
      setBannerSuccess(
        resetActivation
          ? `Reset demo login for ${student.rollNumber} and assigned new Demo PIN: ${nextCode}`
          : `Assigned new Demo PIN for ${student.rollNumber}: ${nextCode}`
      );
      await refreshAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not update Demo PIN.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleAssignCustomCode = async (student: StudentRecord) => {
    const clean = customCodeInput.trim().toUpperCase();
    if (!clean) return;
    setBusyAction(true);
    setBannerError('');
    setBannerSuccess('');
    try {
      await updateStudentActivationCode({
        student,
        newCode: clean,
        resetActivation: false,
        actor,
      });
      setEditingCodeStudentId(null);
      setCustomCodeInput('');
      setBannerSuccess(`Updated Demo PIN for ${student.rollNumber} to ${clean}.`);
      await refreshAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not assign Demo PIN.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCopyStudentCredentials = async (student: StudentRecord) => {
    const text = `Roll Number: ${student.rollNumber} | Demo PIN: ${student.activationCode}`;
    try {
      await navigator.clipboard.writeText(text);
      setBannerSuccess(`Copied Demo Login for ${student.rollNumber} (PIN: ${student.activationCode}).`);
    } catch {
      setBannerSuccess(`Demo Login for ${student.rollNumber}: Demo PIN ${student.activationCode}`);
    }
  };

  const handleCsvFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setCsvText(text);
    const parsed = parseStudentCsv(text);
    setCsvPreviewCount(parsed.rows.length);
  };

  const handleCsvImportSubmit = async () => {
    const { rows, errors } = parseStudentCsv(csvText);
    if (errors.length > 0 && rows.length === 0) {
      setBannerError(errors.join(' '));
      return;
    }
    setBusyAction(true);
    setBannerError('');
    try {
      const deptSource = departments.length > 0 ? departments : INITIAL_DEPARTMENTS;
      const imported = await importStudentsFromCsv(rows, deptSource, actor);
      setBannerSuccess(`Imported ${imported} new pre-authorized student records via CSV.${errors.length ? ` (${errors.length} skipped lines)` : ''}`);
      setCsvText('');
      setCsvPreviewCount(null);
      await refreshAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'CSV import failed.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleDownloadSampleCsv = () => {
    const blob = new Blob([SAMPLE_STUDENT_CSV_TEMPLATE], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'raclib_students_template.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleCreateAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminStaffId.trim() || !newAdminName.trim() || !newAdminEmail.trim()) return;
    setBusyAction(true);
    setBannerError('');
    try {
      await createAdminAccount(
        {
          staffId: newAdminStaffId,
          name: newAdminName,
          email: newAdminEmail,
          role: newAdminRole,
        },
        actor
      );
      setBannerSuccess(`Admin account created for ${newAdminName} (${newAdminEmail}). They can now sign in with Google.`);
      setNewAdminStaffId('');
      setNewAdminName('');
      setNewAdminEmail('');
      await refreshAll();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Could not create admin account.');
    } finally {
      setBusyAction(false);
    }
  };

  const navItems: Array<{ id: AdminNavSection; label: string; icon: typeof LayoutDashboard; superOnly?: boolean }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'catalogue', label: 'Book Catalogue', icon: BookOpen },
    { id: 'add_book', label: 'Add Book', icon: BookPlus },
    { id: 'departments', label: 'Manage Departments', icon: Building2 },
    { id: 'racks', label: 'Manage Racks & Shelves', icon: Layers },
    { id: 'issue_book', label: 'Issue Book', icon: ArrowLeftRight },
    { id: 'return_book', label: 'Return Book', icon: CheckCircle2 },
    { id: 'borrowed_books', label: 'Borrowed Books', icon: BookOpen },
    { id: 'overdue_books', label: 'Overdue Books', icon: AlertTriangle },
    { id: 'students', label: 'Student Records & PINs', icon: Users },
    { id: 'announcements', label: 'Announcements', icon: Megaphone },
    { id: 'admin_management', label: 'Admin Management', icon: Shield, superOnly: true },
    { id: 'activity_history', label: 'Activity History', icon: Activity },
  ];

  const visibleNavItems = navItems.filter((item) => !item.superOnly || isSuperAdmin);

  return (
    <div className="min-h-screen bg-[#EDE3D2] text-[#232818] flex flex-col lg:flex-row">
      {/* Sidebar Navigation */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-[#F5EFE4] border-r border-[#B7A78C]/60 flex flex-col transition-transform lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 border-b border-[#B7A78C]/50 flex items-center justify-between gap-3 shrink-0">
          <span className="font-display text-xl font-semibold tracking-wide text-[#343A25] whitespace-nowrap">
            RACLIB
          </span>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-[#5C5142] hover:text-[#343A25]"
            aria-label="Close sidebar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-[#B7A78C]/40 bg-[#D6C8B2]/45">
          <p className="text-xs font-semibold text-[#343A25] truncate">{session.displayName}</p>
          <p className="text-[11px] text-[#5C5142] truncate">
            {isSuperAdmin ? 'Super Admin' : 'Librarian'} · {session.email}
          </p>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'add_book') setEditingBook(null);
                  setSection(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full px-3 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2.5 transition-colors text-left ${
                  active
                    ? 'bg-[#343A25] text-[#EDE3D2]'
                    : 'text-[#5C5142] hover:bg-[#D6C8B2]/60 hover:text-[#343A25]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#B7A78C]/50">
          <button
            type="button"
            onClick={() => void signOut(auth)}
            className="w-full py-2 px-3 text-xs font-medium text-[#343A25] border border-[#B7A78C] rounded-xl hover:bg-[#D6C8B2]/70 transition-colors"
          >
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-[#F5EFE4]/90 backdrop-blur-md border-b border-[#B7A78C]/60 px-4 sm:px-8 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 text-[#343A25] border border-[#B7A78C] rounded-xl"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <h1 className="font-display text-lg sm:text-xl font-semibold text-[#343A25] truncate">
              {visibleNavItems.find((i) => i.id === section)?.label || 'RACLIB Admin'}
            </h1>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setEditingBook(null);
                setSection('add_book');
              }}
              className="px-4 py-2 text-xs font-medium bg-[#343A25] text-[#EDE3D2] rounded-xl hover:bg-[#232818] whitespace-nowrap shrink-0"
            >
              Add Book
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-8 max-w-6xl w-full space-y-6">
          {progressNote && (
            <div className="p-4 rounded-2xl border border-[#B7A78C] bg-[#F5EFE4] text-xs font-medium text-[#343A25]">
              {progressNote}
            </div>
          )}
          {bannerError && (
            <div className="p-4 rounded-2xl border border-[#B87A68] bg-[#F3E2DC] text-xs text-[#6E2A1E] leading-relaxed">
              {bannerError}
            </div>
          )}
          {bannerSuccess && (
            <div className="p-4 rounded-2xl border border-[#B7A78C] bg-[#F5EFE4] text-xs text-[#343A25] leading-relaxed font-medium">
              {bannerSuccess}
            </div>
          )}

          {/* 1. DASHBOARD */}
          {section === 'dashboard' && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 tabular-nums">
                <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-4 shadow-sm">
                  <p className="text-xs text-[#5C5142]">Total Books</p>
                  <p className="font-display text-2xl font-semibold text-[#343A25] mt-1">{books.length}</p>
                </div>
                <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-4 shadow-sm">
                  <p className="text-xs text-[#5C5142]">Available</p>
                  <p className="font-display text-2xl font-semibold text-[#343A25] mt-1">{availableBooks.length}</p>
                </div>
                <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-4 shadow-sm">
                  <p className="text-xs text-[#5C5142]">Borrowed</p>
                  <p className="font-display text-2xl font-semibold text-[#8C5B2D] mt-1">{activeBorrows.length}</p>
                </div>
                <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-4 shadow-sm">
                  <p className="text-xs text-[#5C5142]">Overdue</p>
                  <p className="font-display text-2xl font-semibold text-[#8A3B2B] mt-1">{overdueBorrows.length}</p>
                </div>
                <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-4 shadow-sm">
                  <p className="text-xs text-[#5C5142]">Students</p>
                  <p className="font-display text-2xl font-semibold text-[#343A25] mt-1">{students.length}</p>
                </div>
                <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-4 shadow-sm">
                  <p className="text-xs text-[#5C5142]">Racks / Depts</p>
                  <p className="font-display text-2xl font-semibold text-[#343A25] mt-1">
                    {racks.length} / {departments.length}
                  </p>
                </div>
              </div>

              {/* Sample Data & College Transition Controls */}
              <div className="raclib-glass border border-[#B7A78C]/70 rounded-2xl p-6 space-y-4 shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Database className="w-4 h-4 text-[#343A25]" />
                      <h2 className="font-display text-base font-semibold text-[#343A25]">
                        RACLIB Catalogue &amp; Sample Data Controls
                      </h2>
                    </div>
                    <p className="text-xs text-[#5C5142] leading-relaxed max-w-2xl">
                      Idempotently initialize the <strong>15 official departments</strong>, <strong>50 sample racks</strong>, <strong>300 sample books</strong> (20 per department), and <strong>900 student roll numbers</strong> (2024/2025/2026 batches), or purge sample data for verified college transition.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => void handleSeedSampleData()}
                      className="px-4 py-2.5 text-xs font-medium bg-[#343A25] text-[#EDE3D2] rounded-xl hover:bg-[#232818] disabled:opacity-50 whitespace-nowrap"
                    >
                      {busyAction ? 'Syncing Dataset...' : 'Sync 15 Depts & Full Sample Data'}
                    </button>
                    {isSuperAdmin && hasSampleRecords && (
                      <button
                        type="button"
                        disabled={busyAction}
                        onClick={() => void handleClearSampleData()}
                        className="px-4 py-2.5 text-xs font-medium text-[#6E2A1E] border border-[#B87A68] bg-[#F3E2DC] rounded-xl hover:bg-[#EBD0C7] disabled:opacity-50 whitespace-nowrap"
                      >
                        Clear Sample Data
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Quick Actions & Recent Activity */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-6 space-y-4 shadow-sm">
                  <h3 className="font-display text-base font-semibold text-[#343A25]">Quick Circulation Desk</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setSection('issue_book')}
                      className="p-4 bg-[#EDE3D2]/70 border border-[#B7A78C]/60 rounded-xl text-left hover:border-[#343A25] transition-colors"
                    >
                      <p className="text-sm font-semibold text-[#343A25]">Issue Book</p>
                      <p className="text-xs text-[#5C5142] mt-0.5">Verify roll &amp; loan copy</p>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSection('return_book')}
                      className="p-4 bg-[#EDE3D2]/70 border border-[#B7A78C]/60 rounded-xl text-left hover:border-[#343A25] transition-colors"
                    >
                      <p className="text-sm font-semibold text-[#343A25]">Return Book</p>
                      <p className="text-xs text-[#5C5142] mt-0.5">Record return &amp; restore copy</p>
                    </button>
                  </div>
                </div>

                <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-6 space-y-3 shadow-sm">
                  <h3 className="font-display text-base font-semibold text-[#343A25]">Recent Activity Logs</h3>
                  {logs.length === 0 ? (
                    <p className="text-xs text-[#5C5142]">No administrator activity recorded yet.</p>
                  ) : (
                    <ul className="divide-y divide-[#B7A78C]/40 text-xs">
                      {logs.slice(0, 4).map((l) => (
                        <li key={l.id} className="py-2 flex items-center justify-between gap-3">
                          <span className="text-[#232818] truncate">{l.summary}</span>
                          <span className="text-[#5C5142] shrink-0">{l.actorName}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* 2. BOOK CATALOGUE */}
          {section === 'catalogue' && (
            <div className="space-y-4">
              <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
                <input
                  type="search"
                  value={catalogueQuery}
                  onChange={(e) => {
                    setCatalogueQuery(e.target.value);
                    setCataloguePage(0);
                  }}
                  placeholder="Filter by title, author, Book ID, or department..."
                  className="flex-1 px-3.5 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
                />
                <select
                  aria-label="Filter catalogue by department"
                  value={catalogueDeptFilter}
                  onChange={(e) => {
                    setCatalogueDeptFilter(e.target.value);
                    setCataloguePage(0);
                  }}
                  className="px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl text-[#343A25]"
                >
                  <option value="all">All 15 Departments ({books.length})</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.order}. {d.name}
                    </option>
                  ))}
                </select>
                <div className="flex items-center gap-1 p-1 bg-[#D6C8B2]/60 rounded-xl shrink-0">
                  <button
                    type="button"
                    onClick={() => setCatalogueSortMode('physical')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg ${
                      catalogueSortMode === 'physical' ? 'bg-[#343A25] text-[#EDE3D2]' : 'text-[#5C5142]'
                    }`}
                  >
                    Rack Order
                  </button>
                  <button
                    type="button"
                    onClick={() => setCatalogueSortMode('az')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg ${
                      catalogueSortMode === 'az' ? 'bg-[#343A25] text-[#EDE3D2]' : 'text-[#5C5142]'
                    }`}
                  >
                    A–Z
                  </button>
                </div>
              </div>

              {loading ? (
                <div className="h-48 bg-[#F5EFE4] border border-[#B7A78C]/50 rounded-2xl animate-pulse" />
              ) : displayedCatalogue.length === 0 ? (
                <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-10 text-center space-y-3">
                  <p className="text-sm text-[#5C5142]">No books found in the RACLIB catalogue.</p>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingBook(null);
                      setSection('add_book');
                    }}
                    className="px-4 py-2 text-xs font-medium bg-[#343A25] text-[#EDE3D2] rounded-xl"
                  >
                    Add First Book
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl overflow-x-auto shadow-sm">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#D6C8B2]/50 border-b border-[#B7A78C]/50 text-[#5C5142]">
                        <tr>
                          <th className="py-3 px-4 font-medium">Order</th>
                          <th className="py-3 px-4 font-medium">Book</th>
                          <th className="py-3 px-4 font-medium">Book ID</th>
                          <th className="py-3 px-4 font-medium">Department</th>
                          <th className="py-3 px-4 font-medium">Rack / Shelf</th>
                          <th className="py-3 px-4 font-medium">Copies</th>
                          <th className="py-3 px-4 font-medium text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#B7A78C]/30 tabular-nums">
                        {pagedCatalogue.map((book) => {
                          const total = book.totalCopies ?? 1;
                          const avail = book.availableCopies ?? (book.availability === 'available' ? 1 : 0);
                          return (
                            <tr key={book.id} className="hover:bg-[#EDE3D2]/50">
                              <td className="py-3 px-4 font-mono-code text-[#5C5142]">#{book.physicalOrderIndex}</td>
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-3 min-w-[200px]">
                                  <BookCover title={book.title} coverUrl={book.coverUrl} size="sm" />
                                  <div>
                                    <p className="font-semibold text-[#343A25]">{book.title}</p>
                                    <p className="text-[#5C5142]">
                                      {book.author}
                                      {book.publicationYear ? ` (${book.publicationYear})` : ''}
                                      {book.isSampleData ? ' · SAMPLE' : ''}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-4 font-mono-code text-[#343A25]">{book.bookId}</td>
                              <td className="py-3 px-4 text-[#5C5142]">{book.departmentName}</td>
                              <td className="py-3 px-4 font-mono-code text-[#343A25]">
                                {book.rackId} / {book.shelfNumber}
                              </td>
                              <td className="py-3 px-4 font-medium">
                                <span
                                  className={
                                    book.availability === 'available'
                                      ? 'text-[#343A25]'
                                      : book.availability === 'borrowed'
                                        ? 'text-[#8C5B2D]'
                                        : 'text-[#5C5142]'
                                  }
                                >
                                  {avail}/{total} {book.availability === 'maintenance' ? '(Maint.)' : ''}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingBook(book);
                                    setSection('add_book');
                                  }}
                                  className="text-[#343A25] font-medium hover:underline"
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  disabled={book.availability === 'borrowed' || avail < total}
                                  onClick={() => {
                                    if (window.confirm(`Delete "${book.title}" (${book.bookId})?`)) {
                                      void deleteBook(book, actor).then(refreshAll).catch((err) => {
                                        setBannerError(err instanceof Error ? err.message : 'Delete failed.');
                                      });
                                    }
                                  }}
                                  className="text-[#8A3B2B] font-medium hover:underline disabled:opacity-40"
                                >
                                  Delete
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {displayedCatalogue.length > 50 && (
                    <div className="flex items-center justify-between text-xs text-[#5C5142] px-1">
                      <span>
                        Showing {cataloguePage * 50 + 1}–{Math.min((cataloguePage + 1) * 50, displayedCatalogue.length)} of {displayedCatalogue.length} books
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={cataloguePage === 0}
                          onClick={() => setCataloguePage((p) => Math.max(0, p - 1))}
                          className="px-3 py-1.5 border border-[#B7A78C] rounded-lg disabled:opacity-40"
                        >
                          Previous
                        </button>
                        <button
                          type="button"
                          disabled={(cataloguePage + 1) * 50 >= displayedCatalogue.length}
                          onClick={() => setCataloguePage((p) => p + 1)}
                          className="px-3 py-1.5 border border-[#B7A78C] rounded-lg disabled:opacity-40"
                        >
                          Next
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 3. ADD / EDIT BOOK */}
          {section === 'add_book' && (
            <AdminBookEditor
              departments={departments.length > 0 ? departments : INITIAL_DEPARTMENTS}
              racks={racks}
              nextPhysicalOrder={books.length + 1}
              editingBook={editingBook}
              actor={actor}
              onSaved={async () => {
                setEditingBook(null);
                setBannerSuccess('Book record saved to RACLIB.');
                setSection('catalogue');
                await refreshAll();
              }}
              onCancel={() => {
                setEditingBook(null);
                setSection('catalogue');
              }}
            />
          )}

          {/* 4. MANAGE DEPARTMENTS */}
          {section === 'departments' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl overflow-hidden shadow-sm">
                <div className="p-4 border-b border-[#B7A78C]/50 flex items-center justify-between">
                  <h2 className="font-display text-sm font-semibold text-[#343A25]">
                    RACLIB Departments ({departments.length})
                  </h2>
                </div>
                <div className="divide-y divide-[#B7A78C]/30">
                  {departments.map((d) => (
                    <div key={d.id} className="p-4 flex items-center justify-between gap-4">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#343A25]">
                          {d.order}. {d.name}
                        </p>
                        <p className="text-xs text-[#5C5142]">{d.description}</p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <span className="font-mono-code text-xs text-[#343A25]">{d.code}</span>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingDept(d);
                            setDeptOrder(d.order);
                            setDeptName(d.name);
                            setDeptCode(d.code);
                            setDeptDesc(d.description || '');
                          }}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#343A25] hover:underline"
                        >
                          <Pencil className="w-3 h-3" /> Edit
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <form onSubmit={handleSaveDepartment} className="lg:col-span-5 bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-6 space-y-4 h-fit shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-[#343A25]">
                    {editingDept ? `Edit Department: ${editingDept.code}` : 'Add Department'}
                  </h3>
                  {editingDept && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingDept(null);
                        setDeptName('');
                        setDeptCode('');
                        setDeptDesc('');
                        setDeptOrder(departments.length + 1);
                      }}
                      className="text-xs text-[#5C5142] hover:text-[#343A25]"
                    >
                      Cancel
                    </button>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#343A25] mb-1">Display Order</label>
                  <input
                    type="number"
                    min={1}
                    value={deptOrder}
                    onChange={(e) => setDeptOrder(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#343A25] mb-1">Department Name</label>
                  <input
                    type="text"
                    value={deptName}
                    onChange={(e) => setDeptName(e.target.value)}
                    placeholder="e.g. M.Sc. Physics"
                    className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#343A25] mb-1">Short Code</label>
                  <input
                    type="text"
                    value={deptCode}
                    onChange={(e) => setDeptCode(e.target.value)}
                    placeholder="e.g. PHY"
                    className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl font-mono-code"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#343A25] mb-1">Description</label>
                  <textarea
                    rows={2}
                    value={deptDesc}
                    onChange={(e) => setDeptDesc(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
                  />
                </div>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="w-full py-2.5 text-xs font-medium bg-[#343A25] text-[#EDE3D2] rounded-xl hover:bg-[#232818]"
                >
                  {editingDept ? 'Update Department' : 'Save Department'}
                </button>
              </form>
            </div>
          )}

          {/* 5. MANAGE RACKS AND SHELVES */}
          {section === 'racks' && (
            <div className="space-y-6">
              <div className="p-4 bg-[#F5EFE4] border border-[#B7A78C]/60 rounded-2xl text-xs text-[#5C5142] leading-relaxed">
                <strong className="text-[#343A25]">Rack Naming &amp; Capacity Planning:</strong> Currently displaying {racks.length} racks (4 shelves each: <span className="font-mono-code text-[#343A25]">S1, S2, S3, S4</span>). Naming conventions such as <span className="font-mono-code text-[#343A25]">AIML-R01</span> or <span className="font-mono-code text-[#343A25]">TAM-R01</span> are configurable below.
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-7 bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl overflow-x-auto shadow-sm">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#D6C8B2]/50 border-b border-[#B7A78C]/50 text-[#5C5142]">
                      <tr>
                        <th className="py-3 px-4 font-medium">Rack Code</th>
                        <th className="py-3 px-4 font-medium">Department</th>
                        <th className="py-3 px-4 font-medium">Shelves</th>
                        <th className="py-3 px-4 font-medium">Notes</th>
                        <th className="py-3 px-4 font-medium text-right">Edit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#B7A78C]/30">
                      {racks.map((r) => (
                        <tr key={r.id}>
                          <td className="py-3 px-4 font-mono-code font-semibold text-[#343A25]">{r.rackCode}</td>
                          <td className="py-3 px-4 text-[#232818]">{r.departmentName}</td>
                          <td className="py-3 px-4 font-mono-code text-[#5C5142]">{r.shelves.join(', ')}</td>
                          <td className="py-3 px-4 text-[#5C5142]">
                            {r.notes || (r.isSampleData ? 'DEMO / SAMPLE DATA' : 'Verified')}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingRack(r);
                                setRackCode(r.rackCode);
                                setRackDeptId(r.departmentId);
                                setRackShelvesText(r.shelves.join(', '));
                                setRackNotes(r.notes || '');
                              }}
                              className="inline-flex items-center gap-1 text-[#343A25] font-medium hover:underline"
                            >
                              <Pencil className="w-3 h-3" /> Edit
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <form onSubmit={handleSaveRack} className="lg:col-span-5 bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-6 space-y-4 h-fit shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-semibold text-[#343A25]">
                      {editingRack ? `Edit Rack: ${editingRack.rackCode}` : 'Configure New Rack'}
                    </h3>
                    {editingRack && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRack(null);
                          setRackCode('');
                          setRackShelvesText('S1, S2, S3, S4');
                          setRackNotes('');
                        }}
                        className="text-xs text-[#5C5142] hover:text-[#343A25]"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#343A25] mb-1">Rack Code</label>
                    <input
                      type="text"
                      value={rackCode}
                      onChange={(e) => setRackCode(e.target.value)}
                      placeholder="e.g. AIML-R05"
                      className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl font-mono-code"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#343A25] mb-1">Department</label>
                    <select
                      value={rackDeptId}
                      onChange={(e) => setRackDeptId(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
                    >
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#343A25] mb-1">Shelf IDs (comma-separated)</label>
                    <input
                      type="text"
                      value={rackShelvesText}
                      onChange={(e) => setRackShelvesText(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl font-mono-code"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#343A25] mb-1">Notes</label>
                    <input
                      type="text"
                      value={rackNotes}
                      onChange={(e) => setRackNotes(e.target.value)}
                      placeholder="Location or bay note"
                      className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="w-full py-2.5 text-xs font-medium bg-[#343A25] text-[#EDE3D2] rounded-xl hover:bg-[#232818]"
                  >
                    {editingRack ? 'Update Rack Configuration' : 'Save Rack Configuration'}
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* 6. ISSUE BOOK */}
          {section === 'issue_book' && (
            <form onSubmit={handleIssueSubmit} className="max-w-3xl bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-6 space-y-6 shadow-sm">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#343A25]">Book Circulation — Issue Book</h2>
                <p className="text-xs text-[#5C5142] mt-1">
                  Enforces a maximum of {settings.maxBorrowLimitPerStudent} active borrowed book per student and updates available copies atomically.
                </p>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#343A25] mb-1">
                    1. Enter Student Roll Number
                  </label>
                  <input
                    type="text"
                    value={issueRollInput}
                    onChange={(e) => setIssueRollInput(e.target.value)}
                    placeholder="e.g. CS25-02, N&D25-05, or AI&ML24-01"
                    className="w-full px-3.5 py-2.5 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl font-mono-code uppercase"
                  />
                  {issueRollInput.trim() && (
                    <div className="mt-2 p-3 rounded-xl border border-[#B7A78C]/60 bg-[#EDE3D2]/70 text-xs">
                      {matchedIssueStudent ? (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-semibold text-[#343A25]">
                              {matchedIssueStudent.fullName} ({matchedIssueStudent.rollNumber})
                            </p>
                            <p className="text-[#5C5142]">{matchedIssueStudent.departmentName}</p>
                          </div>
                          <span
                            className={`font-semibold ${
                              matchedIssueStudent.activeBorrowCount >= settings.maxBorrowLimitPerStudent
                                ? 'text-[#8A3B2B]'
                                : 'text-[#343A25]'
                            }`}
                          >
                            Active Borrowed: {matchedIssueStudent.activeBorrowCount} / {settings.maxBorrowLimitPerStudent}
                          </span>
                        </div>
                      ) : (
                        <p className="text-[#8A3B2B]">No student record found matching "{issueRollInput}".</p>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#343A25] mb-1">
                    2. Select Available Book
                  </label>
                  <select
                    value={selectedIssueBookId}
                    onChange={(e) => {
                      setSelectedIssueBookId(e.target.value);
                      const chosen = availableBooks.find((b) => b.id === e.target.value);
                      if (chosen) setConfirmIssueBookId(chosen.bookId);
                    }}
                    className="w-full px-3.5 py-2.5 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
                  >
                    <option value="">-- Choose an available book --</option>
                    {availableBooks.map((b) => (
                      <option key={b.id} value={b.id}>
                        [{b.bookId}] {b.title} — {b.author} ({b.rackId}/{b.shelfNumber} · {b.availableCopies ?? 1}/{b.totalCopies ?? 1} avail)
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#343A25] mb-1">
                    3. Confirm Exact Book ID
                  </label>
                  <input
                    type="text"
                    value={confirmIssueBookId}
                    onChange={(e) => setConfirmIssueBookId(e.target.value)}
                    placeholder="Type or verify Book ID (e.g. BK-CS-001)"
                    className="w-full px-3.5 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl font-mono-code"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#343A25] mb-1">Issue Date</label>
                    <input
                      type="date"
                      value={issueDate}
                      onChange={(e) => {
                        setIssueDate(e.target.value);
                        setIssueDueDate(addDaysIso(e.target.value, issueDuration));
                      }}
                      className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#343A25] mb-1">Borrowing Duration (Days)</label>
                    <input
                      type="number"
                      min={1}
                      max={90}
                      value={issueDuration}
                      onChange={(e) => {
                        const d = Number(e.target.value) || 14;
                        setIssueDuration(d);
                        setIssueDueDate(addDaysIso(issueDate, d));
                      }}
                      className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#343A25] mb-1">Return Due Date</label>
                    <input
                      type="date"
                      value={issueDueDate}
                      onChange={(e) => setIssueDueDate(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl tabular-nums"
                    />
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={
                  busyAction ||
                  !matchedIssueStudent ||
                  matchedIssueStudent.activeBorrowCount >= settings.maxBorrowLimitPerStudent ||
                  !selectedIssueBook
                }
                className="px-5 py-2.5 bg-[#343A25] text-[#EDE3D2] text-sm font-medium rounded-xl hover:bg-[#232818] disabled:opacity-50"
              >
                {busyAction ? 'Confirming Issue...' : 'Confirm & Issue Book'}
              </button>
            </form>
          )}

          {/* 7. RETURN BOOK */}
          {section === 'return_book' && (
            <div className="max-w-3xl bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-6 space-y-6 shadow-sm">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#343A25]">Book Circulation — Return Book</h2>
                <p className="text-xs text-[#5C5142] mt-1">
                  Returning a book restores copy availability immediately, stops reminders, and preserves transaction history.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#343A25] mb-1">Student Roll Number</label>
                  <input
                    type="text"
                    value={returnRollInput}
                    onChange={(e) => setReturnRollInput(e.target.value)}
                    placeholder="e.g. AI&ML24-01"
                    className="w-full px-3.5 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl font-mono-code uppercase"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#343A25] mb-1">Actual Return Date</label>
                  <input
                    type="date"
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className="w-full px-3.5 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl tabular-nums"
                  />
                </div>
              </div>

              {returnRollInput.trim() && (
                <div className="space-y-3">
                  {!matchedReturnStudent ? (
                    <p className="text-xs text-[#8A3B2B]">No student found matching "{returnRollInput}".</p>
                  ) : returnStudentActiveLoans.length === 0 ? (
                    <p className="text-xs text-[#5C5142]">
                      {matchedReturnStudent.fullName} ({matchedReturnStudent.rollNumber}) has no active borrowed books.
                    </p>
                  ) : (
                    returnStudentActiveLoans.map((tx) => (
                      <div
                        key={tx.id}
                        className="p-4 border border-[#B7A78C]/60 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-[#EDE3D2]/70"
                      >
                        <div className="space-y-1">
                          <p className="text-xs font-mono-code text-[#5C5142]">{tx.bookId}</p>
                          <h4 className="font-display text-sm font-semibold text-[#343A25]">{tx.bookTitle}</h4>
                          <p className="text-xs text-[#5C5142] tabular-nums">
                            Issued: {tx.issueDate} · Due: {tx.dueDate}
                            {isTransactionOverdue(tx) && (
                              <span className="text-[#8A3B2B] font-semibold ml-2">Overdue</span>
                            )}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busyAction}
                          onClick={() => void handleReturnBook(tx)}
                          className="px-4 py-2 bg-[#343A25] text-[#EDE3D2] text-xs font-medium rounded-xl hover:bg-[#232818] whitespace-nowrap shrink-0"
                        >
                          Mark as Returned
                        </button>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}

          {/* 8. BORROWED BOOKS & HISTORY */}
          {section === 'borrowed_books' && (
            <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl overflow-x-auto shadow-sm">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#D6C8B2]/50 border-b border-[#B7A78C]/50 text-[#5C5142]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Student Roll</th>
                    <th className="py-3 px-4 font-medium">Book ID &amp; Title</th>
                    <th className="py-3 px-4 font-medium">Issue Date</th>
                    <th className="py-3 px-4 font-medium">Due Date</th>
                    <th className="py-3 px-4 font-medium">Return Date</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium">Issued / Returned By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#B7A78C]/30 tabular-nums">
                  {transactions.map((tx) => {
                    const overdue = isTransactionOverdue(tx);
                    return (
                      <tr key={tx.id}>
                        <td className="py-3 px-4 font-mono-code font-medium text-[#343A25]">
                          {tx.studentRollNumber}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-mono-code text-[#5C5142] mr-1.5">[{tx.bookId}]</span>
                          <span className="font-medium text-[#232818]">{tx.bookTitle}</span>
                        </td>
                        <td className="py-3 px-4 text-[#5C5142]">{tx.issueDate}</td>
                        <td className="py-3 px-4 text-[#5C5142]">{tx.dueDate}</td>
                        <td className="py-3 px-4 text-[#5C5142]">{tx.actualReturnDate || '—'}</td>
                        <td className="py-3 px-4 font-semibold">
                          {tx.status === 'returned' ? (
                            <span className="text-[#343A25]">Returned</span>
                          ) : overdue ? (
                            <span className="text-[#8A3B2B]">Overdue</span>
                          ) : (
                            <span className="text-[#8C5B2D]">Borrowed</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[#5C5142]">
                          <div>Issued: {tx.issuedByAdminEmail}</div>
                          {tx.returnedByAdminEmail && <div>Returned: {tx.returnedByAdminEmail}</div>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* 9. OVERDUE BOOKS */}
          {section === 'overdue_books' && (
            <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl overflow-x-auto shadow-sm">
              {overdueBorrows.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#5C5142]">
                  No overdue books at this time.
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#D6C8B2]/50 border-b border-[#B7A78C]/50 text-[#5C5142]">
                    <tr>
                      <th className="py-3 px-4 font-medium">Student</th>
                      <th className="py-3 px-4 font-medium">Book</th>
                      <th className="py-3 px-4 font-medium">Due Date</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#B7A78C]/30 tabular-nums">
                    {overdueBorrows.map((tx) => (
                      <tr key={tx.id}>
                        <td className="py-3 px-4">
                          <span className="font-mono-code font-semibold text-[#343A25]">{tx.studentRollNumber}</span> · {tx.studentName}
                        </td>
                        <td className="py-3 px-4 font-medium text-[#232818]">
                          [{tx.bookId}] {tx.bookTitle}
                        </td>
                        <td className="py-3 px-4 text-[#8A3B2B] font-medium">{tx.dueDate}</td>
                        <td className="py-3 px-4 text-[#8A3B2B] font-semibold">Overdue</td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => void handleReturnBook(tx)}
                            className="text-[#343A25] font-medium hover:underline"
                          >
                            Mark Returned
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* 10. STUDENT RECORDS & CSV IMPORT */}
          {section === 'students' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <form onSubmit={handleAddSingleStudent} className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-6 space-y-4 shadow-sm">
                  <h3 className="font-display text-sm font-semibold text-[#343A25]">Register Student &amp; Demo PIN</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      value={newStuRoll}
                      onChange={(e) => setNewStuRoll(e.target.value)}
                      placeholder="Roll No (e.g. AI&ML24-21)"
                      className="px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl font-mono-code uppercase"
                    />
                    <input
                      type="text"
                      value={newStuName}
                      onChange={(e) => setNewStuName(e.target.value)}
                      placeholder="Full Name"
                      className="px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <select
                      value={newStuDeptId}
                      onChange={(e) => setNewStuDeptId(e.target.value)}
                      className="px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
                    >
                      {departments.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                    <input
                      type="text"
                      value={newStuYear}
                      onChange={(e) => setNewStuYear(e.target.value)}
                      placeholder="Year (e.g. II Year)"
                      className="px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <input
                      type="email"
                      value={newStuEmail}
                      onChange={(e) => setNewStuEmail(e.target.value)}
                      placeholder="College Email (optional)"
                      className="w-full px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
                    />
                    <input
                      type="text"
                      value={newStuCustomPin}
                      onChange={(e) => setNewStuCustomPin(e.target.value)}
                      placeholder="Custom Demo PIN (optional)"
                      className="w-full px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl font-mono-code uppercase"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="px-4 py-2 text-xs font-medium bg-[#343A25] text-[#EDE3D2] rounded-xl hover:bg-[#232818]"
                  >
                    Register Student &amp; Assign Demo PIN
                  </button>
                </form>

                <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-6 space-y-4 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <FileSpreadsheet className="w-4 h-4 text-[#343A25]" />
                      <h3 className="font-display text-sm font-semibold text-[#343A25]">Bulk CSV Student Import</h3>
                    </div>
                    <button
                      type="button"
                      onClick={handleDownloadSampleCsv}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#343A25] hover:underline"
                    >
                      <Download className="w-3.5 h-3.5" /> Sample CSV
                    </button>
                  </div>
                  <p className="text-xs text-[#5C5142]">
                    Columns: <span className="font-mono-code text-[#343A25]">rollNumber, fullName, department, collegeEmail, year, activationCode</span>
                  </p>
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(e) => void handleCsvFileUpload(e)}
                    className="block w-full text-xs text-[#5C5142] file:mr-3 file:py-1.5 file:px-3 file:rounded-xl file:border file:border-[#B7A78C] file:text-xs file:font-medium file:bg-[#EDE3D2]"
                  />
                  <textarea
                    rows={3}
                    value={csvText}
                    onChange={(e) => {
                      setCsvText(e.target.value);
                      setCsvPreviewCount(parseStudentCsv(e.target.value).rows.length);
                    }}
                    placeholder="Or paste CSV rows here..."
                    className="w-full px-3 py-2 text-xs font-mono-code bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
                  />
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs text-[#5C5142]">
                      {csvPreviewCount !== null ? `${csvPreviewCount} valid rows ready` : ''}
                    </span>
                    <button
                      type="button"
                      disabled={busyAction || !csvText.trim()}
                      onClick={() => void handleCsvImportSubmit()}
                      className="px-4 py-2 text-xs font-medium bg-[#343A25] text-[#EDE3D2] rounded-xl hover:bg-[#232818] disabled:opacity-50"
                    >
                      Import Pre-Authorized Students
                    </button>
                  </div>
                </div>
              </div>

              {/* Student Activation Status KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 tabular-nums">
                <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-4 shadow-sm">
                  <p className="text-xs text-[#5C5142]">Total Registered Students</p>
                  <p className="font-display text-2xl font-semibold text-[#343A25] mt-1">
                    {studentActivationStats.total}
                  </p>
                </div>
                <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-4 shadow-sm">
                  <p className="text-xs text-[#5C5142]">Demo Sign-Ins Completed</p>
                  <p className="font-display text-2xl font-semibold text-[#343A25] mt-1">
                    {studentActivationStats.activated}
                  </p>
                </div>
                <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-4 shadow-sm">
                  <p className="text-xs text-[#5C5142]">Ready for Demo Login</p>
                  <p className="font-display text-2xl font-semibold text-[#8C5B2D] mt-1">
                    {studentActivationStats.pending}
                  </p>
                </div>
              </div>

              {/* Filter bar for 900+ students */}
              <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-4 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center">
                <input
                  type="search"
                  value={studentQuery}
                  onChange={(e) => {
                    setStudentQuery(e.target.value);
                    setStudentPage(0);
                  }}
                  placeholder="Search roll number (e.g. N&D25-05, TAM24-01), name, or Demo PIN..."
                  className="flex-1 px-3.5 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
                />
                <select
                  aria-label="Filter students by department"
                  value={studentDeptFilter}
                  onChange={(e) => {
                    setStudentDeptFilter(e.target.value);
                    setStudentPage(0);
                  }}
                  className="px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl text-[#343A25]"
                >
                  <option value="all">All Departments ({students.length})</option>
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.order}. {d.name}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Filter students by admission year"
                  value={studentYearFilter}
                  onChange={(e) => {
                    setStudentYearFilter(e.target.value);
                    setStudentPage(0);
                  }}
                  className="px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl text-[#343A25]"
                >
                  <option value="all">All Batches</option>
                  <option value="24">Batch 2024 (24)</option>
                  <option value="25">Batch 2025 (25)</option>
                  <option value="26">Batch 2026 (26)</option>
                </select>
                <select
                  aria-label="Filter students by demo login status"
                  value={studentStatusFilter}
                  onChange={(e) => {
                    setStudentStatusFilter(e.target.value as 'all' | 'pending' | 'activated');
                    setStudentPage(0);
                  }}
                  className="px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl text-[#343A25]"
                >
                  <option value="all">All Statuses</option>
                  <option value="pending">Never Logged In</option>
                  <option value="activated">Active Session Claimed</option>
                </select>
              </div>

              <div className="space-y-3">
                <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl overflow-x-auto shadow-sm">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#D6C8B2]/50 border-b border-[#B7A78C]/50 text-[#5C5142]">
                      <tr>
                        <th className="py-3 px-4 font-medium">Roll Number</th>
                        <th className="py-3 px-4 font-medium">Student Name</th>
                        <th className="py-3 px-4 font-medium">Department</th>
                        <th className="py-3 px-4 font-medium">Batch</th>
                        <th className="py-3 px-4 font-medium">Demo PIN (Admin Only)</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-4 font-medium">Borrows</th>
                        <th className="py-3 px-4 font-medium text-right">Demo PIN Controls</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#B7A78C]/30 tabular-nums">
                      {pagedStudents.map((s) => (
                        <tr key={s.id} className="hover:bg-[#EDE3D2]/40">
                          <td className="py-3 px-4 font-mono-code font-semibold text-[#343A25] whitespace-nowrap">
                            {s.rollNumber}
                          </td>
                          <td className="py-3 px-4 text-[#232818]">
                            {s.fullName}
                          </td>
                          <td className="py-3 px-4 text-[#5C5142]">{s.departmentName}</td>
                          <td className="py-3 px-4 font-mono-code text-[#5C5142] whitespace-nowrap">
                            {s.admissionYear ? `20${s.admissionYear}` : s.year || '—'}
                          </td>
                          <td className="py-3 px-4">
                            {editingCodeStudentId === s.id ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="text"
                                  value={customCodeInput}
                                  onChange={(e) => setCustomCodeInput(e.target.value)}
                                  placeholder="NEW-PIN"
                                  className="w-28 px-2 py-1 text-xs font-mono-code uppercase bg-[#EDE3D2] border border-[#343A25] rounded-lg"
                                />
                                <button
                                  type="button"
                                  disabled={busyAction}
                                  onClick={() => void handleAssignCustomCode(s)}
                                  className="px-2 py-1 text-[11px] font-medium bg-[#343A25] text-[#EDE3D2] rounded-lg"
                                >
                                  Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingCodeStudentId(null);
                                    setCustomCodeInput('');
                                  }}
                                  className="px-2 py-1 text-[11px] text-[#5C5142] hover:text-[#343A25]"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="flex items-center gap-2">
                                <span className="font-mono-code font-semibold text-[#343A25]">
                                  {s.activationCode}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleCopyStudentCredentials(s)}
                                  title="Copy Roll Number & Demo PIN"
                                  className="p-1 text-[#5C5142] hover:text-[#343A25]"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-medium whitespace-nowrap">
                            {s.activated ? (
                              <span className="text-[#343A25]">Claimed</span>
                            ) : (
                              <span className="text-[#8C5B2D]">Ready</span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono-code whitespace-nowrap">
                            {s.activeBorrowCount} / {settings.maxBorrowLimitPerStudent}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            {confirmResetStudentId === s.id ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busyAction}
                                  onClick={() => void handleRegenerateStudentCode(s, true)}
                                  className="px-2 py-1 text-[11px] font-medium bg-[#8A3B2B] text-[#EDE3D2] rounded-lg"
                                >
                                  Confirm Reset
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmResetStudentId(null)}
                                  className="px-2 py-1 text-[11px] text-[#5C5142]"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={busyAction}
                                  onClick={() => void handleRegenerateStudentCode(s, false)}
                                  className="inline-flex items-center gap-1 text-[#343A25] font-medium hover:underline"
                                >
                                  <RefreshCw className="w-3 h-3" />
                                  New PIN
                                </button>
                                <button
                                  type="button"
                                  disabled={busyAction}
                                  onClick={() => {
                                    setEditingCodeStudentId(s.id);
                                    setCustomCodeInput(s.activationCode);
                                  }}
                                  className="inline-flex items-center gap-1 text-[#5C5142] font-medium hover:text-[#343A25] hover:underline"
                                >
                                  <KeyRound className="w-3 h-3" />
                                  Set PIN
                                </button>
                                {s.activated && (
                                  <button
                                    type="button"
                                    disabled={busyAction}
                                    onClick={() => setConfirmResetStudentId(s.id)}
                                    className="text-[#8C5B2D] font-medium hover:underline"
                                  >
                                    Reset
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {filteredStudents.length > 50 && (
                  <div className="flex items-center justify-between text-xs text-[#5C5142] px-1">
                    <span>
                      Showing {studentPage * 50 + 1}–{Math.min((studentPage + 1) * 50, filteredStudents.length)} of {filteredStudents.length} students
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={studentPage === 0}
                        onClick={() => setStudentPage((p) => Math.max(0, p - 1))}
                        className="px-3 py-1.5 border border-[#B7A78C] rounded-lg disabled:opacity-40"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={(studentPage + 1) * 50 >= filteredStudents.length}
                        onClick={() => setStudentPage((p) => p + 1)}
                        className="px-3 py-1.5 border border-[#B7A78C] rounded-lg disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 10B. LIBRARY ANNOUNCEMENTS */}
          {section === 'announcements' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 space-y-3">
                {announcements.length === 0 ? (
                  <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-8 text-center text-sm text-[#5C5142]">
                    No library announcements posted yet. Use the form on the right to publish a notice for students.
                  </div>
                ) : (
                  announcements.map((ann) => (
                    <div
                      key={ann.id}
                      className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-5 space-y-2 shadow-sm"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5C5142]">
                        <span className="uppercase tracking-wider font-semibold text-[#343A25]">
                          {ann.pinned ? 'Pinned · ' : ''}{ann.category.replace('_', ' ')} · {ann.active ? 'Visible' : 'Hidden'}
                        </span>
                        {ann.isSampleData && <span>DEMO / SAMPLE DATA</span>}
                      </div>
                      <h3 className="font-display text-base font-semibold text-[#343A25]">{ann.title}</h3>
                      <p className="text-xs text-[#5C5142] leading-relaxed">{ann.message}</p>
                      <div className="pt-2 border-t border-[#B7A78C]/40 flex items-center justify-between text-xs">
                        <span className="text-[#5C5142]">By {ann.createdByName}</span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingAnn(ann);
                              setAnnTitle(ann.title);
                              setAnnMessage(ann.message);
                              setAnnCategory(ann.category);
                              setAnnPinned(ann.pinned);
                              setAnnActive(ann.active);
                            }}
                            className="inline-flex items-center gap-1 text-[#343A25] font-medium hover:underline"
                          >
                            <Pencil className="w-3 h-3" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (window.confirm(`Delete announcement "${ann.title}"?`)) {
                                void deleteAnnouncement(ann, actor).then(refreshAll);
                              }
                            }}
                            className="inline-flex items-center gap-1 text-[#8A3B2B] font-medium hover:underline"
                          >
                            <Trash2 className="w-3 h-3" /> Delete
                          </button>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleSaveAnnouncement} className="lg:col-span-5 bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-6 space-y-4 h-fit shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-sm font-semibold text-[#343A25]">
                    {editingAnn ? 'Edit Announcement' : 'Publish Library Announcement'}
                  </h3>
                  {editingAnn && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAnn(null);
                        setAnnTitle('');
                        setAnnMessage('');
                        setAnnCategory('general');
                        setAnnPinned(false);
                        setAnnActive(true);
                      }}
                      className="text-xs text-[#5C5142] hover:text-[#343A25]"
                    >
                      Cancel
                    </button>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#343A25] mb-1">Notice Title *</label>
                  <input
                    type="text"
                    value={annTitle}
                    onChange={(e) => setAnnTitle(e.target.value)}
                    placeholder="e.g. Exam Week Extended Hours"
                    className="w-full px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#343A25] mb-1">Category</label>
                  <select
                    value={annCategory}
                    onChange={(e) => setAnnCategory(e.target.value as AnnouncementCategory)}
                    className="w-full px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
                  >
                    <option value="general">General Notice</option>
                    <option value="schedule">Library Timings / Schedule</option>
                    <option value="exam">Exam / Reference Desk</option>
                    <option value="new_arrivals">New Book Arrivals</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#343A25] mb-1">Message *</label>
                  <textarea
                    rows={4}
                    value={annMessage}
                    onChange={(e) => setAnnMessage(e.target.value)}
                    placeholder="Share important dates, shelf updates, or reading room notices..."
                    className="w-full px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs text-[#343A25]">
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={annPinned}
                      onChange={(e) => setAnnPinned(e.target.checked)}
                      className="accent-[#343A25]"
                    />
                    Pin to top
                  </label>
                  <label className="inline-flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={annActive}
                      onChange={(e) => setAnnActive(e.target.checked)}
                      className="accent-[#343A25]"
                    />
                    Visible to students
                  </label>
                </div>
                <button
                  type="submit"
                  disabled={busyAction}
                  className="w-full py-2.5 text-xs font-medium bg-[#343A25] text-[#EDE3D2] rounded-xl hover:bg-[#232818]"
                >
                  {editingAnn ? 'Update Announcement' : 'Publish Announcement'}
                </button>
              </form>
            </div>
          )}

          {/* 11. ADMIN MANAGEMENT (SUPER ADMIN ONLY) */}
          {section === 'admin_management' && isSuperAdmin && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <form onSubmit={handleCreateAdmin} className="lg:col-span-5 bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-6 space-y-4 shadow-sm">
                  <h3 className="font-display text-sm font-semibold text-[#343A25]">Create Individual Admin Account</h3>
                  <p className="text-xs text-[#5C5142]">
                    Each librarian gets an individual account tied to their verified Google email so all actions are logged.
                  </p>
                  <input
                    type="text"
                    value={newAdminStaffId}
                    onChange={(e) => setNewAdminStaffId(e.target.value)}
                    placeholder="Staff ID (e.g. ADM-002)"
                    className="w-full px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl font-mono-code"
                  />
                  <input
                    type="text"
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                    placeholder="Administrator Full Name"
                    className="w-full px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
                  />
                  <input
                    type="email"
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="Verified Google Email"
                    className="w-full px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
                  />
                  <select
                    value={newAdminRole}
                    onChange={(e) => setNewAdminRole(e.target.value as 'admin' | 'super_admin')}
                    className="w-full px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
                  >
                    <option value="admin">Admin (Library Staff)</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                  <button
                    type="submit"
                    disabled={busyAction}
                    className="w-full py-2.5 text-xs font-medium bg-[#343A25] text-[#EDE3D2] rounded-xl hover:bg-[#232818]"
                  >
                    Create Admin Account
                  </button>
                </form>

                <div className="lg:col-span-7 bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl p-6 space-y-4 shadow-sm">
                  <h3 className="font-display text-sm font-semibold text-[#343A25]">Circulation &amp; Library Settings</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#343A25] mb-1">
                        Max Books Per Student
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={10}
                        value={settings.maxBorrowLimitPerStudent}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, maxBorrowLimitPerStudent: Number(e.target.value) || 1 }))
                        }
                        className="w-full px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#343A25] mb-1">
                        Default Loan Duration (Days)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={90}
                        value={settings.defaultLoanDays}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, defaultLoanDays: Number(e.target.value) || 14 }))
                        }
                        className="w-full px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl tabular-nums"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-medium text-[#343A25] mb-1">
                        Rack Naming Convention
                      </label>
                      <input
                        type="text"
                        value={settings.rackNamingPattern}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, rackNamingPattern: e.target.value }))
                        }
                        className="w-full px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#343A25] mb-1">
                        Estimated Total Racks
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={settings.estimatedTotalRacks}
                        onChange={(e) =>
                          setSettings((s) => ({ ...s, estimatedTotalRacks: Number(e.target.value) || 50 }))
                        }
                        className="w-full px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl tabular-nums"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => {
                      void updateLibrarySettings(
                        {
                          id: 'config',
                          maxBorrowLimitPerStudent: settings.maxBorrowLimitPerStudent,
                          defaultLoanDays: settings.defaultLoanDays,
                          rackNamingPattern: settings.rackNamingPattern,
                          shelvesPerRack: settings.shelvesPerRack,
                          estimatedTotalRacks: settings.estimatedTotalRacks,
                        },
                        actor
                      ).then(() => setBannerSuccess('RACLIB circulation rules updated.'));
                    }}
                    className="px-4 py-2 text-xs font-medium bg-[#343A25] text-[#EDE3D2] rounded-xl hover:bg-[#232818]"
                  >
                    Save Settings
                  </button>
                </div>
              </div>

              <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl overflow-x-auto shadow-sm">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#D6C8B2]/50 border-b border-[#B7A78C]/50 text-[#5C5142]">
                    <tr>
                      <th className="py-3 px-4 font-medium">Staff ID</th>
                      <th className="py-3 px-4 font-medium">Name</th>
                      <th className="py-3 px-4 font-medium">Email</th>
                      <th className="py-3 px-4 font-medium">Role</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Access Control</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#B7A78C]/30">
                    {adminDirectory.map((entry) => (
                      <tr key={entry.id}>
                        <td className="py-3 px-4 font-mono-code font-medium text-[#343A25]">{entry.staffId}</td>
                        <td className="py-3 px-4 text-[#232818]">{entry.name}</td>
                        <td className="py-3 px-4 text-[#5C5142]">{entry.email}</td>
                        <td className="py-3 px-4 text-[#5C5142]">{entry.role === 'super_admin' ? 'Super Admin' : 'Admin'}</td>
                        <td className="py-3 px-4 font-semibold">
                          <span className={entry.status === 'active' ? 'text-[#343A25]' : 'text-[#8A3B2B]'}>
                            {entry.status === 'active' ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-3">
                          {entry.status === 'active' ? (
                            <button
                              type="button"
                              onClick={() => {
                                if (window.confirm(`Disable admin access for ${entry.name}?`)) {
                                  void toggleAdminAccountStatus(entry, 'disabled', actor).then(refreshAll);
                                }
                              }}
                              className="text-[#8A3B2B] font-medium hover:underline"
                            >
                              Disable
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                void toggleAdminAccountStatus(entry, 'active', actor).then(refreshAll)
                              }
                              className="text-[#343A25] font-medium hover:underline"
                            >
                              Reactivate
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Reset Google UID binding for ${entry.name} (${entry.email}) so they can recover sign-in?`
                                )
                              ) {
                                void recoverAdminDirectoryUid(entry, actor).then(() => {
                                  setBannerSuccess(`Recovered admin binding for ${entry.email}. They can sign in with Google now.`);
                                  return refreshAll();
                                });
                              }
                            }}
                            className="inline-flex items-center gap-1 text-[#5C5142] font-medium hover:text-[#343A25] hover:underline"
                          >
                            <RotateCcw className="w-3 h-3" />
                            Recover UID
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 12. ACTIVITY HISTORY */}
          {section === 'activity_history' && (
            <div className="bg-[#F5EFE4]/90 border border-[#B7A78C]/60 rounded-2xl overflow-x-auto shadow-sm">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#D6C8B2]/50 border-b border-[#B7A78C]/50 text-[#5C5142]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Administrator</th>
                    <th className="py-3 px-4 font-medium">Role</th>
                    <th className="py-3 px-4 font-medium">Action</th>
                    <th className="py-3 px-4 font-medium">Target</th>
                    <th className="py-3 px-4 font-medium">Summary</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#B7A78C]/30">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-3 px-4 text-[#232818]">
                        <div className="font-medium">{l.actorName}</div>
                        <div className="text-[#5C5142]">{l.actorEmail}</div>
                      </td>
                      <td className="py-3 px-4 text-[#5C5142]">{l.actorRole}</td>
                      <td className="py-3 px-4 font-mono-code text-[#343A25]">{l.action}</td>
                      <td className="py-3 px-4 font-mono-code text-[#5C5142]">{l.targetId}</td>
                      <td className="py-3 px-4 text-[#232818]">{l.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
