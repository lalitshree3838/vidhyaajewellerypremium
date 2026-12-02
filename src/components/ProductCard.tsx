import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Heart, Star, ShoppingBag, Eye, Check, Sparkles } from 'lucide-react';
import { Product, ProductVariation } from '../types';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { isGenuineProduct, isGenuineVideoUrl } from '../lib/sampleData';
import { calculateDiscountPercent, formatPrice } from '../lib/priceUtils';
import {
  JEWELLERY_PLACEHOLDER_IMAGE,
  getProductImageCandidates,
  shouldDeferLocalMediaUrl,
  useAvailableMediaInventory
} from '../lib/storageService';
import { SoldBadge, isProductSold } from './SoldBadge';

interface ProductCardProps {
  product: Product;
  onOpenQuickView: (product: Product, variation?: ProductVariation) => void;
  onSelectProduct: (product: Product) => void;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onOpenQuickView,
  onSelectProduct
}) => {
  const { addToCart, openCart } = useCart();
  const { isInWishlist, toggleWishlist } = useWishlist();
  const mediaInventory = useAvailableMediaInventory();

  const isValidProduct = Boolean(product && isGenuineProduct(product));

  // Selected variation state (defaults to first variation if present)
  const [selectedVariation, setSelectedVariation] = useState<ProductVariation | undefined>(
    product?.variations && product.variations.length > 0 ? product.variations[0] : undefined
  );

  const [addedToast, setAddedToast] = useState(false);
  const [imgIdx, setImgIdx] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const imgRef = useRef<HTMLImageElement | null>(null);

  // Synchronize variation when product changes
  useEffect(() => {
    if (Array.isArray(product?.variations) && product.variations.length > 0) {
      setSelectedVariation(
        (prev) => (prev && product.variations.find((v) => v && v.id === prev.id)) || product.variations[0]
      );
    } else {
      setSelectedVariation(undefined);
    }
  }, [product?.id, product?.variations]);

  useEffect(() => {
    setImgIdx(0);
    setRetryCount(0);
  }, [product?.id, selectedVariation?.id]);

  // Build ordered deduplicated candidate list across variation, product.images, and all variations
  const imgCandidates = useMemo(() => {
    return getProductImageCandidates(product, selectedVariation, mediaInventory);
  }, [product, selectedVariation, mediaInventory]);

  const safeImgIdx = imgIdx < imgCandidates.length ? imgIdx : 0;
  const baseDisplayImage = imgCandidates[safeImgIdx] || '';
  const isDeferredLocalImage = shouldDeferLocalMediaUrl(baseDisplayImage, mediaInventory);
  const displayImage = useMemo(() => {
    if (!baseDisplayImage || isDeferredLocalImage) return '';
    if (
      retryCount > 0 &&
      (baseDisplayImage.startsWith('http://') ||
        baseDisplayImage.startsWith('https://') ||
        baseDisplayImage.startsWith('/products/'))
    ) {
      const sep = baseDisplayImage.includes('?') ? '&' : '?';
      return `${baseDisplayImage}${sep}_retry=${retryCount}`;
    }
    return baseDisplayImage;
  }, [baseDisplayImage, isDeferredLocalImage, retryCount]);

  const hasRealImg = imgCandidates.length > 0;
  const isInstantImg =
    !hasRealImg ||
    isDeferredLocalImage ||
    displayImage.startsWith('data:image/') ||
    displayImage.startsWith('blob:');

  const [imageLoaded, setImageLoaded] = useState<boolean>(() => isInstantImg);
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setImageError(false);
    if (!displayImage || displayImage.startsWith('data:image/') || displayImage.startsWith('blob:')) {
      setImageLoaded(true);
      return;
    }
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setImageLoaded(true);
      return;
    }
    setImageLoaded(false);
    const timer = setTimeout(() => setImageLoaded(true), 4000);
    return () => clearTimeout(timer);
  }, [product?.id, displayImage]);

  useEffect(() => {
    if (imageLoaded || imageError || !hasRealImg || isDeferredLocalImage) return;
    const el = imgRef.current;
    if (el && el.complete && el.naturalWidth > 0) {
      setImageLoaded(true);
    }
  }, [imageLoaded, displayImage, imageError, hasRealImg, isDeferredLocalImage]);

  const hasVideo = Boolean(product?.videoUrl && isGenuineVideoUrl(product.videoUrl));

  if (!isValidProduct) {
    return null;
  }

  const currentPrice = product.price;
  const currentMrp = product.mrp > 0 ? product.mrp : product.price;
  const currentStock = selectedVariation ? selectedVariation.stock : product.stock;
  const isSold = isProductSold(product, selectedVariation);
  const discountPercent = calculateDiscountPercent(currentMrp, currentPrice);
  const hasDiscount = currentMrp > currentPrice && discountPercent > 0;

  const effectiveImage = !imageError && displayImage ? displayImage : JEWELLERY_PLACEHOLDER_IMAGE;

  const handleAddToCart = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isSold) return;
    const variationToUse = selectedVariation || {
      id: 'default',
      name: 'Standard',
      colorFinish: 'Default',
      hexCode: '#D4AF37',
      sku: product.id,
      stock: product.stock,
      image: product.images[0] || displayImage || '',
      active: true
    };
    addToCart(product, variationToUse, 1);
    setAddedToast(true);
    setTimeout(() => setAddedToast(false), 1500);
  };

  const handleBuyNow = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isSold) return;
    const variationToUse = selectedVariation || {
      id: 'default',
      name: 'Standard',
      colorFinish: 'Default',
      hexCode: '#D4AF37',
      sku: product.id,
      stock: product.stock,
      image: product.images[0] || displayImage || '',
      active: true
    };
    addToCart(product, variationToUse, 1);
    openCart();
  };

  const handleVariationClick = (e: React.MouseEvent, variation: ProductVariation) => {
    e.stopPropagation();
    setSelectedVariation(variation);
    setImageError(false);
    setImgIdx(0);
    setRetryCount(0);
  };

  const handleImgError = () => {
    if (
      retryCount === 0 &&
      baseDisplayImage &&
      (baseDisplayImage.startsWith('http://') || baseDisplayImage.startsWith('https://'))
    ) {
      setRetryCount(1);
      setImageLoaded(false);
      return;
    }
    if (safeImgIdx + 1 < imgCandidates.length) {
      setImgIdx(safeImgIdx + 1);
      setRetryCount(0);
      setImageLoaded(false);
      return;
    }
    setImageError(true);
    setImageLoaded(true);
  };

  return (
    <div
      onClick={() => onSelectProduct(product)}
      className="group bg-white rounded-xl overflow-hidden border border-[#E8DCCF]/70 hover:border-[#D4AF37]/60 hover:shadow-xl transition-all duration-300 flex flex-col cursor-pointer"
    >
      {/* Product Image Container with Consistent 4:5 Aspect Ratio & Object-Contain */}
      <div className="relative aspect-[4/5] bg-white overflow-hidden flex items-center justify-center p-3 border-b border-[#F4EBE1]/60">
        {isDeferredLocalImage ? (
          <div className="w-full h-full bg-[#FAF7F2] rounded-lg animate-pulse" aria-hidden="true" />
        ) : (
          <>
            {!imageLoaded && !imageError && hasRealImg && (
              <div className="absolute inset-0 bg-[#FAF7F2] animate-pulse pointer-events-none" aria-hidden="true" />
            )}
            <img
              ref={imgRef}
              src={effectiveImage}
              alt={product.name}
              className="relative z-[1] w-full h-full object-contain object-center group-hover:scale-105 transition-transform duration-500 ease-out opacity-100"
              loading="eager"
              referrerPolicy={effectiveImage.startsWith('http') ? 'no-referrer' : undefined}
              onLoad={() => setImageLoaded(true)}
              onError={handleImgError}
            />
          </>
        )}

        {/* Badges */}
        <div className="absolute top-3 left-3 flex flex-col gap-1 z-10 pointer-events-none">
          {hasVideo && (
            <span className="bg-[#0F5C4D] text-[#FAF7F2] text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded shadow-sm flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-300 animate-pulse" />
              <span>360° Reel</span>
            </span>
          )}
          {product.isBestseller && (
            <span className="bg-[#802336] text-[#FAF7F2] text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded shadow-sm">
              Bestseller
            </span>
          )}
          {product.isNewArrival && (
            <span className="bg-[#3B1E22] text-[#DFB982] text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded shadow-sm">
              New Arrival
            </span>
          )}
          {hasDiscount && (
            <span className="bg-[#D4AF37] text-[#3B1E22] text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded shadow-sm">
              {discountPercent}% OFF
            </span>
          )}
        </div>

        {/* Luxury SOLD Corner Ribbon (keeps jewellery image completely unchanged & visible) */}
        {isSold && <SoldBadge size="md" />}

        {/* Wishlist Button (shifts cleanly beneath ribbon when sold to prevent any overlap) */}
        <button
          onClick={(e) => {
            e.stopPropagation();
            toggleWishlist(product.id);
          }}
          className={`absolute ${
            isSold ? 'top-[62px] sm:top-[74px] right-2.5' : 'top-3 right-3'
          } p-2 rounded-full bg-white/85 hover:bg-white text-[#3B1E22] hover:text-[#802336] backdrop-blur-sm shadow-sm transition-all active:scale-90 z-10 cursor-pointer`}
          title={isInWishlist(product.id) ? 'Remove from wishlist' : 'Add to wishlist'}
          aria-label="Wishlist toggle"
        >
          <Heart
            className={`w-4 h-4 transition-colors ${
              isInWishlist(product.id) ? 'fill-[#802336] text-[#802336]' : 'text-gray-600'
            }`}
          />
        </button>

        {/* Hover Quick View Trigger */}
        <div className="absolute inset-x-3 bottom-3 opacity-0 group-hover:opacity-100 transition-opacity duration-200 hidden sm:flex gap-2 z-10">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onOpenQuickView(product, selectedVariation);
            }}
            className="flex-1 bg-white/95 hover:bg-white text-[#3B1E22] py-2 px-3 rounded-lg text-xs font-semibold shadow-md flex items-center justify-center gap-1.5 backdrop-blur-sm transition-colors cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-[#802336]" />
            Quick View
          </button>
        </div>
      </div>

      {/* Content Details */}
      <div className="p-4 flex-1 flex flex-col justify-between">
        <div>
          {/* Category & Rating */}
          <div className="flex items-center justify-between text-xs text-gray-500 mb-1">
            <span className="uppercase tracking-wider text-[10px] font-semibold text-[#802336]">
              {product.subcategory || product.categoryName}
            </span>
            <div className="flex items-center gap-1 text-[#B8860B] font-medium">
              <Star className="w-3.5 h-3.5 fill-[#D4AF37] text-[#D4AF37]" />
              <span>{product.rating}</span>
              <span className="text-gray-400 text-[10px]">({product.reviewCount})</span>
            </div>
          </div>

          {/* Title */}
          <h3 className="font-serif text-base font-semibold text-[#241C1A] group-hover:text-[#802336] transition-colors line-clamp-1">
            {product.name}
          </h3>

          {/* Material note */}
          <p className="text-[11px] text-gray-500 line-clamp-1 mt-0.5">
            {product.material}
          </p>

          {/* Color Variation Swatches */}
          {product.variations && product.variations.length > 0 && (
            <div className="mt-2.5 flex items-center gap-1.5 flex-wrap">
              <span className="text-[10px] text-gray-400 uppercase tracking-wider mr-1">
                Finish:
              </span>
              {product.variations.map((v) => {
                const isSelected = selectedVariation?.id === v.id;
                return (
                  <button
                    key={v.id}
                    onClick={(e) => handleVariationClick(e, v)}
                    className={`w-4 h-4 rounded-full border transition-all cursor-pointer relative ${
                      isSelected
                        ? 'ring-2 ring-[#3B2F2A] ring-offset-1 scale-110 border-white shadow-xs'
                        : 'border-gray-300 hover:scale-105'
                    }`}
                    style={{ backgroundColor: v.hexCode }}
                    title={`${v.name} (${v.colorFinish})`}
                  />
                );
              })}
              {selectedVariation && (
                <span className="text-[10px] font-medium text-[#3B2F2A] ml-1">
                  {selectedVariation.name}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Price, Stock & Add to Cart */}
        <div className="mt-3 pt-3 border-t border-[#F4EBE1] space-y-2.5">
          <div className="flex items-baseline justify-between">
            <div className="flex items-baseline gap-1.5 flex-wrap">
              <span className="text-base font-bold text-[#241C1A]">
                {formatPrice(currentPrice)}
              </span>
              {hasDiscount && (
                <>
                  <span className="text-xs text-gray-400 line-through">
                    {formatPrice(currentMrp)}
                  </span>
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded leading-none">
                    {discountPercent}% OFF
                  </span>
                </>
              )}
            </div>

            {/* Stock Availability Badge */}
            {(() => {
              if (isSold) {
                return <SoldBadge variant="plaque" size="sm" />;
              }
              if (currentStock <= 3) {
                return (
                  <span className="text-[10px] text-amber-700 font-bold bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                    Only {currentStock} Left
                  </span>
                );
              }
              return (
                <span className="text-[10px] text-emerald-700 font-semibold bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                  In Stock ({currentStock})
                </span>
              );
            })()}
          </div>

          {/* Action Buttons: Add to Cart and Buy Now (both disabled when SOLD) */}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={isSold}
              aria-disabled={isSold}
              className={`flex-1 py-2.5 px-3 rounded-xl text-[11px] sm:text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all duration-200 shadow-sm ${
                isSold
                  ? 'bg-[#F3EFEA] text-[#8E8178] cursor-not-allowed border border-[#DFD5C9] shadow-none'
                  : addedToast
                  ? 'bg-[#083A2D] text-white ring-2 ring-[#0F5B46] cursor-pointer'
                  : 'btn-teak-green cursor-pointer'
              }`}
            >
              {isSold ? (
                <>
                  <ShoppingBag className="w-3.5 h-3.5 text-[#A5988E]" />
                  <span>Add to Cart</span>
                </>
              ) : addedToast ? (
                <>
                  <Check className="w-3.5 h-3.5 text-white" />
                  <span>Added!</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="w-3.5 h-3.5 text-white" />
                  <span>Add to Cart</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handleBuyNow}
              disabled={isSold}
              aria-disabled={isSold}
              className={`py-2.5 px-3.5 rounded-xl text-[11px] sm:text-xs font-bold uppercase tracking-wider whitespace-nowrap transition-all duration-200 ${
                isSold
                  ? 'bg-[#F3EFEA] text-[#8E8178] cursor-not-allowed border border-[#DFD5C9] shadow-none'
                  : 'btn-teak-green shadow-sm hover:shadow-md active:scale-98 cursor-pointer'
              }`}
            >
              Buy Now
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
