import { useState } from 'react';
import { Bot, Send, X } from 'lucide-react';
import { apiFetchJson } from '../lib/apiClient';
import { auth } from '../lib/firebase';
import type { Book } from '../types';

interface AiAssistantWidgetProps {
  books: Book[];
  onSelectBook: (book: Book) => void;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  recommendedBooks?: Book[];
  isError?: boolean;
}

const SUGGESTED_PROMPTS = [
  'Find a Python book',
  'Show Artificial Intelligence books',
  'Available Data Science books',
  'Books by Reema Thareja',
];

export function AiAssistantWidget({ books, onSelectBook }: AiAssistantWidgetProps) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      sender: 'assistant',
      text: 'Ask me about RACLIB books by subject, author, department, or availability. Every answer is grounded strictly in the verified catalogue.',
    },
  ]);

  const sendQuestion = async (questionText: string) => {
    const q = questionText.trim();
    if (!q || loading) return;

    const userMsg: ChatMessage = {
      id: `u_${Date.now()}`,
      sender: 'user',
      text: q,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        throw new Error('Please sign in to use the RACLIB AI Assistant.');
      }

      // Send concise catalogue entries (up to 350 books)
      const catalogPayload = books.slice(0, 350).map((b) => ({
        bookId: b.bookId,
        title: b.title,
        author: b.author,
        departmentName: b.departmentName,
        rackId: b.rackId,
        shelfNumber: b.shelfNumber,
        availability: b.availability,
        subject: b.subject || '',
        publisher: b.publisher || '',
        edition: b.edition || '',
        description: b.description || '',
      }));

      const res = await apiFetchJson<{
        answer?: string;
        recommendedBookIds?: string[];
      }>('/api/ai/discover', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          question: q,
          catalog: catalogPayload,
        }),
      });

      const data = res.data;
      if (!res.ok) {
        throw new Error(data.error || 'AI Assistant could not answer right now.');
      }

      const matched = (data.recommendedBookIds || [])
        .map((id) => books.find((b) => b.bookId === id))
        .filter((b): b is Book => Boolean(b));

      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          sender: 'assistant',
          text: data.answer || 'No matching books found in the current library catalogue.',
          recommendedBooks: matched,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err_${Date.now()}`,
          sender: 'assistant',
          text: err instanceof Error ? err.message : 'Unable to reach the AI Assistant.',
          isError: true,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Open RACLIB AI Assistant"
          className="fixed bottom-5 right-5 z-40 h-12 px-4 rounded-2xl bg-[#343A25] text-[#EDE3D2] shadow-lg hover:bg-[#232818] transition-all hover:scale-[1.02] inline-flex items-center gap-2 text-sm font-medium border border-[#B7A78C]/40"
        >
          <Bot className="w-5 h-5" />
          <span className="hidden sm:inline whitespace-nowrap">RACLIB AI</span>
        </button>
      )}

      {open && (
        <div className="fixed bottom-5 right-5 z-50 w-[calc(100vw-2.5rem)] sm:w-[400px] max-h-[78vh] bg-[#F5EFE4] border border-[#B7A78C] rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          <div className="px-4 py-3 border-b border-[#B7A78C]/60 bg-[#D6C8B2]/75 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <Bot className="w-4 h-4 text-[#343A25] shrink-0" />
              <span className="font-display text-sm font-semibold text-[#343A25] truncate">
                RACLIB Discovery Assistant
              </span>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close AI Assistant"
              className="p-1.5 text-[#5C5142] hover:text-[#232818] rounded-lg hover:bg-[#B7A78C]/30 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#EDE3D2]/60">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.sender === 'user'
                      ? 'bg-[#343A25] text-[#EDE3D2]'
                      : msg.isError
                        ? 'bg-[#F3E2DC] border border-[#B87A68] text-[#6E2A1E]'
                        : 'bg-[#F5EFE4] border border-[#B7A78C]/50 text-[#232818]'
                  }`}
                >
                  {msg.text}
                </div>

                {msg.recommendedBooks && msg.recommendedBooks.length > 0 && (
                  <div className="mt-2 w-full space-y-1.5">
                    {msg.recommendedBooks.map((book) => (
                      <button
                        key={book.id}
                        type="button"
                        onClick={() => {
                          onSelectBook(book);
                          setOpen(false);
                        }}
                        className="w-full text-left p-2.5 bg-[#F5EFE4] border border-[#B7A78C]/60 rounded-xl hover:border-[#343A25] transition-colors"
                      >
                        <p className="text-xs font-semibold text-[#232818] truncate">{book.title}</p>
                        <p className="text-[11px] text-[#5C5142] mt-0.5 truncate">
                          {book.author} · <span className="font-mono-code">{book.rackId}/{book.shelfNumber}</span> ·{' '}
                          <span className={book.availability === 'available' ? 'text-[#343A25] font-semibold' : 'text-[#8C5B2D] font-semibold'}>
                            {book.availability === 'available' ? `${book.availableCopies ?? 1} available` : book.availability}
                          </span>
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="text-xs text-[#5C5142] py-1">Searching verified RACLIB catalogue...</div>
            )}
          </div>

          {messages.length <= 2 && (
            <div className="px-4 py-2 border-t border-[#B7A78C]/40 bg-[#E5DAC6]/60 flex flex-wrap gap-1.5">
              {SUGGESTED_PROMPTS.map((sample) => (
                <button
                  key={sample}
                  type="button"
                  onClick={() => void sendQuestion(sample)}
                  className="text-[11px] px-2.5 py-1 bg-[#F5EFE4] border border-[#B7A78C]/60 rounded-lg text-[#343A25] hover:border-[#343A25] transition-colors"
                >
                  {sample}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={handleSubmit} className="p-3 border-t border-[#B7A78C]/60 bg-[#F5EFE4] flex items-center gap-2">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about any subject, author, or book..."
              className="flex-1 px-3 py-2 text-xs bg-[#EDE3D2]/60 border border-[#B7A78C] rounded-xl text-[#232818] placeholder-[#5C5142]/70 focus:outline-none focus:border-[#343A25]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send question"
              className="p-2 bg-[#343A25] text-[#EDE3D2] rounded-xl hover:bg-[#232818] disabled:opacity-50 transition-colors shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
