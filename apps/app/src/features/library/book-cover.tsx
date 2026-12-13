import { useEffect, useState } from "react";
import type { Book } from "../../data/types";

export function BookCover({ book }: { book: Pick<Book, "title" | "author" | "cover"> }) {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!book.cover) {
      setUrl(undefined);
      return;
    }
    const next = URL.createObjectURL(book.cover);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [book.cover]);

  if (url) return <img src={url} alt="" className="size-full object-cover" loading="lazy" />;
  return (
    <div
      aria-hidden="true"
      className="flex size-full flex-col justify-between bg-gradient-to-br from-stone-500 to-teal-700 p-3 text-white"
    >
      <span className="line-clamp-5 font-reading text-lg font-semibold leading-snug">{book.title}</span>
      {book.author && <span className="line-clamp-1 text-xs opacity-85">{book.author}</span>}
    </div>
  );
}
