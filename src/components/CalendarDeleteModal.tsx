import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { PendingCalendarDelete } from '../types';
import { ModalShell } from './ui';

interface CalendarDeleteModalProps {
  pending: PendingCalendarDelete | null;
  onCancel: () => void;
  onConfirm: (alsoDeleteExternalEvent: boolean) => void;
}

export function CalendarDeleteModal({
  pending,
  onCancel,
  onConfirm,
}: CalendarDeleteModalProps) {
  if (!pending) return null;

  const verb = pending.action === 'delete' ? 'delete' : 'archive';

  return (
    <ModalShell
      open={Boolean(pending)}
      onClose={onCancel}
      title={`Confirm ${verb} & Google Calendar event`}
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs text-amber-900 dark:text-amber-200 leading-relaxed">
            <strong>{pending.task.title}</strong> is linked to an event in Google Calendar. External calendar events are never deleted silently.
          </p>
        </div>

        <p className="text-xs text-stone-600 dark:text-stone-400">
          Choose how you would like to handle the linked Google Calendar event when you {verb} this task:
        </p>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => onConfirm(false)}
            className="w-full px-3.5 py-2 rounded-lg text-xs font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 hover:opacity-90 text-left"
          >
            {pending.action === 'delete' ? 'Delete task only' : 'Archive task only'} — keep Google Calendar event
          </button>
          <button
            type="button"
            onClick={() => onConfirm(true)}
            className="w-full px-3.5 py-2 rounded-lg text-xs font-medium border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-left"
          >
            {pending.action === 'delete' ? 'Delete task' : 'Archive task'} AND delete event from Google Calendar
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="w-full px-3.5 py-2 rounded-lg text-xs font-medium text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800"
          >
            Cancel
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
