import { CloudEditorHost } from '@/components/cloud-editor-host';
import { requireUsablePage } from '@/server/page-auth';

export const dynamic = 'force-dynamic';

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireUsablePage(`/projects/${id}`);
  return <CloudEditorHost projectId={id} />;
}
