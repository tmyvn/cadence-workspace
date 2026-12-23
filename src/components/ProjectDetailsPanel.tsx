import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  PackageCheck,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  DeliverableStatus,
  Project,
  ProjectDeliverable,
  ProjectResource,
} from '../types';
import { formatShortDate } from '../utils/dates';

interface ProjectDetailsPanelProps {
  project: Project;
  onAddResource: (
    projectId: string,
    input: { title: string; url?: string; note?: string }
  ) => void;
  onUpdateResource: (
    projectId: string,
    resourceId: string,
    patch: Partial<ProjectResource>
  ) => void;
  onDeleteResource: (projectId: string, resourceId: string) => void;
  onAddDeliverable: (
    projectId: string,
    input: { title: string; dueDate?: string; note?: string }
  ) => ProjectDeliverable;
  onUpdateDeliverable: (
    projectId: string,
    deliverableId: string,
    patch: Partial<ProjectDeliverable>
  ) => void;
  onDeleteDeliverable: (projectId: string, deliverableId: string) => void;
}

const DELIVERABLE_STATUS_ORDER: DeliverableStatus[] = [
  'planned',
  'in_progress',
  'delivered',
];

const DELIVERABLE_STATUS_LABEL: Record<DeliverableStatus, string> = {
  planned: 'Planned',
  in_progress: 'In Progress',
  delivered: 'Delivered',
};

const DELIVERABLE_STATUS_STYLE: Record<DeliverableStatus, string> = {
  planned:
    'bg-stone-100 text-stone-600 border-stone-200 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700',
  in_progress:
    'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-900',
  delivered:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900',
};

const REWARD_MESSAGES = [
  'New deliverable locked in — tangible outcome on the board.',
  'Deliverable added — clear milestones make progress real.',
  'Milestone defined — another concrete step forward.',
];

const CELEBRATION_PARTICLES = [
  { x: -64, y: -34, color: '#4F46E5', delay: 0 },
  { x: -38, y: -52, color: '#059669', delay: 30 },
  { x: -12, y: -58, color: '#D97706', delay: 60 },
  { x: 18, y: -54, color: '#0D9488', delay: 20 },
  { x: 46, y: -46, color: '#E11D48', delay: 50 },
  { x: 68, y: -28, color: '#4F46E5', delay: 80 },
  { x: -50, y: -16, color: '#D97706', delay: 40 },
  { x: 52, y: -14, color: '#059669', delay: 70 },
];

function normalizeUrl(raw?: string): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export function ProjectDetailsPanel({
  project,
  onAddResource,
  onUpdateResource,
  onDeleteResource,
  onAddDeliverable,
  onUpdateDeliverable,
  onDeleteDeliverable,
}: ProjectDetailsPanelProps) {
  const [expanded, setExpanded] = useState(true);

  // Resource form state
  const [addingResource, setAddingResource] = useState(false);
  const [resTitle, setResTitle] = useState('');
  const [resUrl, setResUrl] = useState('');
  const [resNote, setResNote] = useState('');
  const [editingResId, setEditingResId] = useState<string | null>(null);

  // Deliverable form state
  const [addingDeliverable, setAddingDeliverable] = useState(false);
  const [delTitle, setDelTitle] = useState('');
  const [delDueDate, setDelDueDate] = useState('');
  const [delNote, setDelNote] = useState('');
  const [editingDelId, setEditingDelId] = useState<string | null>(null);

  // Reward celebration state when adding (or completing) a deliverable
  const [celebration, setCelebration] = useState<{
    key: number;
    title: string;
    message: string;
    deliverableId: string;
  } | null>(null);

  useEffect(() => {
    if (!celebration) return;
    const timer = window.setTimeout(() => setCelebration(null), 2800);
    return () => window.clearTimeout(timer);
  }, [celebration]);

  const resources = project.resources || [];
  const deliverables = project.deliverables || [];
  const deliveredCount = deliverables.filter((d) => d.status === 'delivered').length;

  function submitResource(e: React.FormEvent) {
    e.preventDefault();
    const title = resTitle.trim();
    if (!title) return;
    const url = normalizeUrl(resUrl);
    const note = resNote.trim() || undefined;
    if (editingResId) {
      onUpdateResource(project.id, editingResId, { title, url, note });
      setEditingResId(null);
    } else {
      onAddResource(project.id, { title, url, note });
    }
    setResTitle('');
    setResUrl('');
    setResNote('');
    setAddingResource(false);
  }

  function startEditResource(res: ProjectResource) {
    setEditingResId(res.id);
    setResTitle(res.title);
    setResUrl(res.url || '');
    setResNote(res.note || '');
    setAddingResource(true);
  }

  function submitDeliverable(e: React.FormEvent) {
    e.preventDefault();
    const title = delTitle.trim();
    if (!title) return;
    const dueDate = delDueDate || undefined;
    const note = delNote.trim() || undefined;

    if (editingDelId) {
      onUpdateDeliverable(project.id, editingDelId, { title, dueDate, note });
      setEditingDelId(null);
    } else {
      const created = onAddDeliverable(project.id, { title, dueDate, note });
      const msg =
        REWARD_MESSAGES[deliverables.length % REWARD_MESSAGES.length];
      setCelebration({
        key: Date.now(),
        title: created.title,
        message: msg,
        deliverableId: created.id,
      });
    }
    setDelTitle('');
    setDelDueDate('');
    setDelNote('');
    setAddingDeliverable(false);
  }

  function startEditDeliverable(del: ProjectDeliverable) {
    setEditingDelId(del.id);
    setDelTitle(del.title);
    setDelDueDate(del.dueDate || '');
    setDelNote(del.note || '');
    setAddingDeliverable(true);
  }

  function cycleDeliverableStatus(del: ProjectDeliverable) {
    const idx = DELIVERABLE_STATUS_ORDER.indexOf(del.status);
    const next =
      DELIVERABLE_STATUS_ORDER[(idx + 1) % DELIVERABLE_STATUS_ORDER.length];
    onUpdateDeliverable(project.id, del.id, {
      status: next,
      deliveredAt: next === 'delivered' ? new Date().toISOString() : undefined,
    });
    if (next === 'delivered') {
      setCelebration({
        key: Date.now(),
        title: del.title,
        message: 'Deliverable marked delivered — well done!',
        deliverableId: del.id,
      });
    }
  }

  return (
    <section className="rounded-xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900 overflow-hidden">
      {/* Compact collapsible header */}
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-4 py-2.5 bg-stone-50/70 dark:bg-stone-950/40 flex items-center justify-between gap-3 text-left hover:bg-stone-100/70 dark:hover:bg-stone-800/40 transition-colors"
      >
        <div className="flex items-center gap-2 text-xs font-semibold text-stone-700 dark:text-stone-300">
          {expanded ? (
            <ChevronDown className="w-3.5 h-3.5 text-stone-400" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5 text-stone-400" />
          )}
          <span>Key Resources & Deliverables</span>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
          <span>
            {resources.length} resource{resources.length === 1 ? '' : 's'}
          </span>
          <span>·</span>
          <span>
            {deliveredCount}/{deliverables.length} deliverable
            {deliverables.length === 1 ? '' : 's'}
          </span>
        </div>
      </button>

      {expanded && (
        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-stone-200/80 dark:divide-stone-800 border-t border-stone-200/80 dark:border-stone-800">
          {/* LEFT: Key Resources */}
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                <BookOpen className="w-3.5 h-3.5" />
                <span>Key Resources</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingResId(null);
                  setResTitle('');
                  setResUrl('');
                  setResNote('');
                  setAddingResource((v) => !v);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100"
              >
                <Plus className="w-3.5 h-3.5" />
                Add resource
              </button>
            </div>

            {addingResource && (
              <form
                onSubmit={submitResource}
                className="p-3 rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 space-y-2"
              >
                <input
                  type="text"
                  autoFocus
                  required
                  value={resTitle}
                  onChange={(e) => setResTitle(e.target.value)}
                  placeholder="Resource title (e.g. Research doc, Spec, Reference folder)"
                  className="w-full px-2.5 py-1.5 text-xs rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
                />
                <input
                  type="text"
                  value={resUrl}
                  onChange={(e) => setResUrl(e.target.value)}
                  placeholder="URL / link (optional)"
                  className="w-full px-2.5 py-1.5 text-xs rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
                />
                <input
                  type="text"
                  value={resNote}
                  onChange={(e) => setResNote(e.target.value)}
                  placeholder="Short note (optional)"
                  className="w-full px-2.5 py-1.5 text-xs rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setAddingResource(false);
                      setEditingResId(null);
                    }}
                    className="px-2.5 py-1 text-xs text-stone-500 hover:text-stone-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 text-xs font-medium rounded-md bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
                  >
                    {editingResId ? 'Save' : 'Save resource'}
                  </button>
                </div>
              </form>
            )}

            {resources.length === 0 ? (
              <p className="text-xs text-stone-400 py-2">
                Save key links, documents, or reference notes for this project.
              </p>
            ) : (
              <div className="space-y-1.5">
                {resources.map((res) => (
                  <div
                    key={res.id}
                    className="group flex items-start justify-between gap-2 px-2.5 py-2 rounded-lg border border-stone-100 dark:border-stone-800/80 hover:border-stone-200 dark:hover:border-stone-700 transition-colors"
                  >
                    <div className="min-w-0 flex-1">
                      {res.url ? (
                        <a
                          href={res.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-stone-800 dark:text-stone-200 hover:text-indigo-600 dark:hover:text-indigo-400 truncate max-w-full"
                        >
                          <span className="truncate">{res.title}</span>
                          <ExternalLink className="w-3 h-3 shrink-0 opacity-60" />
                        </a>
                      ) : (
                        <div className="text-xs font-medium text-stone-800 dark:text-stone-200 truncate">
                          {res.title}
                        </div>
                      )}
                      {res.note && (
                        <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                          {res.note}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      <button
                        type="button"
                        onClick={() => startEditResource(res)}
                        className="p-1 rounded text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
                        title="Edit resource"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteResource(project.id, res.id)}
                        className="p-1 rounded text-stone-400 hover:text-rose-600"
                        title="Delete resource"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* RIGHT: Key Deliverables (with joyful rewarding burst on add/deliver) */}
          <div className="p-4 space-y-3 relative">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-stone-500 dark:text-stone-400">
                <PackageCheck className="w-3.5 h-3.5" />
                <span>Key Deliverables</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEditingDelId(null);
                  setDelTitle('');
                  setDelDueDate('');
                  setDelNote('');
                  setAddingDeliverable((v) => !v);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100"
              >
                <Plus className="w-3.5 h-3.5" />
                Add deliverable
              </button>
            </div>

            {/* Rewarding celebration popup & sparkle burst when adding a new deliverable */}
            {celebration && (
              <div
                key={celebration.key}
                role="status"
                className="relative overflow-visible rounded-lg border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/90 dark:bg-emerald-950/60 px-3 py-2.5 flex items-center gap-2.5 cadence-pop-in"
              >
                <div className="relative shrink-0">
                  <div className="w-7 h-7 rounded-full bg-emerald-600 text-white flex items-center justify-center shadow-xs">
                    <Sparkles className="w-3.5 h-3.5" />
                  </div>
                  {/* Subtle lightweight confetti particles radiating from badge */}
                  <div
                    className="pointer-events-none absolute left-3.5 top-3.5"
                    aria-hidden="true"
                  >
                    {CELEBRATION_PARTICLES.map((p, idx) => (
                      <span
                        key={idx}
                        className="cadence-particle"
                        style={
                          {
                            backgroundColor: p.color,
                            '--tx': `${p.x}px`,
                            '--ty': `${p.y}px`,
                            animationDelay: `${p.delay}ms`,
                          } as React.CSSProperties
                        }
                      />
                    ))}
                  </div>
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-emerald-900 dark:text-emerald-200 truncate">
                    {celebration.title}
                  </div>
                  <div className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
                    {celebration.message}
                  </div>
                </div>
              </div>
            )}

            {addingDeliverable && (
              <form
                onSubmit={submitDeliverable}
                className="p-3 rounded-lg bg-stone-50 dark:bg-stone-950 border border-stone-200 dark:border-stone-800 space-y-2"
              >
                <input
                  type="text"
                  autoFocus
                  required
                  value={delTitle}
                  onChange={(e) => setDelTitle(e.target.value)}
                  placeholder="Deliverable name (e.g. Final PDF submitted, v1 live)"
                  className="w-full px-2.5 py-1.5 text-xs rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="date"
                    value={delDueDate}
                    onChange={(e) => setDelDueDate(e.target.value)}
                    className="px-2.5 py-1.5 text-xs rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
                  />
                  <input
                    type="text"
                    value={delNote}
                    onChange={(e) => setDelNote(e.target.value)}
                    placeholder="Short note (optional)"
                    className="px-2.5 py-1.5 text-xs rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-900 text-stone-900 dark:text-stone-100"
                  />
                </div>
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setAddingDeliverable(false);
                      setEditingDelId(null);
                    }}
                    className="px-2.5 py-1 text-xs text-stone-500 hover:text-stone-800"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 text-xs font-medium rounded-md bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900"
                  >
                    {editingDelId ? 'Update deliverable' : 'Add deliverable'}
                  </button>
                </div>
              </form>
            )}

            {deliverables.length === 0 ? (
              <p className="text-xs text-stone-400 py-2">
                Track concrete outcomes and deliverables for this project. Click status pills to update progress.
              </p>
            ) : (
              <div className="space-y-1.5">
                {deliverables.map((del) => {
                  const isNewlyCelebrated =
                    celebration?.deliverableId === del.id;
                  return (
                    <div
                      key={del.id}
                      className={`group flex items-start justify-between gap-2 px-2.5 py-2 rounded-lg border transition-all ${
                        isNewlyCelebrated
                          ? 'border-emerald-300 bg-emerald-50/40 dark:border-emerald-800 dark:bg-emerald-950/30'
                          : 'border-stone-100 dark:border-stone-800/80 hover:border-stone-200 dark:hover:border-stone-700'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => cycleDeliverableStatus(del)}
                            title="Click to cycle status (Planned -> In Progress -> Delivered)"
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10px] font-medium transition-colors ${DELIVERABLE_STATUS_STYLE[del.status]}`}
                          >
                            {del.status === 'delivered' && (
                              <CheckCircle2 className="w-2.5 h-2.5" />
                            )}
                            {DELIVERABLE_STATUS_LABEL[del.status]}
                          </button>
                          <span
                            className={`text-xs font-medium truncate ${
                              del.status === 'delivered'
                                ? 'text-stone-500 dark:text-stone-400 line-through'
                                : 'text-stone-800 dark:text-stone-200'
                            }`}
                          >
                            {del.title}
                          </span>
                          {del.dueDate && (
                            <span className="text-[11px] text-stone-400 tabular-nums">
                              {formatShortDate(del.dueDate)}
                            </span>
                          )}
                        </div>
                        {del.note && (
                          <p className="text-[11px] text-stone-500 dark:text-stone-400 pl-0.5">
                            {del.note}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                        <button
                          type="button"
                          onClick={() => startEditDeliverable(del)}
                          className="p-1 rounded text-stone-400 hover:text-stone-700 dark:hover:text-stone-200"
                          title="Edit deliverable"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteDeliverable(project.id, del.id)}
                          className="p-1 rounded text-stone-400 hover:text-rose-600"
                          title="Delete deliverable"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
