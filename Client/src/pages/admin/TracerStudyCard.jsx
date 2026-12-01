import { useEffect, useRef, useState } from 'react';
import { BarChart3, Check, FileText, Mail, MoreVertical, Pencil, Power, Trash2 } from 'lucide-react';

export default function TracerStudyCard({ study, onEdit, onResults, onToggle, onDelete, onSend }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menu = useRef(null);
  const trigger = useRef(null);
  useEffect(() => {
    if (!menuOpen) return;
    const outside = event => { if (!menu.current?.contains(event.target)) setMenuOpen(false); };
    const escape = event => { if (event.key === 'Escape') { setMenuOpen(false); trigger.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape); };
  }, [menuOpen]);
  const actions = [
    ...(study.isActive && onSend ? [{ label: 'Send to alumni', icon: Mail, run: onSend }] : []),
    { label: 'Edit', icon: Pencil, run: onEdit },
    { label: 'View responses', icon: BarChart3, run: onResults },
    { label: study.isActive ? 'Hide tracer study' : 'Publish tracer study', icon: Power, run: onToggle },
    { label: 'Delete', icon: Trash2, run: onDelete },
  ];
  const date = new Date(study.createdAt);
  return <article aria-label={study.title} className={`relative min-w-0 rounded-xl border border-zinc-200 bg-white transition hover:border-brand/50 hover:shadow-md dark:border-zinc-700 dark:bg-zinc-900 ${menuOpen ? 'z-20' : ''}`}>
    <button type="button" onClick={() => onEdit(study)} aria-label={`Open ${study.title}`}
      className="group block h-48 w-full overflow-hidden rounded-t-xl bg-emerald-50 px-9 pt-6 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand dark:bg-emerald-950/40">
      <div aria-hidden="true" className="mx-auto min-h-full max-w-[240px] space-y-2 transition-transform duration-200 group-hover:-translate-y-1">
        <div className="rounded-t-md border-t-4 border-brand bg-white p-3 shadow-sm dark:bg-zinc-800">
          <p className="line-clamp-2 break-words text-[11px] font-bold text-zinc-800 dark:text-zinc-100">{study.title}</p>
          {study.description && <p className="mt-1 line-clamp-2 break-words text-[8px] leading-relaxed text-zinc-500 dark:text-zinc-400">{study.description}</p>}
        </div>
        {(study.questions || []).slice(0, 3).map((question, index) => <div key={index} className="rounded bg-white p-3 shadow-sm dark:bg-zinc-800">
          <p className="truncate text-[8px] font-medium text-zinc-700 dark:text-zinc-200">{question.text || `Question ${index + 1}`}</p>
          {['choice', 'checkbox', 'dropdown'].includes(question.type) ? <div className="mt-2 space-y-1">
            {(question.options?.length ? question.options : ['Option']).slice(0, 2).map((option, i) => <div key={i} className="flex items-center gap-1.5 text-[7px] text-zinc-400"><span className={`h-2 w-2 shrink-0 border border-zinc-300 ${question.type === 'checkbox' ? 'rounded-sm' : 'rounded-full'}`} /><span className="truncate">{option}</span></div>)}
          </div> : <div className="mt-3 h-px w-2/3 bg-zinc-200 dark:bg-zinc-600" />}
        </div>)}
      </div>
    </button>
    <div className="border-t border-zinc-200 p-4 dark:border-zinc-700">
      <div className="flex items-start gap-2">
        <button type="button" onClick={() => onEdit(study)} className="min-w-0 flex-1 text-left focus-visible:outline-brand" title={study.title}>
          <h3 className="line-clamp-2 break-words text-sm font-semibold leading-5 text-zinc-800 dark:text-zinc-100">{study.title}</h3>
        </button>
        <div ref={menu} className="relative shrink-0">
          <button ref={trigger} type="button" aria-label={`Actions for ${study.title}`} aria-expanded={menuOpen}
            onClick={() => setMenuOpen(value => !value)} className="-mr-2 -mt-1 rounded-lg p-2 text-zinc-500 transition hover:bg-zinc-100 focus-visible:outline-brand dark:hover:bg-zinc-800">
            <MoreVertical size={18} />
          </button>
          {menuOpen && <div className="absolute right-0 top-full z-30 w-52 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-zinc-700 dark:bg-zinc-900">
            {actions.map(({ label, icon: Icon, run }) => <button key={label} type="button" onClick={() => { setMenuOpen(false); run(study); }}
              className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm transition hover:bg-zinc-100 focus-visible:bg-zinc-100 dark:hover:bg-zinc-800 dark:focus-visible:bg-zinc-800 ${label === 'Delete' ? 'text-red-600 dark:text-red-400' : 'text-zinc-700 dark:text-zinc-200'}`}>
              <Icon size={16} />{label}
            </button>)}
          </div>}
        </div>
      </div>
      <div className="mt-2 flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
        <FileText size={16} className="shrink-0 text-brand" />
        <span>{study.questions?.length || 0} questions</span>
        <span className="ml-auto inline-flex items-center gap-1 rounded-md bg-zinc-100 px-2 py-1 text-[11px] font-medium dark:bg-zinc-800">
          {study.isActive && <Check size={12} className="text-brand" />}{study.isActive ? 'Active' : 'Draft'}
        </span>
      </div>
      <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">{Number.isFinite(+date) ? `Created ${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'Asia/Manila' })}` : 'Creation date unavailable'}</p>
      {study.isActive && onSend && <button type="button" onClick={() => onSend(study)} className="mt-4 flex min-h-10 w-full items-center justify-center gap-2 rounded-lg border border-brand/30 bg-brand/5 px-3 py-2 text-sm font-semibold text-brand hover:bg-brand/10"><Mail size={16} />Send to alumni</button>}
    </div>
  </article>;
}
