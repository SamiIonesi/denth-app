import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { apiDownload } from './api';
import { apiErrorMessage } from './errors';
import type { MedicalDocument } from '@/types/domain';

/**
 * Browsers cannot send the token with a plain link, so the file is fetched with the API client
 * and saved from a blob. Doctors and patients download the same way.
 */
export function useDocumentDownload() {
  const { t } = useTranslation();
  return async (doc: MedicalDocument) => {
    try {
      const { blob, filename } = await apiDownload(`/documents/${doc.id}/download`);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename ?? `${doc.type}_${doc.id}`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      toast.error(apiErrorMessage(error, t));
    }
  };
}
