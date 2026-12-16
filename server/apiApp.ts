import crypto from 'crypto';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const IS_SERVERLESS_ENV = Boolean(
  process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME || process.env.NOW_REGION
);

function resolveFirebaseProjectId(): string {
  const candidates = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(__dirname, '..', 'firebase-applet-config.json'),
  ];
  for (const configPath of candidates) {
    if (fs.existsSync(configPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        if (typeof parsed.projectId === 'string' && parsed.projectId && parsed.projectId !== 'remixed-project-id') {
          return parsed.projectId;
        }
      } catch {
        // Continue to next candidate
      }
    }
  }
  const envId = (process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || '').trim();
  return envId && envId !== 'remixed-project-id' ? envId : '';
}

const firebaseProjectId = resolveFirebaseProjectId();

if (firebaseProjectId) {
  if (!getApps().length) {
    initializeApp({ projectId: firebaseProjectId });
  } else {
    getApp();
  }
}

export const apiApp = express();
apiApp.use(express.json({ limit: '6mb' }));

// Safe CORS support when frontend uses VITE_API_BASE_URL or Vercel preview origins
apiApp.use('/api', (req: Request, res: Response, next: NextFunction) => {
  const origin = req.headers.origin;
  const appUrl = (process.env.APP_URL || '').trim();
  const isLocalOrigin =
    typeof origin === 'string' &&
    (/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin) ||
      /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(origin) ||
      (appUrl && origin.startsWith(appUrl)));
  if (origin && isLocalOrigin) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  }
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});

// Local cover uploads directory (only created when writable)
export const uploadsDir = path.resolve(process.cwd(), 'uploads', 'covers');
let uploadsWritable = false;
if (!IS_SERVERLESS_ENV) {
  try {
    fs.mkdirSync(uploadsDir, { recursive: true });
    uploadsWritable = true;
    apiApp.use('/uploads/covers', express.static(uploadsDir, { maxAge: '1d' }));
  } catch {
    uploadsWritable = false;
  }
}

interface AuthenticatedRequest extends Request {
  authUid?: string;
  authEmail?: string;
  isAnonymousStudent?: boolean;
}

async function requireMemberAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  if (!firebaseProjectId) {
    res.status(503).json({ error: 'Firebase project is not configured on the server.' });
    return;
  }
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in first.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Invalid authorization token.' });
    return;
  }
  try {
    const decoded = await getAdminAuth().verifyIdToken(token);
    const signInProvider = decoded.firebase?.sign_in_provider;
    const isVerifiedGoogle = Boolean(decoded.email_verified);
    const isDemoStudentSession = signInProvider === 'anonymous';

    if (!isVerifiedGoogle && !isDemoStudentSession) {
      res.status(403).json({ error: 'Verified account or active student session is required.' });
      return;
    }
    req.authUid = decoded.uid;
    req.authEmail = decoded.email || '';
    req.isAnonymousStudent = isDemoStudentSession;
    next();
  } catch {
    res.status(401).json({ error: 'Session expired or invalid token. Please sign in again.' });
  }
}

function sha256TimingEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function getDemoStaffConfigs(): Array<{ email: string; passcode: string; role: 'super_admin' | 'admin' }> {
  const entries: Array<{ email: string; passcode: string; role: 'super_admin' | 'admin' }> = [];
  const superEmail = (process.env.DEMO_SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
  const superPasscode = (process.env.DEMO_SUPER_ADMIN_PASSCODE || '').trim();
  if (superEmail && superPasscode) {
    entries.push({ email: superEmail, passcode: superPasscode, role: 'super_admin' });
  }
  const libEmail = (process.env.DEMO_LIBRARIAN_EMAIL || '').trim().toLowerCase();
  const libPasscode = (process.env.DEMO_LIBRARIAN_PASSCODE || '').trim();
  if (libEmail && libPasscode) {
    entries.push({ email: libEmail, passcode: libPasscode, role: 'admin' });
  }
  return entries;
}

// Health & capabilities check (never exposes secrets)
apiApp.get('/api/health', (_req: Request, res: Response) => {
  const staffConfigs = getDemoStaffConfigs();
  res.json({
    ok: true,
    runtime: IS_SERVERLESS_ENV ? 'vercel-serverless' : 'node-express',
    firebaseConfigured: Boolean(firebaseProjectId),
    aiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0),
    diskUploadsSupported: uploadsWritable,
    demoAdminConfigured: staffConfigs.length > 0,
  });
});

// Check whether env-configured demo admin passcode helper is enabled
apiApp.get('/api/auth/admin-demo-status', (_req: Request, res: Response) => {
  const staffConfigs = getDemoStaffConfigs();
  res.json({
    configured: staffConfigs.length > 0,
    rolesAvailable: staffConfigs.map((c) => c.role),
  });
});

// Verify env-configured demo admin passcode on the server (never exposed in frontend code)
apiApp.post('/api/auth/admin-demo-verify', (req: Request, res: Response) => {
  const staffConfigs = getDemoStaffConfigs();
  if (staffConfigs.length === 0) {
    res.status(503).json({
      configured: false,
      error:
        'Demo admin passcodes are not configured on the server. Set DEMO_SUPER_ADMIN_EMAIL & DEMO_SUPER_ADMIN_PASSCODE (and/or DEMO_LIBRARIAN_EMAIL & DEMO_LIBRARIAN_PASSCODE) in your environment variables, or use Google Sign-In directly.',
    });
    return;
  }

  const { email, passcode } = req.body ?? {};
  if (typeof email !== 'string' || typeof passcode !== 'string' || !email.trim() || !passcode.trim()) {
    res.status(400).json({ error: 'Enter both your staff email and demo passcode.' });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const normalizedPasscode = passcode.trim();

  for (const candidate of staffConfigs) {
    if (sha256TimingEqual(normalizedEmail, candidate.email) && sha256TimingEqual(normalizedPasscode, candidate.passcode)) {
      res.json({
        verified: true,
        role: candidate.role,
        email: candidate.email,
      });
      return;
    }
  }

  res.status(401).json({
    verified: false,
    error: 'Invalid staff email or demo passcode.',
  });
});

// Upload confirmed manual book cover image safely (local writable disk) or guide for serverless
apiApp.post('/api/uploads/cover', requireMemberAuth, (req: AuthenticatedRequest, res: Response) => {
  if (!uploadsWritable) {
    res.status(400).json({
      serverlessReadOnly: true,
      error:
        'Direct file uploads are disabled on read-only serverless hosting (Vercel). Use Open Library cover search or paste a direct HTTPS cover image URL instead.',
    });
    return;
  }

  const { filename, dataUrl } = req.body ?? {};
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    res.status(400).json({ error: 'Invalid image payload. Expected PNG, JPEG, or WebP.' });
    return;
  }
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!match) {
    res.status(400).json({ error: 'Unsupported image format. Only PNG, JPG, and WebP are allowed.' });
    return;
  }
  const ext = match[1] === 'jpeg' ? 'jpg' : match[1];
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > 3 * 1024 * 1024) {
    res.status(400).json({ error: 'Cover image must be under 3 MB.' });
    return;
  }
  const baseSafe =
    typeof filename === 'string' ? filename.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32) : 'cover';
  const outName = `${baseSafe || 'cover'}_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.${ext}`;
  const resolvedOut = path.resolve(uploadsDir, outName);
  if (!resolvedOut.startsWith(uploadsDir + path.sep)) {
    res.status(400).json({ error: 'Invalid upload destination path.' });
    return;
  }
  try {
    fs.writeFileSync(resolvedOut, buffer);
    res.json({ coverUrl: `/uploads/covers/${outName}` });
  } catch {
    res.status(500).json({
      error: 'Could not save uploaded image to disk. Please use an HTTPS cover URL or Open Library search.',
    });
  }
});

// Hybrid Book Cover Search via Open Library (candidate suggestions only — requires admin confirmation)
apiApp.post('/api/books/search-cover', requireMemberAuth, async (req: AuthenticatedRequest, res: Response) => {
  const { title, author, isbn } = req.body ?? {};
  if (typeof title !== 'string' && typeof isbn !== 'string') {
    res.status(400).json({ error: 'Provide a book title or ISBN to search for covers.' });
    return;
  }
  const cleanTitle = typeof title === 'string' ? title.trim().slice(0, 140) : '';
  const cleanAuthor = typeof author === 'string' ? author.trim().slice(0, 100) : '';
  const cleanIsbn = typeof isbn === 'string' ? isbn.replace(/[^0-9Xx-]/g, '').slice(0, 20) : '';

  if (!cleanTitle && !cleanIsbn) {
    res.status(400).json({ error: 'Title or ISBN cannot be empty.' });
    return;
  }

  try {
    const params = new URLSearchParams();
    if (cleanIsbn) {
      params.set('isbn', cleanIsbn);
    } else {
      params.set('title', cleanTitle);
      if (cleanAuthor) params.set('author', cleanAuthor);
    }
    params.set('limit', '6');
    params.set('fields', 'title,author_name,cover_i,isbn,first_publish_year');

    const targetUrl = new URL(`https://openlibrary.org/search.json?${params.toString()}`);
    if (targetUrl.hostname !== 'openlibrary.org') {
      res.status(400).json({ error: 'Invalid upstream cover host.' });
      return;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 7000);
    const upstream = await fetch(targetUrl.toString(), {
      signal: controller.signal,
      headers: { 'User-Agent': 'RACLIB/1.0 (College Library Prototype)' },
    });
    clearTimeout(timeoutId);

    if (!upstream.ok) {
      res.status(502).json({ error: 'Book cover lookup service is temporarily unavailable.' });
      return;
    }
    const payload = (await upstream.json()) as {
      docs?: Array<{
        title?: string;
        author_name?: string[];
        cover_i?: number;
        first_publish_year?: number;
      }>;
    };

    const candidates = (payload.docs || [])
      .filter((doc) => typeof doc.cover_i === 'number' && doc.cover_i > 0)
      .slice(0, 4)
      .map((doc) => ({
        url: `https://covers.openlibrary.org/b/id/${doc.cover_i}-L.jpg`,
        title: doc.title || cleanTitle,
        author: Array.isArray(doc.author_name) ? doc.author_name[0] || '' : '',
        year: doc.first_publish_year ? String(doc.first_publish_year) : '',
        source: 'Open Library',
      }));

    res.json({ candidates });
  } catch {
    res.status(502).json({
      error:
        'Could not reach Open Library cover search. You can paste an HTTPS image URL or keep the default placeholder.',
    });
  }
});

interface CatalogItemInput {
  bookId: string;
  title: string;
  author: string;
  departmentName: string;
  rackId: string;
  shelfNumber: string;
  availability: string;
  subject?: string;
  publisher?: string;
  edition?: string;
  description?: string;
}

// Server-side Gemini AI Library Assistant (strictly grounded in Firestore catalogue)
apiApp.post('/api/ai/discover', requireMemberAuth, async (req: AuthenticatedRequest, res: Response) => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    res.status(503).json({
      aiConfigured: false,
      error:
        'AI Assistant is in standby mode because GEMINI_API_KEY is not configured yet. You can still use the smart search bar above to find books, racks, and availability.',
    });
    return;
  }

  const { question, catalog } = req.body ?? {};
  if (typeof question !== 'string' || question.trim().length < 2 || question.trim().length > 500) {
    res.status(400).json({ error: 'Please enter a question between 2 and 500 characters.' });
    return;
  }
  if (!Array.isArray(catalog)) {
    res.status(400).json({ error: 'Catalogue snapshot is required for grounded discovery.' });
    return;
  }

  const safeCatalog: CatalogItemInput[] = catalog
    .slice(0, 350)
    .filter((item): item is CatalogItemInput => Boolean(item && typeof item.bookId === 'string' && typeof item.title === 'string'))
    .map((item) => ({
      bookId: String(item.bookId).slice(0, 64),
      title: String(item.title).slice(0, 240),
      author: String(item.author || '').slice(0, 160),
      departmentName: String(item.departmentName || '').slice(0, 140),
      rackId: String(item.rackId || '').slice(0, 64),
      shelfNumber: String(item.shelfNumber || '').slice(0, 24),
      availability: String(item.availability || 'available').slice(0, 24),
      subject: item.subject ? String(item.subject).slice(0, 120) : '',
      publisher: item.publisher ? String(item.publisher).slice(0, 120) : '',
      edition: item.edition ? String(item.edition).slice(0, 48) : '',
      description: item.description ? String(item.description).slice(0, 300) : '',
    }));

  if (safeCatalog.length === 0) {
    res.json({
      answer:
        'The library catalogue currently has no books loaded. Once books are added by a librarian, I can help you locate them by subject, author, or department.',
      recommendedBookIds: [],
    });
    return;
  }

  const validBookIdSet = new Set(safeCatalog.map((b) => b.bookId));

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const systemInstruction = [
      'You are the RACLIB College Library Discovery Assistant.',
      'Your ONLY source of truth is the JSON catalogue provided in the prompt.',
      'STRICT RULES:',
      '1. NEVER invent or fabricate books, authors, ISBNs, availability statuses, rack IDs, or shelf numbers.',
      '2. Recommend ONLY books whose exact bookId appears in the provided catalogue JSON.',
      '3. Always state the exact verified availability ("available", "borrowed", or "maintenance"), Rack ID, and Shelf Number from the catalogue for each book you mention.',
      '4. If NO book in the catalogue matches the student question, explicitly state that no matching books were found in the current college library catalogue.',
      '5. Keep answers clear, concise, and helpful for college students (under 140 words).',
    ].join('\n');

    const prompt = `Student question: ${question.trim()}\n\nVerified Library Catalogue JSON:\n${JSON.stringify(safeCatalog)}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: {
              type: Type.STRING,
              description: 'Helpful plain-text answer grounded strictly in the provided catalogue.',
            },
            recommendedBookIds: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'Exact bookId strings from the provided catalogue that match the student query.',
            },
          },
          required: ['answer', 'recommendedBookIds'],
        },
      },
    });

    const rawText = (response.text ?? '').trim();
    let parsed: { answer?: string; recommendedBookIds?: string[] } = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = { answer: rawText || 'Unable to parse library assistant response.', recommendedBookIds: [] };
    }

    const verifiedIds = Array.isArray(parsed.recommendedBookIds)
      ? Array.from(new Set(parsed.recommendedBookIds.filter((id) => typeof id === 'string' && validBookIdSet.has(id))))
      : [];

    res.json({
      answer:
        typeof parsed.answer === 'string' && parsed.answer.trim()
          ? parsed.answer.trim()
          : 'No matching books found in the current library catalogue.',
      recommendedBookIds: verifiedIds,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (
      message.includes('PERMISSION_DENIED') ||
      message.includes('API_KEY_INVALID') ||
      message.includes('403') ||
      message.includes('400')
    ) {
      res.status(502).json({
        error:
          'The Gemini API key appears invalid or lacks permission. Please verify GEMINI_API_KEY in your environment settings.',
      });
      return;
    }
    if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      res.status(429).json({
        error: 'AI query rate limit reached right now. You can still use the smart search bar above or try again in a moment.',
      });
      return;
    }
    res.status(502).json({
      error: 'AI Assistant could not complete this request right now. Please use the smart search bar above.',
    });
  }
});

// Guarantee valid JSON on unknown /api/* routes instead of HTML 404 pages
apiApp.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Guarantee valid JSON on malformed JSON body or unhandled Express errors in /api/*
apiApp.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  const message = err instanceof Error ? err.message : 'Internal server error.';
  res.status(500).json({ error: message || 'Internal server error.' });
});
