import type { FriendWishWithWork } from '@libresca/data';
import { type RecoSurface, bookHref, editionCoverUrl } from '@libresca/domain';
import { useTranslations } from 'next-intl';
import Link from 'next/link';

import { BookCover } from '@/components/book-cover';
import { supabaseEnv } from '@/lib/supabase/env';

/** A friend's wishes (F2.7): the book, their note and "ci tiene molto". */
export function WishList({ wishes, from }: { wishes: FriendWishWithWork[]; from: RecoSurface }) {
  const t = useTranslations('friendTana');
  const { url } = supabaseEnv();
  return (
    <ul className="flex flex-col gap-3">
      {wishes.map((wish) => {
        const edition = wish.work.editions.find((item) => item.cover_source !== null) ?? null;
        const author = wish.work.authors[0]?.name;
        return (
          <li key={wish.id} className="flex items-start gap-3 ruled text-text">
            <BookCover title={wish.work.title} author={author} url={editionCoverUrl(edition, url)} size="small" />
            <div className="flex min-w-[0] flex-1 flex-col gap-1">
              <Link
                href={bookHref(wish.work_id, from)}
                className="type-title-s wrap-break-word underline decoration-2 underline-offset-4"
              >
                {wish.work.title}
              </Link>
              {author && <p className="type-small text-text-muted">{author}</p>}
              {wish.priority > 0 && (
                <span className="cut-corners self-start bg-honey px-2 py-1 type-label text-on-honey">{t('dear')}</span>
              )}
              {wish.note && <p className="type-note wrap-break-word">{wish.note}</p>}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
