import { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface BookCoverProps {
  title: string;
  author?: string;
  departmentName?: string;
  coverUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function BookCover({ title, author, departmentName, coverUrl, size = 'md' }: BookCoverProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const showImage = Boolean(coverUrl && coverUrl.trim().length > 0 && !imgFailed);

  const sizeClass =
    size === 'sm'
      ? 'w-14 h-20'
      : size === 'lg'
        ? 'w-full max-w-[260px] aspect-[3/4]'
        : 'w-full aspect-[3/4]';

  if (showImage) {
    return (
      <div className={`${sizeClass} relative overflow-hidden rounded-xl border border-[#B7A78C]/50 bg-[#D6C8B2] shrink-0 shadow-sm`}>
        <img
          src={coverUrl}
          alt={`Cover of ${title}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${sizeClass} relative overflow-hidden rounded-xl border border-[#B7A78C]/60 bg-gradient-to-br from-[#F5EFE4] via-[#E5DAC6] to-[#D6C8B2] flex flex-col justify-between p-4 text-[#232818] shrink-0`}
      aria-label={`Default placeholder cover for ${title}`}
    >
      <div className="flex items-center justify-between text-[#5C5142]">
        <BookOpen className={size === 'sm' ? 'w-3.5 h-3.5' : 'w-5 h-5'} />
        {size !== 'sm' && departmentName && (
          <span className="text-[11px] font-medium truncate max-w-[75%]">{departmentName}</span>
        )}
      </div>
      {size !== 'sm' && (
        <div className="space-y-1.5 my-auto">
          <p className="font-display font-semibold text-sm leading-snug text-[#343A25] line-clamp-4">{title}</p>
          {author && <p className="text-xs text-[#5C5142] truncate">{author}</p>}
        </div>
      )}
      {size !== 'sm' && (
        <div className="pt-2 border-t border-[#B7A78C]/60 text-[11px] text-[#5C5142]">
          RACLIB Catalogue
        </div>
      )}
    </div>
  );
}
