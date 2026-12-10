import React from 'react';
import { Package } from 'lucide-react';

interface ProductBadgeProps {
  name: string;
  size?: 'sm' | 'md';
  variant?: 'icon' | 'initial';
}

/**
 * Pale lavender product marker matching the compact reference rows in Scanner, Cart, and Invoice.
 */
export const ProductBadge: React.FC<ProductBadgeProps> = ({
  name,
  size = 'md',
  variant = 'icon',
}) => {
  const initial = (name.trim()[0] || 'P').toUpperCase();
  const dims = size === 'sm' ? 'w-8 h-8 rounded-[9px]' : 'w-9 h-9 rounded-[10px]';

  return (
    <div
      className={`${dims} shrink-0 bg-[#ECECFA] text-[#4854E8] flex items-center justify-center select-none`}
      aria-hidden="true"
    >
      {variant === 'initial' ? (
        <span className="text-[13px] font-semibold leading-none">{initial}</span>
      ) : (
        <Package className="w-[17px] h-[17px]" strokeWidth={1.75} />
      )}
    </div>
  );
};
