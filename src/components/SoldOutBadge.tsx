import React from 'react';
import { Product, ProductVariation } from '../types';

/**
 * Single source of truth for whether a jewellery piece (or selected variation)
 * is Sold Out across all storefront views, cart checks, and collections.
 */
export function isProductSold(
  product?: Product | null,
  variation?: ProductVariation | null
): boolean {
  if (!product) return false;
  if (product.isSold === true) return true;
  if (variation && typeof variation.stock === 'number' && !Number.isNaN(variation.stock)) {
    return variation.stock <= 0;
  }
  if (typeof product.stock === 'number' && !Number.isNaN(product.stock)) {
    return product.stock <= 0;
  }
  return product.inStock === false;
}

/**
 * Returns sort timestamp (epoch ms) for ordering Recently Sold pieces newest-first.
 */
export function getSoldTimestamp(product: Product): number {
  const candidates = [product.soldAt, product.updatedAt, product.createdAt];
  for (const raw of candidates) {
    if (typeof raw === 'string' && raw.trim()) {
      const parsed = Date.parse(raw);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return 0;
}

interface SoldOutBadgeProps {
  variant?: 'corner' | 'inline';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<'sm' | 'md' | 'lg', { box: string; text: string }> = {
  sm: {
    box: 'px-3 py-1 rounded-md',
    text: 'text-xs sm:text-[13px] tracking-[0.16em] mr-[-0.16em]'
  },
  md: {
    box: 'px-3.5 py-1.5 sm:px-4 sm:py-2 rounded-lg',
    text: 'text-[13px] sm:text-[15px] tracking-[0.18em] mr-[-0.18em]'
  },
  lg: {
    box: 'px-4 py-2 sm:px-5 sm:py-2.5 rounded-lg',
    text: 'text-[15px] sm:text-lg tracking-[0.2em] mr-[-0.2em]'
  }
};

export const SoldOutBadge: React.FC<SoldOutBadgeProps> = ({
  variant = 'corner',
  size = 'md',
  className = ''
}) => {
  const styles = SIZE_CLASSES[size];

  const badge = (
    <span
      role="status"
      aria-label="Sold"
      className={`sold-out-crest inline-flex items-center justify-center text-center select-none whitespace-nowrap leading-none ${styles.box} ${
        variant === 'inline' ? className : ''
      }`}
    >
      <span
        className={`sold-out-crest-text relative z-[1] font-cinzel font-black uppercase ${styles.text}`}
      >
        SOLD
      </span>
    </span>
  );

  if (variant === 'inline') {
    return badge;
  }

  return (
    <div
      className={`absolute top-2.5 right-2.5 sm:top-3 sm:right-3 z-20 pointer-events-none ${className}`}
    >
      {badge}
    </div>
  );
};
