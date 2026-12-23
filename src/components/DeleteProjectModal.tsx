import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Project } from '../types';
import { ModalShell } from './ui';

interface DeleteProjectModalProps {
  project: Project | null;
  taskCount: number;
  onCancel: () => void;
  onConfirm: (deleteTasksToo: boolean) => void;
}

export function DeleteProjectModal({
  project,
  taskCount,
  onCancel,
  onConfirm,
}: DeleteProjectModalProps) {
  if (!project) return null;

  return (
    <ModalShell
      open={Boolean(project)}
      onClose={onCancel}
      title={`Delete “${project.name}”?`}
      maxWidth="max-w-md"
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 p-3 rounded-lg bg-rose-50/80 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/60">
          <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <p className="text-xs text-rose-900 dark:text-rose-200 leading-relaxed">
            This permanently removes the project along with its saved resources and deliverables.
            {taskCount > 0
              ? ` It currently has ${taskCount} associated task${taskCount === 1 ? '' : 's'}.`
              : ''}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          {taskCount > 0 ? (
            <>
              <button
                type="button"
                onClick={() => onConfirm(false)}
                className="w-full px-3.5 py-2 rounded-lg text-xs font-medium bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 hover:opacity-90 text-left"
              >
                Delete project only — keep {taskCount} task{taskCount === 1 ? '' : 's'} unassigned
              </button>
              <button
                type="button"
                onClick={() => onConfirm(true)}
                className="w-full px-3.5 py-2 rounded-lg text-xs font-medium border border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-300 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-left"
              >
                Delete project and all {taskCount} task{taskCount === 1 ? '' : 's'} (keeps external Google Calendar events)
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onConfirm(false)}
              className="w-full px-3.5 py-2 rounded-lg text-xs font-medium bg-rose-600 text-white hover:bg-rose-700"
            >
              Delete project
            </button>
          )}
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
