import { useState } from 'react';
import { Check, ImageOff, Link2, Search, Upload, X } from 'lucide-react';
import { apiFetchJson } from '../lib/apiClient';
import { auth } from '../lib/firebase';
import { DEFAULT_SHELVES, toFirestoreSafeId, validateHttpCoverUrl } from '../lib/constants';
import { saveBook } from '../lib/firestoreService';
import type { Book, BookAvailability, CoverCandidate, Department, Rack } from '../types';
import { BookCover } from './BookCover';

interface AdminBookEditorProps {
  departments: Department[];
  racks: Rack[];
  nextPhysicalOrder: number;
  editingBook: Book | null;
  actor: { uid: string; email: string; name: string; role: 'admin' | 'super_admin' };
  onSaved: () => Promise<void>;
  onCancel: () => void;
}

export function AdminBookEditor({
  departments,
  racks,
  nextPhysicalOrder,
  editingBook,
  actor,
  onSaved,
  onCancel,
}: AdminBookEditorProps) {
  const isNew = !editingBook;

  const [bookId, setBookId] = useState(editingBook?.bookId || '');
  const [title, setTitle] = useState(editingBook?.title || '');
  const [author, setAuthor] = useState(editingBook?.author || '');
  const [subject, setSubject] = useState(editingBook?.subject || '');
  const [departmentId, setDepartmentId] = useState(
    editingBook?.departmentId || departments[0]?.id || 'dept-01'
  );

  const deptRacks = racks.filter((r) => r.departmentId === departmentId);
  const [rackId, setRackId] = useState(
    editingBook?.rackId || deptRacks[0]?.id || racks[0]?.id || ''
  );
  const [shelfNumber, setShelfNumber] = useState(editingBook?.shelfNumber || 'S1');
  const [physicalOrderIndex, setPhysicalOrderIndex] = useState(
    editingBook?.physicalOrderIndex ?? nextPhysicalOrder
  );
  const [edition, setEdition] = useState(editingBook?.edition || '');
  const [publisher, setPublisher] = useState(editingBook?.publisher || '');
  const [publicationYear, setPublicationYear] = useState(editingBook?.publicationYear || '');
  const [isbn, setIsbn] = useState(editingBook?.isbn || '');
  const [totalCopies, setTotalCopies] = useState<number>(editingBook?.totalCopies ?? 3);
  const [availableCopies, setAvailableCopies] = useState<number>(editingBook?.availableCopies ?? 3);
  const [description, setDescription] = useState(editingBook?.description || '');
  const [availability, setAvailability] = useState<BookAvailability>(
    editingBook?.availability || 'available'
  );
  const [isSampleData, setIsSampleData] = useState<boolean>(editingBook?.isSampleData ?? false);

  // Hybrid cover workflow: never store unconfirmed image URLs
  const [confirmedCoverUrl, setConfirmedCoverUrl] = useState(editingBook?.coverUrl || '');
  const [customCoverUrlInput, setCustomCoverUrlInput] = useState(editingBook?.coverUrl || '');
  const [coverStatus, setCoverStatus] = useState<'confirmed' | 'placeholder'>(
    editingBook?.coverStatus || (editingBook?.coverUrl ? 'confirmed' : 'placeholder')
  );
  const [candidates, setCandidates] = useState<CoverCandidate[]>([]);
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverMessage, setCoverMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const selectedRackObj = racks.find((r) => r.id === rackId);
  const shelfOptions = selectedRackObj?.shelves?.length ? selectedRackObj.shelves : DEFAULT_SHELVES;

  const handleDeptChange = (newDeptId: string) => {
    setDepartmentId(newDeptId);
    const matching = racks.filter((r) => r.departmentId === newDeptId);
    if (matching.length > 0) {
      setRackId(matching[0].id);
      setShelfNumber(matching[0].shelves[0] || 'S1');
    }
  };

  const handleAutoSearchCover = async () => {
    if (!title.trim() && !isbn.trim()) {
      setCoverMessage('Enter a book title or ISBN first so we can search for matching cover candidates.');
      return;
    }
    setCoverBusy(true);
    setCoverMessage('');
    setCandidates([]);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Authentication required.');
      const res = await apiFetchJson<{ candidates?: CoverCandidate[] }>('/api/books/search-cover', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ title, author, isbn }),
      });
      const data = res.data;
      if (!res.ok) throw new Error(data.error || 'Cover search failed.');
      if (!data.candidates || data.candidates.length === 0) {
        setCoverMessage('No matching cover image found online. Paste an HTTPS cover URL, upload from your computer, or keep the default placeholder.');
      } else {
        setCandidates(data.candidates);
        setCoverMessage('Select and confirm the exact matching cover below, or ignore if none match.');
      }
    } catch (err) {
      setCoverMessage(err instanceof Error ? err.message : 'Cover lookup error.');
    } finally {
      setCoverBusy(false);
    }
  };

  const handleApplyCoverUrl = () => {
    setCoverMessage('');
    try {
      const cleanUrl = validateHttpCoverUrl(customCoverUrlInput);
      if (!cleanUrl) {
        setConfirmedCoverUrl('');
        setCoverStatus('placeholder');
        setCoverMessage('Cleared cover URL; using default placeholder.');
        return;
      }
      setConfirmedCoverUrl(cleanUrl);
      setCoverStatus('confirmed');
      setCandidates([]);
      setCoverMessage('Confirmed cover image URL.');
    } catch (err) {
      setCoverMessage(err instanceof Error ? err.message : 'Invalid cover URL.');
    }
  };

  const handleManualFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setCoverMessage('Please choose a JPG, PNG, or WebP image file.');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setCoverMessage('Cover image must be under 3 MB.');
      return;
    }

    setCoverBusy(true);
    setCoverMessage('');
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read image file.'));
        reader.readAsDataURL(file);
      });

      const token = await auth.currentUser?.getIdToken();
      if (!token) throw new Error('Authentication required.');

      const res = await apiFetchJson<{ coverUrl?: string }>('/api/uploads/cover', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          filename: bookId || title || 'book_cover',
          dataUrl,
        }),
      });
      const data = res.data;
      if (!res.ok || !data.coverUrl) {
        throw new Error(data.error || 'Image upload failed.');
      }
      setConfirmedCoverUrl(data.coverUrl);
      setCustomCoverUrlInput(data.coverUrl);
      setCoverStatus('confirmed');
      setCandidates([]);
      setCoverMessage('Uploaded and confirmed custom cover image.');
    } catch (err) {
      setCoverMessage(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setCoverBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!bookId.trim() || !title.trim() || !author.trim()) {
      setError('Book ID, Title, and Author are required.');
      return;
    }
    if (!rackId.trim()) {
      setError('Please configure or select a Rack ID first.');
      return;
    }
    const cleanTotal = Math.max(0, Math.floor(Number(totalCopies) || 0));
    const cleanAvail = Math.max(0, Math.min(cleanTotal, Math.floor(Number(availableCopies) || 0)));

    const dept = departments.find((d) => d.id === departmentId);
    const docId = editingBook?.id || toFirestoreSafeId(bookId);

    setSaving(true);
    try {
      await saveBook(
        {
          id: docId,
          bookId: bookId.trim(),
          title: title.trim(),
          author: author.trim(),
          description: description.trim(),
          departmentId,
          departmentName: dept?.name || 'General',
          rackId,
          shelfNumber: shelfNumber.trim() || 'S1',
          physicalOrderIndex: Number(physicalOrderIndex) || 0,
          edition: edition.trim(),
          publisher: publisher.trim(),
          publicationYear: publicationYear.trim(),
          isbn: isbn.trim(),
          subject: subject.trim(),
          totalCopies: cleanTotal,
          availableCopies: cleanAvail,
          coverUrl: coverStatus === 'confirmed' ? confirmedCoverUrl : '',
          coverStatus,
          availability,
          currentBorrowId: editingBook?.currentBorrowId || '',
          currentBorrowerRoll: editingBook?.currentBorrowerRoll || '',
          isSampleData,
        },
        isNew,
        actor
      );
      await onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save book.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-[#F5EFE4]/90 border border-[#B7A78C]/70 rounded-2xl p-6 space-y-6 shadow-sm">
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#B7A78C]/50">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#343A25]">
            {isNew ? 'Add New Book to RACLIB' : `Edit Book: ${editingBook.bookId}`}
          </h2>
          <p className="text-xs text-[#5C5142] mt-0.5">
            Physical order is preserved for rack arrangement; students automatically browse alphabetically.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="px-3.5 py-2 text-xs font-medium text-[#343A25] border border-[#B7A78C] rounded-xl hover:bg-[#D6C8B2]/70"
        >
          Cancel
        </button>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl border border-[#B87A68] bg-[#F3E2DC] text-xs text-[#6E2A1E]">{error}</div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Book metadata fields */}
        <div className="lg:col-span-8 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#343A25] mb-1">Book ID *</label>
              <input
                type="text"
                value={bookId}
                onChange={(e) => setBookId(e.target.value)}
                disabled={!isNew}
                placeholder="e.g. BK-AIML-021"
                className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl font-mono-code disabled:opacity-60"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#343A25] mb-1">Title *</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Full book title"
                className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#343A25] mb-1">Author *</label>
              <input
                type="text"
                value={author}
                onChange={(e) => setAuthor(e.target.value)}
                placeholder="Author name(s)"
                className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#343A25] mb-1">Subject / Keywords</label>
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="e.g. Python, Machine Learning"
                className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#343A25] mb-1">Department *</label>
              <select
                value={departmentId}
                onChange={(e) => handleDeptChange(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
              >
                {departments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.order}. {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#343A25] mb-1">Physical Order #</label>
              <input
                type="number"
                min={0}
                value={physicalOrderIndex}
                onChange={(e) => setPhysicalOrderIndex(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#343A25] mb-1">Rack ID *</label>
              <select
                value={rackId}
                onChange={(e) => setRackId(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl font-mono-code"
              >
                {racks.length === 0 && <option value="">No racks configured</option>}
                {racks.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.rackCode} ({r.departmentName})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#343A25] mb-1">Shelf Number *</label>
              <select
                value={shelfNumber}
                onChange={(e) => setShelfNumber(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl font-mono-code"
              >
                {shelfOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#343A25] mb-1">Status Mode</label>
              <select
                value={availability}
                onChange={(e) => setAvailability(e.target.value as BookAvailability)}
                className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
              >
                <option value="available">Active (Computed from copies)</option>
                <option value="borrowed">Borrowed (0 copies)</option>
                <option value="maintenance">Maintenance</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#343A25] mb-1">Total Copies *</label>
              <input
                type="number"
                min={0}
                max={500}
                value={totalCopies}
                onChange={(e) => {
                  const nextTotal = Math.max(0, Number(e.target.value) || 0);
                  setTotalCopies(nextTotal);
                  if (availableCopies > nextTotal) setAvailableCopies(nextTotal);
                }}
                className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#343A25] mb-1">Available Copies *</label>
              <input
                type="number"
                min={0}
                max={totalCopies}
                value={availableCopies}
                onChange={(e) =>
                  setAvailableCopies(Math.max(0, Math.min(totalCopies, Number(e.target.value) || 0)))
                }
                className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#343A25] mb-1">Edition</label>
              <input
                type="text"
                value={edition}
                onChange={(e) => setEdition(e.target.value)}
                placeholder="e.g. 2nd Edition"
                className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#343A25] mb-1">Pub. Year</label>
              <input
                type="text"
                value={publicationYear}
                onChange={(e) => setPublicationYear(e.target.value)}
                placeholder="e.g. 2022"
                className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#343A25] mb-1">Publisher (Optional)</label>
              <input
                type="text"
                value={publisher}
                onChange={(e) => setPublisher(e.target.value)}
                placeholder="e.g. Oxford University Press"
                className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#343A25] mb-1">ISBN (Optional, verified only)</label>
              <input
                type="text"
                value={isbn}
                onChange={(e) => setIsbn(e.target.value)}
                placeholder="Leave blank if unverified"
                className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl font-mono-code"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#343A25] mb-1">Description (Optional)</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief overview of topics covered in this textbook..."
              className="w-full px-3 py-2 text-sm bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl"
            />
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-[#5C5142]">
            <input
              type="checkbox"
              checked={isSampleData}
              onChange={(e) => setIsSampleData(e.target.checked)}
              className="rounded border-[#B7A78C] accent-[#343A25]"
            />
            Mark as DEMO / SAMPLE DATA (uncheck for verified college library books)
          </label>
        </div>

        {/* Hybrid Book Cover System */}
        <div className="lg:col-span-4 space-y-4 border-t lg:border-t-0 lg:border-l border-[#B7A78C]/50 pt-6 lg:pt-0 lg:pl-6">
          <div>
            <h3 className="font-display text-sm font-semibold text-[#343A25]">Hybrid Book Cover</h3>
            <p className="text-xs text-[#5C5142] mt-0.5">
              Auto-search candidates require explicit confirmation, or upload a cover from your computer.
            </p>
          </div>

          <div className="w-40 mx-auto lg:mx-0">
            <BookCover
              title={title || 'Untitled Book'}
              author={author}
              coverUrl={coverStatus === 'confirmed' ? confirmedCoverUrl : ''}
            />
          </div>

          <div className="text-xs text-[#5C5142]">
            Status:{' '}
            <strong className="text-[#343A25]">
              {coverStatus === 'confirmed' && confirmedCoverUrl ? 'Confirmed Cover' : 'Default Placeholder'}
            </strong>
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              disabled={coverBusy}
              onClick={() => void handleAutoSearchCover()}
              className="w-full px-3 py-2 text-xs font-medium bg-[#343A25] text-[#EDE3D2] rounded-xl hover:bg-[#232818] disabled:opacity-50 inline-flex items-center justify-center gap-2"
            >
              <Search className="w-3.5 h-3.5" />
              {coverBusy ? 'Searching...' : 'Auto-Search Possible Cover'}
            </button>

            <label className="w-full px-3 py-2 text-xs font-medium bg-[#EDE3D2]/60 border border-[#B7A78C] text-[#343A25] rounded-xl hover:bg-[#D6C8B2]/70 inline-flex items-center justify-center gap-2 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Upload Cover from Computer
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(e) => void handleManualFileUpload(e)}
                className="hidden"
              />
            </label>

            <div className="pt-1 space-y-1.5">
              <label className="block text-[11px] font-medium text-[#5C5142]">
                Or paste HTTPS Cover Image URL
              </label>
              <div className="flex gap-1.5">
                <input
                  type="url"
                  value={customCoverUrlInput}
                  onChange={(e) => setCustomCoverUrlInput(e.target.value)}
                  placeholder="https://covers.openlibrary.org/..."
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleApplyCoverUrl}
                  className="px-2.5 py-1.5 text-xs font-medium bg-[#D6C8B2] text-[#343A25] border border-[#B7A78C] rounded-lg hover:bg-[#B7A78C]/70 inline-flex items-center gap-1 shrink-0"
                >
                  <Link2 className="w-3 h-3" />
                  Apply
                </button>
              </div>
            </div>

            {coverStatus === 'confirmed' && confirmedCoverUrl && (
              <button
                type="button"
                onClick={() => {
                  setConfirmedCoverUrl('');
                  setCustomCoverUrlInput('');
                  setCoverStatus('placeholder');
                  setCoverMessage('Switched to default book placeholder.');
                }}
                className="w-full px-3 py-2 text-xs font-medium text-[#5C5142] border border-[#B7A78C]/60 rounded-xl hover:bg-[#EDE3D2]/70 inline-flex items-center justify-center gap-2"
              >
                <ImageOff className="w-3.5 h-3.5" />
                Use Default Placeholder
              </button>
            )}
          </div>

          {coverMessage && (
            <p className="text-xs text-[#5C5142] leading-relaxed bg-[#EDE3D2]/70 border border-[#B7A78C]/60 rounded-xl p-2.5">
              {coverMessage}
            </p>
          )}

          {candidates.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#343A25]">Confirm Matching Candidate</p>
              <div className="grid grid-cols-2 gap-2">
                {candidates.map((cand) => (
                  <div
                    key={cand.url}
                    className="border border-[#B7A78C]/60 rounded-xl p-2 bg-[#EDE3D2]/60 flex flex-col justify-between gap-2"
                  >
                    <img
                      src={cand.url}
                      alt={cand.title}
                      referrerPolicy="no-referrer"
                      className="w-full aspect-[3/4] object-cover rounded-lg border border-[#B7A78C]/40 bg-[#F5EFE4]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmedCoverUrl(cand.url);
                        setCustomCoverUrlInput(cand.url);
                        setCoverStatus('confirmed');
                        setCandidates([]);
                        setCoverMessage('Cover confirmed by administrator.');
                      }}
                      className="w-full py-1.5 text-[11px] font-medium bg-[#343A25] text-[#EDE3D2] rounded-lg hover:bg-[#232818] inline-flex items-center justify-center gap-1"
                    >
                      <Check className="w-3 h-3" />
                      Confirm
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setCandidates([])}
                className="text-xs text-[#5C5142] hover:text-[#343A25] inline-flex items-center gap-1"
              >
                <X className="w-3 h-3" /> Dismiss candidates
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="pt-4 border-t border-[#B7A78C]/50 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-xs font-medium text-[#343A25] border border-[#B7A78C] rounded-xl hover:bg-[#D6C8B2]/60"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2 text-xs font-medium bg-[#343A25] text-[#EDE3D2] rounded-xl hover:bg-[#232818] disabled:opacity-50"
        >
          {saving ? 'Saving Book...' : isNew ? 'Save Book to RACLIB' : 'Update Book Record'}
        </button>
      </div>
    </form>
  );
}
