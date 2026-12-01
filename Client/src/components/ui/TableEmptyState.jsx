import { Inbox } from 'lucide-react';

export default function TableEmptyState({ children }) {
  return (
    <div role="status" className="flex flex-col items-center justify-center gap-3 px-4 py-8 text-center text-sm text-zinc-500 dark:text-zinc-400">
      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-brand dark:bg-zinc-800">
        <Inbox size={26} strokeWidth={1.5} aria-hidden="true" />
      </span>
      <div>{children}</div>
    </div>
  );
}
