import React, { useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalSheetProps {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}

/**
 * Compact bottom sheet for manual barcode entry, unknown product creation,
 * customer info, and additional charge input. Designed to remain clear above mobile keyboards.
 */
export const ModalSheet: React.FC<ModalSheetProps> = ({
  open,
  title,
  subtitle,
  onClose,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#14151F]/45 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full max-w-[440px] max-h-[86dvh] bg-white rounded-t-2xl shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pt-2.5 pb-1 flex justify-center">
          <div className="w-9 h-1 rounded-full bg-[#DCE0EC]" />
        </div>
        <div className="px-4 py-2.5 flex items-start justify-between gap-3 border-b border-[#ECEEF5]">
          <div className="min-w-0">
            <h3 className="text-[15.5px] font-semibold text-[#20212B] leading-tight truncate">
              {title}
            </h3>
            {subtitle && (
              <p className="text-[12px] text-[#8C8D9D] mt-0.5 leading-snug">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 -mr-1 rounded-full flex items-center justify-center text-[#8C8D9D] hover:bg-[#F7F7FC] hover:text-[#20212B] transition-colors shrink-0"
            aria-label="Close"
          >
            <X className="w-[18px] h-[18px]" strokeWidth={1.8} />
          </button>
        </div>
        <div className="overflow-y-auto px-4 py-3.5 pb-safe">{children}</div>
      </div>
    </div>
  );
};
