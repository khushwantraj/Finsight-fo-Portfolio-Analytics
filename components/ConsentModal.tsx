
import React, { useEffect, useRef } from 'react';

interface ConsentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
}

const ConsentModal: React.FC<ConsentModalProps> = ({ isOpen, onClose, onConfirm }) => {
  const modalRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    const handleClickOutside = (event: MouseEvent) => {
      if (modalRef.current && !modalRef.current.contains(event.target as Node)) {
        onClose();
      }
    };

    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      document.addEventListener('mousedown', handleClickOutside);
      modalRef.current?.focus();
    }

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 transition-opacity duration-250"
      aria-labelledby="consent-modal-title"
      role="dialog"
      aria-modal="true"
    >
      <div
        ref={modalRef}
        tabIndex={-1}
        className="bg-white dark:bg-[#1C1D20] rounded-none border-2 border-[#1C1D1F] dark:border-[#F3EFE6]/70 shadow-[8px_8px_0_rgba(28,29,31,0.2)] w-full max-w-md p-7 transform transition-all duration-250"
        style={{ animation: 'slideDown 0.3s ease-out forwards' }}
      >
        <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#9A3412] dark:text-[#EA580C] mb-2">
          Consent Protocol
        </p>
        <h2 id="consent-modal-title" className="font-serif text-3xl font-bold leading-tight text-[#1C1D1F] dark:text-[#F3EFE6]" data-preserve="true">
          Ready to proceed?
        </h2>
        <div className="mt-3 space-y-3 border-t border-[#1C1D1F]/15 dark:border-[#F3EFE6]/15 pt-4">
          <p id="consent-modal-description" className="text-sm leading-relaxed text-[#5A5D64] dark:text-[#D6D3CD]" data-preserve="true">
            FinSight will load your financial snapshot to build personalized forecasts. Your information will be protected — encrypted and used only to power your dashboard.
          </p>
          <p className="font-mono text-[11px] text-[#5A5D64] dark:text-[#A8A29E]" data-preserve="true">
            We never sell your data. You can revoke access anytime.
          </p>
        </div>
        <div className="mt-6 flex flex-col sm:flex-row-reverse gap-3">
          <button
            onClick={onConfirm}
            className="editorial-btn-accent w-full sm:w-auto py-2.5 px-5"
          >
            Agree &amp; Continue
          </button>
          <button
            onClick={onClose}
            type="button"
            className="editorial-btn w-full sm:w-auto py-2.5 px-5"
          >
            Not now
          </button>
        </div>
      </div>
      <style>{`
        @keyframes slideDown {
          from { opacity: 0; transform: translateY(-20px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
};

export default ConsentModal;