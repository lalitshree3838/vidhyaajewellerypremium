import React from 'react';
import { Product, ProductVariation } from '../types';

/**
 * Determines whether a product (or selected variation) is sold / unavailable for purchase.
 * Honors both explicit Admin `isSold` flag and zero stock inventory while keeping the
 * product visible on the storefront.
 */
export function isProductSold(
  product?: Pick<Product, 'isSold' | 'stock' | 'inStock'> | null,
  variation?: Pick<ProductVariation, 'stock'> | null
): boolean {
  if (!product) return false;
  if (product.isSold === true) return true;
  if (variation && typeof variation.stock === 'number') {
    return variation.stock <= 0;
  }
  if (typeof product.stock === 'number') {
    return product.stock <= 0;
  }
  return product.inStock === false;
}

interface SoldBadgeProps {
  /** 'ribbon' positions the prominent luxury badge in the top-right corner of product images; 'plaque' renders inline */
  variant?: 'ribbon' | 'plaque';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

/**
 * High-visibility glossy Wine Burgundy / Deep Maroon SOLD badge with large, bold,
 * bright metallic gold embossed typography, glowing golden border, 3D depth, and subtle gold shine.
 * Horizontally oriented and optically centered so SOLD is crystal clear and never cropped.
 */
export const SoldBadge: React.FC<SoldBadgeProps> = ({
  variant = 'ribbon',
  size = 'md',
  className = ''
}) => {
  if (variant === 'plaque') {
    const inlineSizeClasses =
      size === 'sm'
        ? 'px-2.5 py-[3px] text-[11px] tracking-[0.18em] rounded-md'
        : size === 'lg'
        ? 'px-4 py-1.5 text-sm tracking-[0.22em] rounded-lg'
        : 'px-3 py-1 text-xs tracking-[0.2em] rounded-md';

    const opticalPad =
      size === 'sm' ? '0.18em' : size === 'lg' ? '0.22em' : '0.2em';

    return (
      <span
        role="status"
        aria-label="Sold product"
        className={`relative inline-flex items-center justify-center overflow-hidden select-none pointer-events-none whitespace-nowrap luxury-sold-badge-sm ${inlineSizeClasses} ${className}`}
      >
        <span aria-hidden="true" className="absolute inset-0 pointer-events-none luxury-sold-gloss" />
        <span
          aria-hidden="true"
          className="absolute inset-y-0 -left-1/2 w-1/2 pointer-events-none luxury-sold-sheen"
        />
        <span
          className="relative z-[1] font-serif font-extrabold uppercase leading-none luxury-sold-text"
          style={{ paddingLeft: opticalPad }}
        >
          SOLD
        </span>
      </span>
    );
  }

  // Prominent top-right corner glossy 3D crest plaque — crystal clear, optically centered, never cropped
  const positionClasses =
    size === 'lg'
      ? 'top-3 right-3 sm:top-4 sm:right-4'
      : 'top-2.5 right-2.5 sm:top-3 sm:right-3';

  const cornerSizeClasses =
    size === 'sm'
      ? 'px-3 py-1 text-xs tracking-[0.2em] rounded-md'
      : size === 'lg'
      ? 'px-4 py-2 sm:px-5 sm:py-2.5 text-[15px] sm:text-[18px] tracking-[0.24em] rounded-lg'
      : 'px-3.5 py-1.5 sm:px-4 sm:py-2 text-[13px] sm:text-[15px] tracking-[0.22em] rounded-lg';

  const opticalPad =
    size === 'sm' ? '0.2em' : size === 'lg' ? '0.24em' : '0.22em';

  return (
    <div
      role="status"
      aria-label="Sold product"
      className={`absolute ${positionClasses} z-20 pointer-events-none select-none ${className}`}
    >
      <div
        className={`relative inline-flex items-center justify-center overflow-hidden whitespace-nowrap luxury-sold-badge ${cornerSizeClasses}`}
      >
        {/* Inner delicate golden hairline frame for 3D luxury depth */}
        <span
          aria-hidden="true"
          className="absolute inset-[2px] rounded-[5px] border border-[#F5D97E]/30 pointer-events-none"
        />
        {/* Glossy enamel top reflection */}
        <span
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none luxury-sold-gloss"
        />
        {/* Subtle metallic gold sweeping shine */}
        <span
          aria-hidden="true"
          className="absolute inset-y-0 -left-1/2 w-1/2 pointer-events-none luxury-sold-sheen"
        />
        <span
          className="relative z-[1] font-serif font-extrabold uppercase leading-none luxury-sold-text"
          style={{ paddingLeft: opticalPad }}
        >
          SOLD
        </span>
      </div>
    </div>
  );
};
