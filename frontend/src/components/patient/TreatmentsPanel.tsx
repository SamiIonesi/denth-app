import { Download, FileUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Select } from '@/components/ui/field';
import { ConfirmModal } from '@/components/ui/modal';
import { Panel } from '@/components/ui/page-header';
import { Pagination } from '@/components/ui/pagination';
import { QueryState } from '@/components/ui/query-state';
import { api } from '@/lib/api';
import { useDocumentDownload } from '@/lib/documents';
import { formatDate } from '@/lib/format';
import { useApiMutation, usePaged } from '@/lib/queries';
import { DOCUMENT_TYPES, type MedicalDocument, type Treatment } from '@/types/domain';
import { TreatmentFormModal } from './TreatmentFormModal';
import { TreatmentSummary } from './TreatmentSummary';

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const PAGE_SIZE = 10;

function Documents({ treatment }: { treatment: Treatment }) {
  const { t } = useTranslation();
  const download = useDocumentDownload();
  const fileInput = useRef<HTMLInputElement>(null);
  const [type, setType] = useState<string>(DOCUMENT_TYPES[0]);
  const [removing, setRemoving] = useState<MedicalDocument | null>(null);

  const upload = useApiMutation({
    request: (file: File) => {
      const body = new FormData();
      body.append('type', type);
      body.append('file', file);
      return api(`/treatments/${treatment.id}/documents`, { method: 'POST', body });
    },
    invalidate: ['/treatments'],
    successKey: 'documents.uploaded',
    errorMap: { 400: t('documents.rejected'), 413: t('documents.tooBig') },
  });
  const remove = useApiMutation({
    request: (id: number) => api(`/documents/${id}`, { method: 'DELETE' }),
    invalidate: ['/treatments'],
    successKey: 'documents.removed',
    onSuccess: () => setRemoving(null),
  });

  const onPick = (file?: File) => {
    if (fileInput.current) fileInput.current.value = '';
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) return void toast.error(t('documents.tooBig'));
    upload.mutate(file);
  };

  return (
    <div className="mt-4 border-t border-line pt-4">
      <h4 className="mb-2 text-sm font-medium">{t('documents.title')}</h4>
      {treatment.medicalDocuments.length === 0 ? (
        <p className="text-sm text-ink-soft">{t('documents.none')}</p>
      ) : (
        <ul className="space-y-1.5">
          {treatment.medicalDocuments.map((doc) => (
            <li key={doc.id} className="flex items-center justify-between gap-2 text-sm">
              <span>
                {t(`documentType.${doc.type}`)} <span className="text-ink-soft">({formatDate(doc.uploadedAt)})</span>
              </span>
              <span className="flex gap-1">
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t('documents.download')}
                  onClick={() => void download(doc)}
                >
                  <Download className="h-4 w-4" aria-hidden />
                </Button>
                <Button size="sm" variant="ghost" aria-label={t('common.delete')} onClick={() => setRemoving(doc)}>
                  <Trash2 className="h-4 w-4" aria-hidden />
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Select aria-label={t('documents.type')} className="h-9 w-auto" value={type} onChange={(e) => setType(e.target.value)}>
          {DOCUMENT_TYPES.map((d) => (
            <option key={d} value={d}>
              {t(`documentType.${d}`)}
            </option>
          ))}
        </Select>
        <input ref={fileInput} type="file" hidden accept="application/pdf,image/png,image/jpeg" onChange={(e) => onPick(e.target.files?.[0])} />
        <Button size="sm" variant="secondary" loading={upload.isPending} onClick={() => fileInput.current?.click()}>
          <FileUp className="h-4 w-4" aria-hidden />
          {t('documents.upload')}
        </Button>
      </div>
      <ConfirmModal
        open={removing !== null}
        title={t('documents.removeTitle')}
        text={t('documents.removeText')}
        confirmLabel={t('common.delete')}
        loading={remove.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </div>
  );
}

export function TreatmentsPanel({ patientId }: { patientId: number }) {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Treatment | null | 'new'>(null);
  const [removing, setRemoving] = useState<Treatment | null>(null);
  const list = usePaged<Treatment>('/treatments', { patientId, page, limit: PAGE_SIZE });

  const remove = useApiMutation({
    request: (id: number) => api(`/treatments/${id}`, { method: 'DELETE' }),
    invalidate: ['/treatments'],
    successKey: 'treatments.removed',
    errorMap: { 409: t('treatments.lockedDelete') },
    onSuccess: () => setRemoving(null),
  });

  return (
    <Panel
      title={t('treatments.title')}
      action={
        <Button size="sm" onClick={() => setEditing('new')}>
          <Plus className="h-4 w-4" aria-hidden />
          {t('treatments.new')}
        </Button>
      }
    >
      <QueryState query={list}>
        {(result) =>
          result.data.length === 0 ? (
            <p className="text-ink-soft">{t('treatments.none')}</p>
          ) : (
            <>
              <ul className="space-y-4">
                {result.data.map((tr) => (
                  <TreatmentSummary
                    key={tr.id}
                    treatment={tr}
                    actions={
                      <>
                        <Button size="sm" variant="ghost" aria-label={t('common.edit')} onClick={() => setEditing(tr)}>
                          <Pencil className="h-4 w-4" aria-hidden />
                        </Button>
                        <Button size="sm" variant="ghost" aria-label={t('common.delete')} onClick={() => setRemoving(tr)}>
                          <Trash2 className="h-4 w-4" aria-hidden />
                        </Button>
                      </>
                    }
                  >
                    <Documents treatment={tr} />
                  </TreatmentSummary>
                ))}
              </ul>
              <Pagination page={page} total={result.total} limit={PAGE_SIZE} onPage={setPage} />
            </>
          )
        }
      </QueryState>

      <TreatmentFormModal
        open={editing !== null}
        onClose={() => setEditing(null)}
        patientId={patientId}
        treatment={editing === 'new' ? null : editing}
      />
      <ConfirmModal
        open={removing !== null}
        title={t('treatments.removeTitle')}
        text={t('treatments.removeText')}
        confirmLabel={t('common.delete')}
        loading={remove.isPending}
        onClose={() => setRemoving(null)}
        onConfirm={() => removing && remove.mutate(removing.id)}
      />
    </Panel>
  );
}
