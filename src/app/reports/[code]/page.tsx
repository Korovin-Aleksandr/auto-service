import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';

import { getPublicReportPage } from '@/server/reports';
import { PageLoader } from '@/shared/ui/page-loader';
import { ReportScreen } from '@/views/report';

export const metadata: Metadata = {
  title: 'Отчёт по автомобилю — Auto-service',
  description: 'Цифровой отчёт по истории обслуживания автомобиля.',
  robots: { index: false, follow: false },
};

async function ReportContent({ params }: PageProps<'/reports/[code]'>) {
  await connection();
  const { code } = await params;
  const report = await getPublicReportPage(code);
  if (!report) notFound();
  return <ReportScreen report={report} />;
}

export default function PublicReportPage(props: PageProps<'/reports/[code]'>) {
  return (
    <Suspense fallback={<PageLoader label="Загрузка отчёта…" />}>
      <ReportContent {...props} />
    </Suspense>
  );
}
