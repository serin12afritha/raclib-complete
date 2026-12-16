import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  signInAnonymously,
  signOut,
  type User,
} from 'firebase/auth';
import {
  addDaysIso,
  BOOTSTRAPPED_SUPER_ADMIN_EMAIL,
  computeSha256Hex,
  GENERATED_COVERS,
  INITIAL_DEPARTMENTS,
  normalizeRollNumber,
  todayIsoDate,
  toFirestoreSafeId,
} from './constants';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  generate300SampleBooks,
  generate50SampleRacks,
  generate900SampleStudents,
} from './sampleCatalogData';
import type {
  AdminActivityLog,
  AdminDirectoryEntry,
  AdminSessionRecord,
  Announcement,
  AppNotification,
  Book,
  BorrowTransaction,
  Department,
  LibrarySettings,
  Rack,
  StudentRecord,
  StudentRollIndex,
  UserProfile,
} from '../types';

export interface AuthSessionState {
  firebaseUser: User;
  role: 'super_admin' | 'admin' | 'student' | 'unclaimed_student' | 'disabled_admin';
  displayName: string;
  email: string;
  adminRecord?: AdminSessionRecord;
  studentRecord?: StudentRecord;
  userProfile?: UserProfile;
}

export async function logAdminActivity(params: {
  actorUid: string;
  actorEmail: string;
  actorName: string;
  actorRole: 'admin' | 'super_admin';
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
}): Promise<void> {
  const id = `LOG_${Date.now()}_${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const path = `admin_activity_logs/${id}`;
  try {
    await setDoc(doc(db, 'admin_activity_logs', id), {
      id,
      actorUid: params.actorUid,
      actorEmail: params.actorEmail,
      actorName: params.actorName,
      actorRole: params.actorRole,
      action: params.action,
      targetType: params.targetType,
      targetId: params.targetId,
      summary: params.summary.slice(0, 400),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

let pendingStudentAuthPromise: Promise<unknown> | null = null;

async function runWithPendingStudentAuth<T>(fn: () => Promise<T>): Promise<T> {
  const op = fn();
  pendingStudentAuthPromise = op.catch(() => undefined);
  try {
    return await op;
  } finally {
    pendingStudentAuthPromise = null;
  }
}

export async function resolveUserSession(user: User): Promise<AuthSessionState> {
  if (pendingStudentAuthPromise) {
    await pendingStudentAuthPromise;
  }

  const email = (user.email || '').toLowerCase();
  const uid = user.uid;

  // 1. Check if bootstrapped Super Admin (requires verified Google email)
  if (email === BOOTSTRAPPED_SUPER_ADMIN_EMAIL && user.emailVerified) {
    const adminRef = doc(db, 'admins', uid);
    let adminSnap;
    try {
      adminSnap = await getDoc(adminRef);
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `admins/${uid}`);
    }

    if (!adminSnap.exists()) {
      const batch = writeBatch(db);
      const record: Record<string, unknown> = {
        uid,
        adminRecordId: 'SUPER_ADMIN_PRIMARY',
        email,
        name: user.displayName || 'Super Admin',
        role: 'super_admin',
        status: 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(adminRef, record);
      batch.set(doc(db, 'users', uid), {
        uid,
        role: 'super_admin',
        email,
        displayName: user.displayName || 'Super Admin',
        adminRecordId: 'SUPER_ADMIN_PRIMARY',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `admins/${uid}`);
      }
    }

    return {
      firebaseUser: user,
      role: 'super_admin',
      displayName: user.displayName || 'Super Admin',
      email,
      adminRecord: {
        uid,
        adminRecordId: 'SUPER_ADMIN_PRIMARY',
        email,
        name: user.displayName || 'Super Admin',
        role: 'super_admin',
        status: 'active',
      },
    };
  }

  // 2. Check existing admins/{uid} (only for verified Google sign-in users)
  if (user.emailVerified) {
    try {
      const adminSnap = await getDoc(doc(db, 'admins', uid));
      if (adminSnap.exists()) {
        const adminData = adminSnap.data() as AdminSessionRecord;
        if (adminData.status === 'disabled') {
          return {
            firebaseUser: user,
            role: 'disabled_admin',
            displayName: adminData.name,
            email,
            adminRecord: adminData,
          };
        }
        return {
          firebaseUser: user,
          role: adminData.role,
          displayName: adminData.name,
          email,
          adminRecord: adminData,
        };
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `admins/${uid}`);
    }
  }

  // 3. Check if user is an invited admin in admin_directory matching verified email
  if (email && user.emailVerified) {
    try {
      const inviteQ = query(collection(db, 'admin_directory'), where('email', '==', email), limit(1));
      const inviteSnap = await getDocs(inviteQ);
      if (!inviteSnap.empty) {
        const invite = inviteSnap.docs[0].data() as AdminDirectoryEntry;
        if (invite.status === 'disabled') {
          return {
            firebaseUser: user,
            role: 'disabled_admin',
            displayName: invite.name,
            email,
          };
        }
        const batch = writeBatch(db);
        const sessionDoc: Record<string, unknown> = {
          uid,
          adminRecordId: invite.id,
          email,
          name: invite.name,
          role: invite.role,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        batch.set(doc(db, 'admins', uid), sessionDoc);
        batch.update(doc(db, 'admin_directory', invite.id), {
          uid,
          updatedAt: serverTimestamp(),
        });
        batch.set(doc(db, 'users', uid), {
          uid,
          role: invite.role,
          email,
          displayName: invite.name,
          adminRecordId: invite.id,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        await batch.commit();

        return {
          firebaseUser: user,
          role: invite.role,
          displayName: invite.name,
          email,
          adminRecord: {
            uid,
            adminRecordId: invite.id,
            email,
            name: invite.name,
            role: invite.role,
            status: 'active',
          },
        };
      }
    } catch (err) {
      if (err instanceof Error && err.message.includes('permission')) {
        handleFirestoreError(err, OperationType.LIST, 'admin_directory');
      }
    }
  }

  // 4. Check users/{uid} for verified student Demo PIN session (no email verification required)
  try {
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      const profile = userSnap.data() as UserProfile;
      if (profile.role === 'student' && profile.studentDocId) {
        const stuSnap = await getDoc(doc(db, 'students', profile.studentDocId));
        if (stuSnap.exists()) {
          const stu = stuSnap.data() as StudentRecord;
          if (stu.activated && stu.uid === uid && stu.id === profile.studentDocId) {
            return {
              firebaseUser: user,
              role: 'student',
              displayName: stu.fullName,
              email: stu.collegeEmail || '',
              studentRecord: stu,
              userProfile: profile,
            };
          }
        }
      }
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  // 5. Fallback: check students where uid == request.auth.uid (and self-heal users/{uid} if missing)
  try {
    const stuByUidQ = query(collection(db, 'students'), where('uid', '==', uid), limit(1));
    const stuByUidSnap = await getDocs(stuByUidQ);
    if (!stuByUidSnap.empty) {
      const stu = stuByUidSnap.docs[0].data() as StudentRecord;
      if (stu.activated && stu.uid === uid) {
        await upsertStudentUserProfile({
          uid,
          email: email || stu.authEmail || stu.collegeEmail || '',
          student: stu,
        });
        return {
          firebaseUser: user,
          role: 'student',
          displayName: stu.fullName,
          email,
          studentRecord: stu,
        };
      }
    }
  } catch {
    // Expected if no matching student doc exists yet
  }

  // 6. Signed-in user has not yet claimed a student roll number
  return {
    firebaseUser: user,
    role: 'unclaimed_student',
    displayName: user.displayName || 'Student',
    email,
  };
}

// -----------------------------------------------------------------------------
// Student Roll-Number Lookup, First-Time Activation & Existing Student Login
// -----------------------------------------------------------------------------
export interface DirectorySeedStatus {
  id: string;
  studentsSeeded: boolean;
  studentCount: number;
  departmentsSeeded: boolean;
  updatedBy: string;
}

export async function getDirectorySeedStatus(): Promise<DirectorySeedStatus | null> {
  try {
    const snap = await getDoc(doc(db, 'system_meta', 'seed_status'));
    if (!snap.exists()) return null;
    return snap.data() as DirectorySeedStatus;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'system_meta/seed_status');
  }
}

export async function lookupStudentRollIndex(rollNumber: string): Promise<StudentRollIndex | null> {
  const normalized = normalizeRollNumber(rollNumber);
  if (!normalized) return null;
  const docId = toFirestoreSafeId(normalized);
  if (docId.length < 2 || docId.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(docId)) {
    return null;
  }
  try {
    const snap = await getDoc(doc(db, 'student_roll_index', docId));
    if (!snap.exists()) {
      return null;
    }
    return snap.data() as StudentRollIndex;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `student_roll_index/${docId}`);
  }
}

async function resolveRollIndexOrExplain(rollNumber: string): Promise<StudentRollIndex> {
  const normalized = normalizeRollNumber(rollNumber);
  if (!normalized) {
    throw new Error('Please enter your college roll number.');
  }
  const indexRecord = await lookupStudentRollIndex(normalized);
  if (indexRecord) {
    return indexRecord;
  }

  // Distinguish unseeded database from a genuine missing roll number
  const seedStatus = await getDirectorySeedStatus();
  if (!seedStatus || !seedStatus.studentsSeeded || seedStatus.studentCount === 0) {
    throw new Error(
      'Student directory has not been initialized in Firestore yet (0 student records seeded). Please sign in once as Admin / Super Admin to seed the 900 sample student records.'
    );
  }
  throw new Error(`Roll number "${normalized}" not found. Check your roll number or contact the librarian.`);
}

async function upsertStudentUserProfile(params: {
  uid: string;
  email: string;
  student: StudentRecord;
}): Promise<void> {
  const userRef = doc(db, 'users', params.uid);
  try {
    const existingSnap = await getDoc(userRef);
    if (existingSnap.exists()) {
      await updateDoc(userRef, {
        email: params.email,
        displayName: params.student.fullName,
        studentDocId: params.student.id,
        rollNumber: params.student.rollNumber,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(userRef, {
        uid: params.uid,
        role: 'student',
        email: params.email,
        displayName: params.student.fullName,
        studentDocId: params.student.id,
        rollNumber: params.student.rollNumber,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${params.uid}`);
  }
}

export async function loginStudentWithDemoPin(params: {
  rollNumber: string;
  demoPin: string;
}): Promise<StudentRecord> {
  return runWithPendingStudentAuth(async () => {
    const normalized = normalizeRollNumber(params.rollNumber);
    const cleanPin = params.demoPin.trim().toUpperCase();

    if (!normalized) {
      throw new Error('Please enter your College Roll Number.');
    }
    if (!cleanPin || cleanPin.length < 4) {
      throw new Error('Please enter your Demo PIN (at least 4 characters, e.g. AIML-4821).');
    }

    const indexRecord = await resolveRollIndexOrExplain(normalized);
    const studentDocId = indexRecord.id;

    // Ensure a clean Anonymous Firebase Auth session without email or Google sign-in
    if (auth.currentUser) {
      await signOut(auth).catch(() => undefined);
    }

    let credUser: User;
    try {
      const cred = await signInAnonymously(auth);
      credUser = cred.user;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes('operation-not-allowed') ||
        msg.includes('admin-restricted-operation') ||
        msg.includes('ADMIN_ONLY_OPERATION')
      ) {
        throw new Error(
          'Student Demo PIN login requires enabling Anonymous Sign-In once in Firebase Console (Authentication → Sign-in method → Anonymous → Enable).'
        );
      }
      throw new Error(msg);
    }

    const sessionProof = await computeSha256Hex(`${cleanPin}:${credUser.uid}`);
    const studentRef = doc(db, 'students', studentDocId);
    const indexRef = doc(db, 'student_roll_index', studentDocId);
    const userRef = doc(db, 'users', credUser.uid);

    const batch = writeBatch(db);
    const studentPatch: Record<string, unknown> = {
      activated: true,
      uid: credUser.uid,
      sessionProof,
      activationCode: cleanPin,
      updatedAt: serverTimestamp(),
    };
    if (!indexRecord.activated) {
      studentPatch.activatedAt = serverTimestamp();
      batch.update(indexRef, {
        activated: true,
        updatedAt: serverTimestamp(),
      });
    }
    batch.update(studentRef, studentPatch);
    batch.set(userRef, {
      uid: credUser.uid,
      role: 'student',
      email: '',
      displayName: normalized,
      studentDocId,
      rollNumber: normalized,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
    } catch (err) {
      await signOut(auth).catch(() => undefined);
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('permission') || msg.includes('PERMISSION_DENIED')) {
        throw new Error(
          `Invalid Demo PIN for ${normalized}. Check your PIN, try a sample account from Demo Accounts, or ask a librarian to reset your PIN.`
        );
      }
      handleFirestoreError(err, OperationType.UPDATE, `students/${studentDocId}`);
    }

    let stuSnap;
    try {
      stuSnap = await getDoc(studentRef);
    } catch (err) {
      await signOut(auth).catch(() => undefined);
      handleFirestoreError(err, OperationType.GET, `students/${studentDocId}`);
    }
    if (!stuSnap.exists()) {
      await signOut(auth).catch(() => undefined);
      throw new Error('Student profile record could not be loaded.');
    }
    const stuData = stuSnap.data() as StudentRecord;

    await upsertStudentUserProfile({
      uid: credUser.uid,
      email: stuData.collegeEmail || '',
      student: stuData,
    });

    return stuData;
  });
}

export async function updateOwnStudentDemoPin(params: {
  student: StudentRecord;
  currentPin: string;
  newPin: string;
}): Promise<string> {
  const currentUpper = params.currentPin.trim().toUpperCase();
  const nextUpper = params.newPin.trim().toUpperCase();
  if (currentUpper !== params.student.activationCode.trim().toUpperCase()) {
    throw new Error('Current Demo PIN does not match your active PIN.');
  }
  if (!/^[A-Z0-9_-]{4,32}$/.test(nextUpper)) {
    throw new Error('New Demo PIN must be 4–32 letters, numbers, underscores, or hyphens.');
  }
  const activeUid = auth.currentUser?.uid || params.student.uid;
  if (!activeUid) {
    throw new Error('Active session missing. Please sign in again.');
  }
  const newProof = await computeSha256Hex(`${nextUpper}:${activeUid}`);
  try {
    await updateDoc(doc(db, 'students', params.student.id), {
      activationCode: nextUpper,
      sessionProof: newProof,
      updatedAt: serverTimestamp(),
    });
    return nextUpper;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `students/${params.student.id}`);
  }
}

// -----------------------------------------------------------------------------
// Read Queries (Bounded & Authenticated)
// -----------------------------------------------------------------------------
export async function fetchDepartments(): Promise<Department[]> {
  try {
    const q = query(collection(db, 'departments'), orderBy('order', 'asc'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Department);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'departments');
  }
}

export async function fetchRacks(): Promise<Rack[]> {
  try {
    const q = query(collection(db, 'racks'), orderBy('rackCode', 'asc'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Rack);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'racks');
  }
}

export async function fetchBooks(): Promise<Book[]> {
  try {
    const q = query(collection(db, 'books'), orderBy('physicalOrderIndex', 'asc'), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Book);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'books');
  }
}

export async function fetchLibrarySettings(): Promise<LibrarySettings> {
  try {
    const snap = await getDoc(doc(db, 'library_settings', 'config'));
    if (snap.exists()) {
      return snap.data() as LibrarySettings;
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'library_settings/config');
  }
  return {
    id: 'config',
    maxBorrowLimitPerStudent: 1,
    defaultLoanDays: 14,
    rackNamingPattern: 'DEPT-R01 (Configurable)',
    shelvesPerRack: 4,
    estimatedTotalRacks: 50,
    updatedBy: 'system',
  };
}

export async function fetchStudentTransactions(studentDocId: string): Promise<BorrowTransaction[]> {
  try {
    const q = query(
      collection(db, 'borrow_transactions'),
      where('studentDocId', '==', studentDocId),
      limit(100)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as BorrowTransaction);
    return items.sort((a, b) => (b.issueDate || '').localeCompare(a.issueDate || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'borrow_transactions');
  }
}

export async function fetchStudentNotifications(studentDocId: string): Promise<AppNotification[]> {
  try {
    const q = query(
      collection(db, 'notifications'),
      where('studentDocId', '==', studentDocId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AppNotification);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'notifications');
  }
}

export async function markNotificationRead(notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'notifications', notifId), {
      read: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `notifications/${notifId}`);
  }
}

export async function fetchAllBorrowTransactions(): Promise<BorrowTransaction[]> {
  try {
    const q = query(collection(db, 'borrow_transactions'), limit(300));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as BorrowTransaction);
    return items.sort((a, b) => (b.issueDate || '').localeCompare(a.issueDate || ''));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'borrow_transactions');
  }
}

export async function fetchAllStudents(): Promise<StudentRecord[]> {
  try {
    const q = query(collection(db, 'students'), limit(2500));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as StudentRecord);
    return items.sort((a, b) => a.rollNumber.localeCompare(b.rollNumber));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'students');
  }
}

export async function fetchAdminDirectory(): Promise<AdminDirectoryEntry[]> {
  try {
    const q = query(collection(db, 'admin_directory'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AdminDirectoryEntry);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin_directory');
  }
}

export async function fetchAdminActivityLogs(): Promise<AdminActivityLog[]> {
  try {
    const q = query(collection(db, 'admin_activity_logs'), limit(150));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as AdminActivityLog);
    return items.sort((a, b) => {
      const aSec = a.createdAt?.seconds ?? 0;
      const bSec = b.createdAt?.seconds ?? 0;
      return bSec - aSec;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin_activity_logs');
  }
}

export async function fetchAnnouncements(): Promise<Announcement[]> {
  try {
    const q = query(collection(db, 'announcements'), limit(50));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as Announcement);
    return items.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      const aSec = a.createdAt?.seconds ?? 0;
      const bSec = b.createdAt?.seconds ?? 0;
      return bSec - aSec;
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'announcements');
  }
}

export async function saveAnnouncement(
  announcement: Omit<Announcement, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
  actor: { uid: string; email: string; name: string; role: 'admin' | 'super_admin' }
): Promise<void> {
  const ref = doc(db, 'announcements', announcement.id);
  try {
    if (isNew) {
      await setDoc(ref, {
        ...announcement,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: announcement.title,
        message: announcement.message,
        category: announcement.category,
        pinned: announcement.pinned,
        active: announcement.active,
        createdByName: announcement.createdByName,
        createdByEmail: announcement.createdByEmail,
        isSampleData: announcement.isSampleData,
        updatedAt: serverTimestamp(),
      });
    }
    await logAdminActivity({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorName: actor.name,
      actorRole: actor.role,
      action: isNew ? 'CREATE_ANNOUNCEMENT' : 'UPDATE_ANNOUNCEMENT',
      targetType: 'announcement',
      targetId: announcement.id,
      summary: `${isNew ? 'Posted' : 'Updated'} notice "${announcement.title}"`,
    });
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `announcements/${announcement.id}`);
  }
}

export async function deleteAnnouncement(
  announcement: Announcement,
  actor: { uid: string; email: string; name: string; role: 'admin' | 'super_admin' }
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'announcements', announcement.id));
    await logAdminActivity({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'DELETE_ANNOUNCEMENT',
      targetType: 'announcement',
      targetId: announcement.id,
      summary: `Removed announcement "${announcement.title}"`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `announcements/${announcement.id}`);
  }
}

// -----------------------------------------------------------------------------
// Admin Mutations: Catalogue, Departments, Racks, Circulation
// -----------------------------------------------------------------------------
export async function saveDepartment(
  dept: Omit<Department, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
  actor: { uid: string; email: string; name: string; role: 'admin' | 'super_admin' }
): Promise<void> {
  const ref = doc(db, 'departments', dept.id);
  try {
    if (isNew) {
      await setDoc(ref, {
        ...dept,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        name: dept.name,
        code: dept.code,
        order: dept.order,
        description: dept.description || '',
        imageUrl: dept.imageUrl || '',
        isSampleData: dept.isSampleData,
        updatedAt: serverTimestamp(),
      });
    }
    await logAdminActivity({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorName: actor.name,
      actorRole: actor.role,
      action: isNew ? 'CREATE_DEPARTMENT' : 'UPDATE_DEPARTMENT',
      targetType: 'department',
      targetId: dept.id,
      summary: `${isNew ? 'Added' : 'Updated'} department ${dept.name} (${dept.code})`,
    });
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `departments/${dept.id}`);
  }
}

export async function saveRack(
  rack: Omit<Rack, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
  actor: { uid: string; email: string; name: string; role: 'admin' | 'super_admin' }
): Promise<void> {
  const ref = doc(db, 'racks', rack.id);
  try {
    if (isNew) {
      await setDoc(ref, {
        ...rack,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        rackCode: rack.rackCode,
        departmentId: rack.departmentId,
        departmentName: rack.departmentName,
        shelfCount: rack.shelfCount,
        shelves: rack.shelves,
        notes: rack.notes || '',
        isSampleData: rack.isSampleData,
        updatedAt: serverTimestamp(),
      });
    }
    await logAdminActivity({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorName: actor.name,
      actorRole: actor.role,
      action: isNew ? 'CREATE_RACK' : 'UPDATE_RACK',
      targetType: 'rack',
      targetId: rack.id,
      summary: `${isNew ? 'Configured' : 'Updated'} rack ${rack.rackCode} (${rack.shelves.join(', ')})`,
    });
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `racks/${rack.id}`);
  }
}

export async function saveBook(
  book: Omit<Book, 'createdAt' | 'updatedAt'>,
  isNew: boolean,
  actor: { uid: string; email: string; name: string; role: 'admin' | 'super_admin' }
): Promise<void> {
  const ref = doc(db, 'books', book.id);
  const totalCopies = Math.max(0, Math.floor(book.totalCopies ?? 1));
  const availableCopies = Math.max(0, Math.min(totalCopies, Math.floor(book.availableCopies ?? totalCopies)));
  const derivedAvailability =
    book.availability === 'maintenance'
      ? 'maintenance'
      : availableCopies > 0
        ? 'available'
        : 'borrowed';

  try {
    if (isNew) {
      await setDoc(ref, {
        ...book,
        totalCopies,
        availableCopies,
        availability: derivedAvailability,
        updatedByAdminEmail: actor.email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        bookId: book.bookId,
        title: book.title,
        author: book.author,
        description: book.description || '',
        departmentId: book.departmentId,
        departmentName: book.departmentName,
        rackId: book.rackId,
        shelfNumber: book.shelfNumber,
        physicalOrderIndex: book.physicalOrderIndex,
        edition: book.edition || '',
        publisher: book.publisher || '',
        publicationYear: book.publicationYear || '',
        isbn: book.isbn || '',
        subject: book.subject || '',
        totalCopies,
        availableCopies,
        coverUrl: book.coverUrl || '',
        coverStatus: book.coverStatus,
        availability: derivedAvailability,
        isSampleData: book.isSampleData,
        updatedByAdminEmail: actor.email,
        updatedAt: serverTimestamp(),
      });
    }
    await logAdminActivity({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorName: actor.name,
      actorRole: actor.role,
      action: isNew ? 'ADD_BOOK' : 'EDIT_BOOK',
      targetType: 'book',
      targetId: book.id,
      summary: `${isNew ? 'Added' : 'Updated'} book "${book.title}" [${book.bookId}] at ${book.rackId}/${book.shelfNumber} (${availableCopies}/${totalCopies} copies)`,
    });
  } catch (err) {
    handleFirestoreError(err, isNew ? OperationType.CREATE : OperationType.UPDATE, `books/${book.id}`);
  }
}

export async function deleteBook(
  book: Book,
  actor: { uid: string; email: string; name: string; role: 'admin' | 'super_admin' }
): Promise<void> {
  if (book.availability === 'borrowed' || (book.totalCopies > 0 && book.availableCopies < book.totalCopies)) {
    throw new Error('Cannot delete a book with active borrowed copies. Return all copies first.');
  }
  try {
    await deleteDoc(doc(db, 'books', book.id));
    await logAdminActivity({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'DELETE_BOOK',
      targetType: 'book',
      targetId: book.id,
      summary: `Removed book "${book.title}" [${book.bookId}] from catalogue`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `books/${book.id}`);
  }
}

// Atomic Book Issue Transaction (Tracks copy counts & enforces borrowing limit)
export async function issueBookTransaction(params: {
  bookDocId: string;
  studentDocId: string;
  issueDate: string;
  durationDays: number;
  dueDate: string;
  actor: { uid: string; email: string; name: string; role: 'admin' | 'super_admin' };
}): Promise<string> {
  const txId = `TX_${Date.now()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const notifId = `NOTIF_${Date.now()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;

  const bookRef = doc(db, 'books', params.bookDocId);
  const studentRef = doc(db, 'students', params.studentDocId);
  const settingsRef = doc(db, 'library_settings', 'config');
  const txRef = doc(db, 'borrow_transactions', txId);
  const notifRef = doc(db, 'notifications', notifId);

  try {
    await runTransaction(db, async (transaction) => {
      const [bookSnap, studentSnap, settingsSnap] = await Promise.all([
        transaction.get(bookRef),
        transaction.get(studentRef),
        transaction.get(settingsRef),
      ]);

      if (!bookSnap.exists()) {
        throw new Error('Selected book no longer exists in the catalogue.');
      }
      if (!studentSnap.exists()) {
        throw new Error('Selected student record does not exist.');
      }

      const book = bookSnap.data() as Book;
      const student = studentSnap.data() as StudentRecord;
      const maxLimit = settingsSnap.exists()
        ? (settingsSnap.data() as LibrarySettings).maxBorrowLimitPerStudent
        : 1;

      const currentAvail = typeof book.availableCopies === 'number' ? book.availableCopies : (book.availability === 'available' ? 1 : 0);
      if (book.availability === 'maintenance' || currentAvail <= 0) {
        throw new Error(`Book "${book.title}" [${book.bookId}] has no available copies right now.`);
      }

      if (student.activeBorrowCount >= maxLimit) {
        throw new Error(
          `Borrowing limit reached: ${student.fullName} (${student.rollNumber}) already has ${student.activeBorrowCount} active borrowed book (maximum allowed: ${maxLimit}).`
        );
      }

      const nextAvailableCopies = Math.max(0, currentAvail - 1);
      const nextAvailability = nextAvailableCopies > 0 ? 'available' : 'borrowed';
      const isSample = Boolean(book.isSampleData || student.isSampleData);

      transaction.set(txRef, {
        id: txId,
        bookDocId: book.id,
        bookId: book.bookId,
        bookTitle: book.title,
        bookCoverUrl: book.coverUrl || '',
        studentDocId: student.id,
        studentUid: student.uid || '',
        studentRollNumber: student.rollNumber,
        studentName: student.fullName,
        issueDate: params.issueDate,
        durationDays: params.durationDays,
        dueDate: params.dueDate,
        actualReturnDate: '',
        status: 'borrowed',
        issuedByAdminEmail: params.actor.email,
        issuedByAdminName: params.actor.name,
        returnedByAdminEmail: '',
        returnedByAdminName: '',
        isSampleData: isSample,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      transaction.update(bookRef, {
        availableCopies: nextAvailableCopies,
        availability: nextAvailability,
        currentBorrowId: txId,
        currentBorrowerRoll: student.rollNumber,
        updatedByAdminEmail: params.actor.email,
        updatedAt: serverTimestamp(),
      });

      transaction.update(studentRef, {
        activeBorrowCount: student.activeBorrowCount + 1,
        activeBorrowId: txId,
        updatedAt: serverTimestamp(),
      });

      transaction.set(notifRef, {
        id: notifId,
        studentDocId: student.id,
        studentUid: student.uid || '',
        txId,
        bookTitle: book.title,
        type: 'issued',
        message: `Book issued: "${book.title}" (${book.bookId}) on ${params.issueDate}. Return due by ${params.dueDate}.`,
        read: false,
        dismissed: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    await logAdminActivity({
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: 'ISSUE_BOOK',
      targetType: 'transaction',
      targetId: txId,
      summary: `Issued book ${params.bookDocId} to student ${params.studentDocId} (due ${params.dueDate})`,
    });
    return txId;
  } catch (err) {
    if (err instanceof Error && !err.message.includes('permission') && !err.message.includes('PERMISSION_DENIED')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.WRITE, `borrow_transactions/${txId}`);
  }
}

// Atomic Book Return Transaction (Restores availableCopies & preserves transaction record)
export async function returnBookTransaction(params: {
  txId: string;
  actualReturnDate: string;
  actor: { uid: string; email: string; name: string; role: 'admin' | 'super_admin' };
}): Promise<void> {
  const txRef = doc(db, 'borrow_transactions', params.txId);
  const notifId = `NOTIF_RET_${Date.now()}_${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const notifRef = doc(db, 'notifications', notifId);

  try {
    let summaryText = '';
    await runTransaction(db, async (transaction) => {
      const txSnap = await transaction.get(txRef);
      if (!txSnap.exists()) {
        throw new Error('Borrowing transaction record not found.');
      }
      const tx = txSnap.data() as BorrowTransaction;
      if (tx.status !== 'borrowed') {
        throw new Error('This book has already been marked as returned.');
      }

      const bookRef = doc(db, 'books', tx.bookDocId);
      const studentRef = doc(db, 'students', tx.studentDocId);
      const [bookSnap, studentSnap] = await Promise.all([
        transaction.get(bookRef),
        transaction.get(studentRef),
      ]);

      transaction.update(txRef, {
        status: 'returned',
        actualReturnDate: params.actualReturnDate,
        returnedByAdminEmail: params.actor.email,
        returnedByAdminName: params.actor.name,
        updatedAt: serverTimestamp(),
      });

      if (bookSnap.exists()) {
        const book = bookSnap.data() as Book;
        const total = Math.max(1, book.totalCopies ?? 1);
        const currentAvail = typeof book.availableCopies === 'number' ? book.availableCopies : 0;
        const nextAvail = Math.min(total, currentAvail + 1);
        const nextAvailability = book.availability === 'maintenance' ? 'maintenance' : 'available';

        transaction.update(bookRef, {
          availableCopies: nextAvail,
          availability: nextAvailability,
          currentBorrowId: '',
          currentBorrowerRoll: '',
          updatedByAdminEmail: params.actor.email,
          updatedAt: serverTimestamp(),
        });
      }

      if (studentSnap.exists()) {
        const stu = studentSnap.data() as StudentRecord;
        transaction.update(studentRef, {
          activeBorrowCount: Math.max(0, stu.activeBorrowCount - 1),
          activeBorrowId: '',
          updatedAt: serverTimestamp(),
        });
      }

      transaction.set(notifRef, {
        id: notifId,
        studentDocId: tx.studentDocId,
        studentUid: tx.studentUid || '',
        txId: tx.id,
        bookTitle: tx.bookTitle,
        type: 'returned',
        message: `Returned: "${tx.bookTitle}" was marked returned on ${params.actualReturnDate}. Reminders stopped.`,
        read: false,
        dismissed: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      summaryText = `Returned "${tx.bookTitle}" [${tx.bookId}] from ${tx.studentRollNumber}`;
    });

    await logAdminActivity({
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: 'RETURN_BOOK',
      targetType: 'transaction',
      targetId: params.txId,
      summary: summaryText || `Recorded return for transaction ${params.txId}`,
    });
  } catch (err) {
    if (err instanceof Error && !err.message.includes('permission') && !err.message.includes('PERMISSION_DENIED')) {
      throw err;
    }
    handleFirestoreError(err, OperationType.UPDATE, `borrow_transactions/${params.txId}`);
  }
}

// Student Management & CSV Import (Always maintains both students & student_roll_index)
export async function addSingleStudent(
  student: {
    rollNumber: string;
    fullName: string;
    departmentId: string;
    departmentName: string;
    collegeEmail?: string;
    year?: string;
    activationCode?: string;
    isSampleData?: boolean;
  },
  actor: { uid: string; email: string; name: string; role: 'admin' | 'super_admin' }
): Promise<StudentRecord> {
  const normalized = normalizeRollNumber(student.rollNumber);
  const id = toFirestoreSafeId(normalized);
  const code = (student.activationCode || `RAC-${Math.random().toString(36).slice(2, 6).toUpperCase()}`).trim().toUpperCase();
  const payload = {
    id,
    rollNumber: student.rollNumber.trim().toUpperCase(),
    rollNormalized: normalized,
    fullName: student.fullName.trim(),
    departmentId: student.departmentId,
    departmentName: student.departmentName,
    admissionYear: '',
    serialNumber: '',
    authEmail: '',
    collegeEmail: student.collegeEmail?.trim() || '',
    year: student.year?.trim() || 'II Year',
    activationCode: code,
    activated: false,
    uid: '',
    sessionProof: '',
    passwordHash: '',
    activeBorrowCount: 0,
    activeBorrowId: '',
    isSampleData: Boolean(student.isSampleData),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'students', id), payload);
    batch.set(doc(db, 'student_roll_index', id), {
      id,
      rollNormalized: normalized,
      departmentId: student.departmentId,
      activated: false,
      isSampleData: Boolean(student.isSampleData),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    const existingSeed = await getDoc(doc(db, 'system_meta', 'seed_status')).catch(() => null);
    const prevCount = existingSeed?.exists() ? Number(existingSeed.data()?.studentCount || 0) : 0;
    await setDoc(doc(db, 'system_meta', 'seed_status'), {
      id: 'seed_status',
      studentsSeeded: true,
      studentCount: Math.max(1, prevCount + 1),
      departmentsSeeded: existingSeed?.exists() ? Boolean(existingSeed.data()?.departmentsSeeded) : false,
      updatedBy: actor.email,
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);

    await logAdminActivity({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'ADD_STUDENT',
      targetType: 'student',
      targetId: id,
      summary: `Pre-authorized student ${student.fullName} (${student.rollNumber})`,
    });
    return payload as unknown as StudentRecord;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `students/${id}`);
  }
}

export async function importStudentsFromCsv(
  rows: Array<{
    rollNumber: string;
    fullName: string;
    departmentName: string;
    collegeEmail: string;
    year: string;
    activationCode: string;
  }>,
  departments: Department[],
  actor: { uid: string; email: string; name: string; role: 'admin' | 'super_admin' }
): Promise<number> {
  const findDept = (nameOrCode: string): Department => {
    const q = nameOrCode.toLowerCase().trim();
    return (
      departments.find(
        (d) =>
          d.name.toLowerCase() === q ||
          d.code.toLowerCase() === q ||
          d.name.toLowerCase().includes(q)
      ) || departments[0]
    );
  };

  const existingSnap = await getDocs(query(collection(db, 'student_roll_index'), limit(2000)));
  const existingIds = new Set(existingSnap.docs.map((d) => d.id));

  let count = 0;
  const chunkSize = 150; // 2 writes per student = 300 ops/batch
  for (let i = 0; i < rows.length; i += chunkSize) {
    const chunk = rows.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    let batchOps = 0;
    for (const r of chunk) {
      const normalized = normalizeRollNumber(r.rollNumber);
      const id = toFirestoreSafeId(normalized);
      if (existingIds.has(id)) continue;

      const dept = findDept(r.departmentName);
      const deptId = dept ? dept.id : 'dept-01';
      batch.set(doc(db, 'students', id), {
        id,
        rollNumber: r.rollNumber.trim().toUpperCase(),
        rollNormalized: normalized,
        fullName: r.fullName.trim(),
        departmentId: deptId,
        departmentName: dept ? dept.name : r.departmentName,
        admissionYear: '',
        serialNumber: '',
        authEmail: '',
        collegeEmail: r.collegeEmail || '',
        year: r.year || 'II Year',
        activationCode: r.activationCode,
        activated: false,
        uid: '',
        sessionProof: '',
        passwordHash: '',
        activeBorrowCount: 0,
        activeBorrowId: '',
        isSampleData: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'student_roll_index', id), {
        id,
        rollNormalized: normalized,
        departmentId: deptId,
        activated: false,
        isSampleData: false,
        updatedAt: serverTimestamp(),
      });
      existingIds.add(id);
      batchOps += 2;
      count++;
    }
    if (batchOps > 0) {
      try {
        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, 'students');
      }
    }
  }

  await setDoc(doc(db, 'system_meta', 'seed_status'), {
    id: 'seed_status',
    studentsSeeded: existingIds.size > 0,
    studentCount: existingIds.size,
    departmentsSeeded: true,
    updatedBy: actor.email,
    updatedAt: serverTimestamp(),
  }).catch(() => undefined);

  await logAdminActivity({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'IMPORT_STUDENTS_CSV',
    targetType: 'student',
    targetId: 'BULK_CSV',
    summary: `Imported ${count} new pre-authorized student records via CSV`,
  });

  return count;
}

export function generateUniqueActivationCode(existingCodes: Set<string>, prefix = 'RAC'): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const cleanPrefix = prefix.replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 6) || 'RAC';
  for (let attempt = 0; attempt < 100; attempt++) {
    let token = '';
    for (let i = 0; i < 6; i++) {
      token += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    const candidate = `${cleanPrefix}-${token.slice(0, 3)}${token.slice(3)}`;
    if (!existingCodes.has(candidate)) {
      return candidate;
    }
  }
  return `${cleanPrefix}-${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

export async function updateStudentActivationCode(params: {
  student: StudentRecord;
  newCode: string;
  resetActivation?: boolean;
  actor: { uid: string; email: string; name: string; role: 'admin' | 'super_admin' };
}): Promise<void> {
  const cleanCode = params.newCode.trim().toUpperCase();
  if (!cleanCode || cleanCode.length < 4 || cleanCode.length > 32 || !/^[A-Z0-9_-]+$/.test(cleanCode)) {
    throw new Error('Demo PIN must be 4–32 uppercase letters, numbers, or hyphens.');
  }

  const studentRef = doc(db, 'students', params.student.id);
  const indexRef = doc(db, 'student_roll_index', params.student.id);

  try {
    const batch = writeBatch(db);
    if (params.resetActivation) {
      batch.update(studentRef, {
        activationCode: cleanCode,
        activated: false,
        uid: '',
        sessionProof: '',
        passwordHash: '',
        activatedAt: deleteField(),
        updatedAt: serverTimestamp(),
      });
      batch.update(indexRef, {
        activated: false,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(studentRef, {
        activationCode: cleanCode,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    await logAdminActivity({
      actorUid: params.actor.uid,
      actorEmail: params.actor.email,
      actorName: params.actor.name,
      actorRole: params.actor.role,
      action: params.resetActivation ? 'RESET_STUDENT_PIN' : 'UPDATE_DEMO_PIN',
      targetType: 'student',
      targetId: params.student.id,
      summary: params.resetActivation
        ? `Reset demo login & assigned fresh PIN to ${params.student.rollNumber}`
        : `Updated Demo PIN for ${params.student.rollNumber}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `students/${params.student.id}`);
  }
}

// Super Admin: Create, Disable, Reactivate Admin accounts
export async function createAdminAccount(
  input: { staffId: string; name: string; email: string; role: 'admin' | 'super_admin' },
  actor: { uid: string; email: string; name: string; role: 'admin' | 'super_admin' }
): Promise<void> {
  const id = toFirestoreSafeId(input.staffId || `ADM_${Date.now()}`);
  const cleanEmail = input.email.trim().toLowerCase();
  try {
    await setDoc(doc(db, 'admin_directory', id), {
      id,
      staffId: input.staffId.trim(),
      name: input.name.trim(),
      email: cleanEmail,
      role: input.role,
      status: 'active',
      uid: '',
      isSampleData: false,
      createdBy: actor.email,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await logAdminActivity({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'CREATE_ADMIN',
      targetType: 'admin',
      targetId: id,
      summary: `Created ${input.role} account for ${input.name} (${cleanEmail})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `admin_directory/${id}`);
  }
}

export async function toggleAdminAccountStatus(
  entry: AdminDirectoryEntry,
  nextStatus: 'active' | 'disabled',
  actor: { uid: string; email: string; name: string; role: 'admin' | 'super_admin' }
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'admin_directory', entry.id), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
    if (entry.uid) {
      batch.update(doc(db, 'admins', entry.uid), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    await logAdminActivity({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorName: actor.name,
      actorRole: actor.role,
      action: nextStatus === 'disabled' ? 'DISABLE_ADMIN' : 'REACTIVATE_ADMIN',
      targetType: 'admin',
      targetId: entry.id,
      summary: `${nextStatus === 'disabled' ? 'Disabled' : 'Reactivated'} admin account ${entry.name} (${entry.email})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `admin_directory/${entry.id}`);
  }
}

export async function recoverAdminDirectoryUid(
  entry: AdminDirectoryEntry,
  actor: { uid: string; email: string; name: string; role: 'admin' | 'super_admin' }
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'admin_directory', entry.id), {
      uid: '',
      status: 'active',
      updatedAt: serverTimestamp(),
    });
    if (entry.uid) {
      batch.delete(doc(db, 'admins', entry.uid));
    }
    await batch.commit();
    await logAdminActivity({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'RECOVER_ADMIN_ACCESS',
      targetType: 'admin',
      targetId: entry.id,
      summary: `Cleared stale UID & reset admin sign-in binding for ${entry.name} (${entry.email})`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `admin_directory/${entry.id}`);
  }
}

export async function updateLibrarySettings(
  settings: Omit<LibrarySettings, 'updatedAt' | 'updatedBy'>,
  actor: { uid: string; email: string; name: string; role: 'admin' | 'super_admin' }
): Promise<void> {
  try {
    await setDoc(doc(db, 'library_settings', 'config'), {
      ...settings,
      id: 'config',
      updatedBy: actor.email,
      updatedAt: serverTimestamp(),
    });
    await logAdminActivity({
      actorUid: actor.uid,
      actorEmail: actor.email,
      actorName: actor.name,
      actorRole: actor.role,
      action: 'UPDATE_SETTINGS',
      targetType: 'settings',
      targetId: 'config',
      summary: `Updated circulation limit (${settings.maxBorrowLimitPerStudent} book/student) & loan duration (${settings.defaultLoanDays} days)`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'library_settings/config');
  }
}

// -----------------------------------------------------------------------------
// Seeding 15 Official Departments + 50 Racks + 300 Books + 900 Students (Idempotent)
// -----------------------------------------------------------------------------
export async function initializeOfficialDepartments(actorEmail: string): Promise<void> {
  const existingDeptsSnap = await getDocs(query(collection(db, 'departments'), limit(100)));
  const existingDeptIds = new Set(existingDeptsSnap.docs.map((d) => d.id));

  const batch = writeBatch(db);
  for (const d of INITIAL_DEPARTMENTS) {
    const ref = doc(db, 'departments', d.id);
    if (existingDeptIds.has(d.id)) {
      batch.update(ref, {
        order: d.order,
        name: d.name,
        code: d.code,
        description: d.description || '',
        imageUrl: d.imageUrl || '',
        isSampleData: d.isSampleData,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(ref, {
        ...d,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }
  batch.set(doc(db, 'library_settings', 'config'), {
    id: 'config',
    maxBorrowLimitPerStudent: 1,
    defaultLoanDays: 14,
    rackNamingPattern: 'DEPT-R01 (e.g. TAM-R01, CS-R01 — configurable)',
    shelvesPerRack: 4,
    estimatedTotalRacks: 50,
    updatedBy: actorEmail,
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'departments');
  }
}

let activeSeedPromise: Promise<{ racksAdded: number; booksAdded: number; studentsAdded: number; alreadySeeded?: boolean }> | null = null;

export async function ensureInitialSeedOnce(
  actor: {
    uid: string;
    email: string;
    name: string;
    role: 'admin' | 'super_admin';
  },
  onProgress?: (status: string) => void
): Promise<{ racksAdded: number; booksAdded: number; studentsAdded: number; alreadySeeded: boolean }> {
  const statusSnap = await getDoc(doc(db, 'system_meta', 'seed_status')).catch(() => null);
  if (statusSnap?.exists()) {
    const data = statusSnap.data() as DirectorySeedStatus;
    if (data.studentsSeeded && data.studentCount >= 900 && data.departmentsSeeded) {
      return { racksAdded: 0, booksAdded: 0, studentsAdded: 0, alreadySeeded: true };
    }
  }

  if (!activeSeedPromise) {
    activeSeedPromise = seedSampleLibraryDataset(actor, onProgress).finally(() => {
      activeSeedPromise = null;
    });
  }
  const result = await activeSeedPromise;
  return {
    racksAdded: result.racksAdded,
    booksAdded: result.booksAdded,
    studentsAdded: result.studentsAdded,
    alreadySeeded: false,
  };
}

export async function seedSampleLibraryDataset(
  actor: {
    uid: string;
    email: string;
    name: string;
    role: 'admin' | 'super_admin';
  },
  onProgress?: (status: string) => void
): Promise<{ racksAdded: number; booksAdded: number; studentsAdded: number }> {
  onProgress?.('Syncing 15 official RACLIB departments...');
  await initializeOfficialDepartments(actor.email);

  const sampleRacks = generate50SampleRacks(INITIAL_DEPARTMENTS);
  const sampleBooks = generate300SampleBooks(INITIAL_DEPARTMENTS, sampleRacks);
  const { students: sampleStudents, rollIndex: sampleRollIndex } =
    generate900SampleStudents(INITIAL_DEPARTMENTS);

  onProgress?.('Checking existing records for idempotent once-only seed...');
  const [rackSnap, bookSnap, stuSnap, stuIndexSnap, txSnap, annSnap] = await Promise.all([
    getDocs(query(collection(db, 'racks'), limit(200))),
    getDocs(query(collection(db, 'books'), limit(600))),
    getDocs(query(collection(db, 'students'), limit(2000))),
    getDocs(query(collection(db, 'student_roll_index'), limit(2000))),
    getDocs(query(collection(db, 'borrow_transactions'), where('id', '==', 'TX_SAMPLE_001'), limit(1))),
    getDocs(query(collection(db, 'announcements'), limit(5))),
  ]);

  const existingRackIds = new Set(rackSnap.docs.map((d) => d.id));
  const existingBookIds = new Set(bookSnap.docs.map((d) => d.id));
  const existingStudentById = new Map<string, StudentRecord>(
    stuSnap.docs.map((d) => [d.id, d.data() as StudentRecord])
  );
  const existingIndexIds = new Set(stuIndexSnap.docs.map((d) => d.id));

  type PendingOp = (batch: ReturnType<typeof writeBatch>) => void;
  const ops: PendingOp[] = [];

  let racksAdded = 0;
  for (const r of sampleRacks) {
    if (existingRackIds.has(r.id)) continue;
    racksAdded++;
    ops.push((b) =>
      b.set(doc(db, 'racks', r.id), {
        ...r,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  }

  let booksAdded = 0;
  for (const book of sampleBooks) {
    if (existingBookIds.has(book.id)) continue;
    booksAdded++;
    ops.push((b) =>
      b.set(doc(db, 'books', book.id), {
        ...book,
        updatedByAdminEmail: actor.email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  }

  let studentsAdded = 0;
  for (let i = 0; i < sampleStudents.length; i++) {
    const s = sampleStudents[i];
    const idxEntry = sampleRollIndex[i];
    const existingStudent = existingStudentById.get(s.id);

    if (!existingStudent) {
      studentsAdded++;
      ops.push((b) =>
        b.set(doc(db, 'students', s.id), {
          ...s,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }

    if (!existingIndexIds.has(s.id)) {
      ops.push((b) =>
        b.set(doc(db, 'student_roll_index', idxEntry.id), {
          id: idxEntry.id,
          rollNormalized: existingStudent ? existingStudent.rollNormalized : idxEntry.rollNormalized,
          departmentId: existingStudent ? existingStudent.departmentId : idxEntry.departmentId,
          activated: existingStudent ? existingStudent.activated : idxEntry.activated,
          isSampleData: existingStudent ? existingStudent.isSampleData : idxEntry.isSampleData,
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  if (txSnap.empty && !existingBookIds.has('BK-AIML-001')) {
    const issueIso = addDaysIso(todayIsoDate(), -13);
    const dueIso = addDaysIso(todayIsoDate(), 1);
    const sampleTx: Omit<BorrowTransaction, 'createdAt' | 'updatedAt'> = {
      id: 'TX_SAMPLE_001',
      bookDocId: 'BK-AIML-001',
      bookId: 'BK-AIML-001',
      bookTitle: 'Artificial Intelligence: A Modern Approach',
      bookCoverUrl: GENERATED_COVERS.aiml,
      studentDocId: 'AI_AND_ML24-01',
      studentUid: '',
      studentRollNumber: 'AI&ML24-01',
      studentName: 'Ananya Krishnan (Sample)',
      issueDate: issueIso,
      durationDays: 14,
      dueDate: dueIso,
      actualReturnDate: '',
      status: 'borrowed',
      issuedByAdminEmail: actor.email,
      issuedByAdminName: actor.name,
      returnedByAdminEmail: '',
      returnedByAdminName: '',
      isSampleData: true,
    };
    ops.push((b) =>
      b.set(doc(db, 'borrow_transactions', sampleTx.id), {
        ...sampleTx,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
  }

  if (annSnap.empty) {
    const sampleNotices: Array<Omit<Announcement, 'createdAt' | 'updatedAt'>> = [
      {
        id: 'ANN_SAMPLE_01',
        title: 'Demo Notice: Extended Semester Reading Room Hours',
        message: 'Sample announcement — The central reading hall remains open Monday to Saturday from 8:30 AM to 6:30 PM during university revision weeks.',
        category: 'schedule',
        pinned: true,
        active: true,
        createdByName: actor.name,
        createdByEmail: actor.email,
        isSampleData: true,
      },
      {
        id: 'ANN_SAMPLE_02',
        title: 'Demo Notice: AI & Data Science Reference Shelf Updated',
        message: 'Sample announcement — New editions for AI & ML and Data Science are shelved in Racks AI&ML-R01 and DS-R01.',
        category: 'new_arrivals',
        pinned: false,
        active: true,
        createdByName: actor.name,
        createdByEmail: actor.email,
        isSampleData: true,
      },
    ];
    for (const notice of sampleNotices) {
      ops.push((b) =>
        b.set(doc(db, 'announcements', notice.id), {
          ...notice,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        })
      );
    }
  }

  const chunkSize = 350;
  const totalChunks = Math.max(1, Math.ceil(ops.length / chunkSize));
  for (let i = 0; i < ops.length; i += chunkSize) {
    const chunk = ops.slice(i, i + chunkSize);
    const chunkNum = Math.floor(i / chunkSize) + 1;
    onProgress?.(`Writing sample batch ${chunkNum} of ${totalChunks}...`);
    const batch = writeBatch(db);
    for (const applyOp of chunk) {
      applyOp(batch);
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'sample_seed');
    }
  }

  const finalStudentCount = existingStudentById.size + studentsAdded;
  try {
    await setDoc(doc(db, 'system_meta', 'seed_status'), {
      id: 'seed_status',
      studentsSeeded: finalStudentCount > 0,
      studentCount: finalStudentCount,
      departmentsSeeded: true,
      updatedBy: actor.email,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'system_meta/seed_status');
  }

  await logAdminActivity({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'SEED_SAMPLE_DATA',
    targetType: 'settings',
    targetId: 'SAMPLE_PACK',
    summary: `Initialized 15 departments and seeded ${racksAdded} racks, ${booksAdded} books, and ${studentsAdded} students (total ${finalStudentCount} students)`,
  });

  return { racksAdded, booksAdded, studentsAdded };
}

export async function clearSampleDataRecords(
  actor: {
    uid: string;
    email: string;
    name: string;
    role: 'admin' | 'super_admin';
  },
  onProgress?: (status: string) => void
): Promise<number> {
  const collectionsToPurge = [
    'borrow_transactions',
    'announcements',
    'books',
    'racks',
    'students',
    'student_roll_index',
    'admin_directory',
  ];
  let deleted = 0;

  for (const colName of collectionsToPurge) {
    onProgress?.(`Clearing sample records from ${colName}...`);
    try {
      while (true) {
        const q = query(collection(db, colName), where('isSampleData', '==', true), limit(250));
        const snap = await getDocs(q);
        if (snap.empty) break;
        const batch = writeBatch(db);
        for (const d of snap.docs) {
          batch.delete(d.ref);
          deleted++;
        }
        await batch.commit();
        if (snap.docs.length < 250) break;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, colName);
    }
  }

  const remainingSnap = await getDocs(query(collection(db, 'student_roll_index'), limit(2000)));
  await setDoc(doc(db, 'system_meta', 'seed_status'), {
    id: 'seed_status',
    studentsSeeded: !remainingSnap.empty,
    studentCount: remainingSnap.size,
    departmentsSeeded: true,
    updatedBy: actor.email,
    updatedAt: serverTimestamp(),
  }).catch(() => undefined);

  await logAdminActivity({
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorName: actor.name,
    actorRole: actor.role,
    action: 'CLEAR_SAMPLE_DATA',
    targetType: 'settings',
    targetId: 'SAMPLE_PACK',
    summary: `Cleared ${deleted} sample demonstration records to prepare for verified college data`,
  });

  return deleted;
}
