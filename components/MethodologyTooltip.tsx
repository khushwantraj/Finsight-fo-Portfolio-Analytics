import React, { useState, useRef, useEffect } from 'react';

interface MethodologyTooltipProps {
  title: string;
  formula: string;
  source?: string;
  limitation?: string;
}

const MethodologyTooltip: React.FC<MethodologyTooltipProps> = ({
  title,
  formula,
  source,
  limitation,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onOutsideClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onOutsideClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        aria-label={`Explain methodology for ${title}`}
        aria-expanded={open}
        className="inline-flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
      >
        <span className="material-symbols-outlined text-[16px]">info</span>
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={`${title} methodology`}
          onClick={(e) => e.stopPropagation()}
          className="absolute left-0 top-7 z-40 w-72 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B1426] p-3.5 text-left shadow-lg"
        >
          <div className="flex items-start justify-between gap-2 mb-1.5">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">{title}</p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={`Close ${title} methodology`}
              className="text-xs text-slate-400 hover:text-slate-700 dark:hover:text-white"
            >
              ×
            </button>
          </div>
          <p className="text-[11px] font-mono rounded bg-slate-100 dark:bg-slate-800/90 px-2 py-1 text-blue-700 dark:text-sky-300">
            {formula}
          </p>
          {source && (
            <p className="mt-2 text-[11px] text-slate-600 dark:text-slate-400">
              <span className="font-semibold text-slate-800 dark:text-slate-200">Source:</span> {source}
            </p>
          )}
          {limitation && (
            <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-300">
              <span className="font-semibold">Note:</span> {limitation}
            </p>
          )}
        </div>
      )}
    </div>
  );
};

export default MethodologyTooltip;
