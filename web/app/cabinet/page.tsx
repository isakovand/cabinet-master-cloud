import { CabinetDashboard } from '@/components/cabinet-dashboard';
import { requireUsablePage } from '@/server/page-auth';

export const dynamic = 'force-dynamic';

export default async function CabinetPage() {
  await requireUsablePage('/cabinet');
  return <CabinetDashboard />;
}
