import { getTranslations } from 'next-intl/server';

import { buttonClasses } from '@/components/button';

const card = 'flex flex-col gap-3 rounded-card border-(length:--border-ink) border-border bg-surface-raised p-4';

/** "I tuoi dati": downloads the whole library (`GET /api/v1/export`, F1.9). */
export async function ExportData() {
  const t = await getTranslations('me.export');
  return (
    <section aria-labelledby="export-heading" className={card}>
      <h2 id="export-heading" className="type-heading text-text">
        {t('heading')}
      </h2>
      <p className="type-body text-text-muted">{t('intro')}</p>
      <div className="flex flex-wrap gap-3">
        {/* A plain link: the browser downloads the file, no client code needed. */}
        <a href="/api/v1/export?format=csv" download className={buttonClasses('secondary')}>
          {t('csv')}
        </a>
        <a href="/api/v1/export?format=json" download className={buttonClasses('quiet')}>
          {t('json')}
        </a>
      </div>
      <p className="type-small text-text-muted">{t('note')}</p>
    </section>
  );
}
