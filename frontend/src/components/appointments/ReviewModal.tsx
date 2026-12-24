import { Star } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Field, Textarea } from '@/components/ui/field';
import { Modal } from '@/components/ui/modal';
import { api } from '@/lib/api';
import { useApiMutation } from '@/lib/queries';
import { cn } from '@/lib/utils';
import type { Appointment } from '@/types/domain';

type Props = { appointment: Appointment | null; onClose: () => void };

export function ReviewModal({ appointment, onClose }: Props) {
  const { t } = useTranslation();
  const [score, setScore] = useState(0);
  const [comment, setComment] = useState('');
  const send = useApiMutation({
    request: () =>
      api('/reviews', { method: 'POST', body: { appointmentId: appointment?.id, score, ...(comment.trim() ? { comment: comment.trim() } : {}) } }),
    invalidate: ['/appointments', '/doctors'],
    successKey: 'review.sent',
    errorMap: { 409: t('review.already'), 400: t('review.notAllowed') },
    onSuccess: onClose,
  });

  return (
    <Modal open={appointment !== null} onClose={onClose} title={t('review.title')}>
      {appointment && (
        <div className="space-y-5">
          <p className="text-sm text-ink-soft">
            {appointment.doctor.firstName} {appointment.doctor.lastName} - {appointment.clinicMedicalService.medicalService.name}
          </p>
          <div role="radiogroup" aria-label={t('review.score')} className="flex gap-1">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={score === n}
                aria-label={t('review.stars', { count: n })}
                onClick={() => setScore(n)}
                className="rounded p-1"
              >
                <Star className={cn('h-8 w-8', n <= score ? 'fill-brass text-brass' : 'text-line')} aria-hidden />
              </button>
            ))}
          </div>
          <Field label={t('review.comment')}>
            {(id) => <Textarea id={id} rows={3} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />}
          </Field>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={onClose}>
              {t('common.back')}
            </Button>
            <Button disabled={score === 0} loading={send.isPending} onClick={() => send.mutate()}>
              {t('review.send')}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
