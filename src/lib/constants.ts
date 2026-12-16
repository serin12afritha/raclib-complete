import type { Book, BorrowTransaction, Department, ReminderAlert } from '../types';

export const APP_NAME = 'RACLIB';
export const BOOTSTRAPPED_SUPER_ADMIN_EMAIL = 'shahulhameed005kvl@gmail.com';

export const HERO_LIBRARY_IMAGE = '/src/assets/images/hero_library_atrium_1796738432607.jpg';

export const GENERATED_COVERS = {
  tamil: '/src/assets/images/dept_tamil_literature_1796741767275.jpg',
  english: '/src/assets/images/dept_english_literature_1796741769883.jpg',
  math: '/src/assets/images/dept_mathematics_1796741769809.jpg',
  commerce: '/src/assets/images/cover_commerce_economics_1796738431228.jpg',
  science: '/src/assets/images/cover_life_sciences_1796738432075.jpg',
  cs: '/src/assets/images/cover_computer_science_1796738432829.jpg',
  bba: '/src/assets/images/dept_bba_banking_1796741771459.jpg',
  it: '/src/assets/images/dept_it_networking_1796741769593.jpg',
  bca: '/dept/bca_applications.svg',
  comca: '/dept/bcom_ca.svg',
  nutrition: '/src/assets/images/dept_nutrition_dietetics_1796741769045.jpg',
  aiml: '/src/assets/images/cover_ai_ml_1796738431804.jpg',
  combank: '/dept/bcom_bank.svg',
  ds: '/dept/data_science.svg',
  biotech: '/dept/biotechnology.svg',
};

// Exact 15 departments in exact required order & codes
export const INITIAL_DEPARTMENTS: Omit<Department, 'createdAt' | 'updatedAt'>[] = [
  {
    id: 'dept-01',
    order: 1,
    name: 'Tamil',
    code: 'TAM',
    description: 'Tamil literature, Sangam classics, grammar, and modern prose.',
    imageUrl: GENERATED_COVERS.tamil,
    isSampleData: false,
  },
  {
    id: 'dept-02',
    order: 2,
    name: 'English',
    code: 'ENG',
    description: 'English literature, critical theory, linguistics, and world writing.',
    imageUrl: GENERATED_COVERS.english,
    isSampleData: false,
  },
  {
    id: 'dept-03',
    order: 3,
    name: 'Mathematics',
    code: 'MAT',
    description: 'Calculus, real analysis, linear algebra, discrete structures, and statistics.',
    imageUrl: GENERATED_COVERS.math,
    isSampleData: false,
  },
  {
    id: 'dept-04',
    order: 4,
    name: 'B.Com',
    code: 'COM',
    description: 'Commerce, financial accounting, corporate law, and taxation.',
    imageUrl: GENERATED_COVERS.commerce,
    isSampleData: false,
  },
  {
    id: 'dept-05',
    order: 5,
    name: 'Biochemistry',
    code: 'BIO',
    description: 'Molecular biology, enzymology, clinical chemistry, and metabolism.',
    imageUrl: GENERATED_COVERS.science,
    isSampleData: false,
  },
  {
    id: 'dept-06',
    order: 6,
    name: 'Computer Science',
    code: 'CS',
    description: 'Programming, algorithms, operating systems, compilers, and software design.',
    imageUrl: GENERATED_COVERS.cs,
    isSampleData: false,
  },
  {
    id: 'dept-07',
    order: 7,
    name: 'BBA',
    code: 'BBA',
    description: 'Business administration, organizational behavior, strategy, and marketing.',
    imageUrl: GENERATED_COVERS.bba,
    isSampleData: false,
  },
  {
    id: 'dept-08',
    order: 8,
    name: 'Information Technology',
    code: 'IT',
    description: 'Computer networks, cloud computing, cybersecurity, and web architectures.',
    imageUrl: GENERATED_COVERS.it,
    isSampleData: false,
  },
  {
    id: 'dept-09',
    order: 9,
    name: 'BCA',
    code: 'BCA',
    description: 'Computer applications, Java, database management, and full-stack systems.',
    imageUrl: GENERATED_COVERS.bca,
    isSampleData: false,
  },
  {
    id: 'dept-10',
    order: 10,
    name: 'B.Com CA',
    code: 'COMCA',
    description: 'Commerce with computer applications, ERP, Tally, and business analytics.',
    imageUrl: GENERATED_COVERS.comca,
    isSampleData: false,
  },
  {
    id: 'dept-11',
    order: 11,
    name: 'Nutrition & Dietetics',
    code: 'N&D',
    description: 'Human nutrition, therapeutic dietetics, food microbiology, and health.',
    imageUrl: GENERATED_COVERS.nutrition,
    isSampleData: false,
  },
  {
    id: 'dept-12',
    order: 12,
    name: 'AI & ML',
    code: 'AI&ML',
    description: 'Artificial intelligence, machine learning, neural networks, and NLP.',
    imageUrl: GENERATED_COVERS.aiml,
    isSampleData: false,
  },
  {
    id: 'dept-13',
    order: 13,
    name: 'B.Com Bank',
    code: 'COMBM',
    description: 'Banking operations, monetary economics, insurance, and risk management.',
    imageUrl: GENERATED_COVERS.combank,
    isSampleData: false,
  },
  {
    id: 'dept-14',
    order: 14,
    name: 'Data Science',
    code: 'DS',
    description: 'Statistical modeling, data mining, visualization, and big data engineering.',
    imageUrl: GENERATED_COVERS.ds,
    isSampleData: false,
  },
  {
    id: 'dept-15',
    order: 15,
    name: 'Biotechnology',
    code: 'BIOTECH',
    description: 'Genetic engineering, bioprocess technology, immunology, and bioinformatics.',
    imageUrl: GENERATED_COVERS.biotech,
    isSampleData: false,
  },
];

export const DEFAULT_SHELVES = ['S1', 'S2', 'S3', 'S4'];

export function toFirestoreSafeId(raw: string): string {
  const cleaned = raw
    .trim()
    .toUpperCase()
    .replace(/&/g, '_AND_')
    .replace(/[^A-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned.slice(0, 64) || `ID_${Date.now()}`;
}

export function normalizeRollNumber(roll: string): string {
  return roll.trim().toUpperCase().replace(/\s+/g, '');
}

export async function computeSha256Hex(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toLowerCase();
}

export function validateHttpCoverUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      throw new Error('Cover URL must start with https:// or http://.');
    }
    return parsed.toString();
  } catch {
    throw new Error('Please enter a valid cover image URL starting with https://.');
  }
}

export const DEMO_STUDENT_ACCOUNTS = [
  { rollNumber: 'AI&ML24-01', demoPin: 'AIML-4821', name: 'Ananya Krishnan', department: 'AI & ML' },
  { rollNumber: 'CS25-02', demoPin: 'CS-7392', name: 'Karthik Subramanian', department: 'Computer Science' },
  { rollNumber: 'N&D25-05', demoPin: 'ND-5519', name: 'Meera Natarajan', department: 'Nutrition & Dietetics' },
  { rollNumber: 'TAM26-01', demoPin: 'TAM-3014', name: 'Aravindhan Selvam', department: 'Tamil' },
] as const;

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(base.getTime())) return todayIsoDate();
  base.setDate(base.getDate() + days);
  const y = base.getFullYear();
  const m = String(base.getMonth() + 1).padStart(2, '0');
  const d = String(base.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDaysFromToday(targetIso: string): number {
  const today = new Date(`${todayIsoDate()}T00:00:00`).getTime();
  const target = new Date(`${targetIso}T00:00:00`).getTime();
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

export function isTransactionOverdue(tx: Pick<BorrowTransaction, 'status' | 'dueDate'>): boolean {
  return tx.status === 'borrowed' && diffDaysFromToday(tx.dueDate) < 0;
}

export function computeRemindersForTransactions(transactions: BorrowTransaction[]): ReminderAlert[] {
  const alerts: ReminderAlert[] = [];
  for (const tx of transactions) {
    if (tx.status !== 'borrowed') continue;
    const daysRemaining = diffDaysFromToday(tx.dueDate);
    if (daysRemaining < 0) {
      const overdueDays = Math.abs(daysRemaining);
      alerts.push({
        id: `rem-overdue-${tx.id}`,
        txId: tx.id,
        bookTitle: tx.bookTitle,
        dueDate: tx.dueDate,
        kind: 'overdue',
        daysRemaining,
        message: `Overdue by ${overdueDays} day${overdueDays === 1 ? '' : 's'} (due ${tx.dueDate}). Please return "${tx.bookTitle}" to the library desk.`,
      });
    } else if (daysRemaining === 0) {
      alerts.push({
        id: `rem-today-${tx.id}`,
        txId: tx.id,
        bookTitle: tx.bookTitle,
        dueDate: tx.dueDate,
        kind: 'due_today',
        daysRemaining: 0,
        message: `Due today (${tx.dueDate}): "${tx.bookTitle}". Please return it before the library closes.`,
      });
    } else if (daysRemaining <= 2) {
      alerts.push({
        id: `rem-soon-${tx.id}`,
        txId: tx.id,
        bookTitle: tx.bookTitle,
        dueDate: tx.dueDate,
        kind: 'due_soon',
        daysRemaining,
        message: `Reminder: "${tx.bookTitle}" is due in ${daysRemaining} day${daysRemaining === 1 ? '' : 's'} (${tx.dueDate}).`,
      });
    }
  }
  return alerts;
}

// Smart search: partial & case-insensitive across all book fields, ranked by relevance then alphabetical A-Z
export function rankAndSortBooks(books: Book[], queryText: string): Book[] {
  const trimmed = queryText.trim().toLowerCase();
  if (!trimmed) {
    return [...books].sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
  }

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const scored: Array<{ book: Book; score: number }> = [];

  for (const book of books) {
    const title = (book.title || '').toLowerCase();
    const author = (book.author || '').toLowerCase();
    const subject = (book.subject || '').toLowerCase();
    const dept = (book.departmentName || '').toLowerCase();
    const publisher = (book.publisher || '').toLowerCase();
    const isbn = (book.isbn || '').toLowerCase();
    const bookId = (book.bookId || '').toLowerCase();
    const desc = (book.description || '').toLowerCase();
    const year = (book.publicationYear || '').toLowerCase();

    const combined = `${title} ${author} ${subject} ${dept} ${publisher} ${isbn} ${bookId} ${desc} ${year}`;

    const allMatch = tokens.every((tok) => combined.includes(tok));
    if (!allMatch) continue;

    let score = 0;
    if (bookId === trimmed || isbn === trimmed) score += 120;
    if (title === trimmed) score += 100;
    else if (title.startsWith(trimmed)) score += 70;
    else if (title.includes(trimmed)) score += 50;

    if (author.includes(trimmed)) score += 45;
    if (subject.includes(trimmed)) score += 35;
    if (dept.includes(trimmed)) score += 25;
    if (publisher.includes(trimmed)) score += 20;
    if (desc.includes(trimmed)) score += 10;

    for (const tok of tokens) {
      if (title.includes(tok)) score += 15;
      if (author.includes(tok)) score += 12;
      if (subject.includes(tok)) score += 10;
      if (dept.includes(tok)) score += 6;
      if (publisher.includes(tok)) score += 5;
      if (isbn.includes(tok) || bookId.includes(tok)) score += 12;
      if (desc.includes(tok)) score += 3;
    }

    if (score > 0) {
      scored.push({ book, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.book.title.localeCompare(b.book.title, undefined, { sensitivity: 'base' });
  });

  return scored.map((entry) => entry.book);
}

export interface ParsedCsvStudent {
  rollNumber: string;
  fullName: string;
  departmentName: string;
  collegeEmail: string;
  year: string;
  activationCode: string;
}

export function parseStudentCsv(csvText: string): { rows: ParsedCsvStudent[]; errors: string[] } {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) {
    return { rows: [], errors: ['CSV content is empty.'] };
  }

  const splitCsvLine = (line: string): string[] => {
    const out: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        out.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    out.push(current.trim());
    return out;
  };

  const firstCells = splitCsvLine(lines[0]).map((c) => c.toLowerCase());
  const hasHeader = firstCells.some((c) => c.includes('roll') || c.includes('name') || c.includes('department'));
  const startIdx = hasHeader ? 1 : 0;

  const rows: ParsedCsvStudent[] = [];
  const errors: string[] = [];

  for (let i = startIdx; i < lines.length; i++) {
    const cells = splitCsvLine(lines[i]);
    if (cells.length < 3) {
      errors.push(`Line ${i + 1}: Expected at least Roll Number, Full Name, and Department.`);
      continue;
    }
    const [rollNumber, fullName, departmentName, collegeEmail = '', year = '', activationCode = ''] = cells;
    if (!rollNumber || !fullName || !departmentName) {
      errors.push(`Line ${i + 1}: Missing required Roll Number, Name, or Department.`);
      continue;
    }
    const code = activationCode || `RAC-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    rows.push({
      rollNumber: rollNumber.trim(),
      fullName: fullName.trim(),
      departmentName: departmentName.trim(),
      collegeEmail: collegeEmail.trim(),
      year: year.trim() || 'II Year',
      activationCode: code.trim().toUpperCase(),
    });
  }

  return { rows, errors };
}

export const SAMPLE_STUDENT_CSV_TEMPLATE = `rollNumber,fullName,department,collegeEmail,year,demoPin
AI&ML24-01,Ananya Krishnan,AI & ML,ananya.aiml24@college.edu,III Year,AIML-4821
CS25-02,Karthik Subramanian,Computer Science,karthik.cs25@college.edu,II Year,CS-7392
N&D25-05,Meera Natarajan,Nutrition & Dietetics,meera.nd25@college.edu,II Year,ND-5519
TAM26-01,Aravindhan Selvam,Tamil,aravindhan.tam26@college.edu,I Year,TAM-3014`;
