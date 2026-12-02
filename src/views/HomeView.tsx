import React, { useState, useEffect, useMemo } from 'react';
import {
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Smartphone,
  Truck,
  RotateCcw,
  Star,
  CheckCircle,
  Gem,
  Clock,
  Compass,
  Heart
} from 'lucide-react';
import { Product, ProductVariation, Category } from '../types';
import { ProductCard } from '../components/ProductCard';
import { MetadataManager } from '../components/MetadataManager';
import { ShopByVideoSection } from '../components/ShopByVideoSection';
import { isGenuineProduct, isGenuineImageUrl, resolveCategoryCoverImage } from '../lib/sampleData';
import {
  JEWELLERY_PLACEHOLDER_IMAGE,
  hasRenderableProductImage,
  resolveSafeProductImageUrl,
  useAvailableMediaInventory
} from '../lib/storageService';
import { formatPrice } from '../lib/priceUtils';
import { isProductSold, getSoldTimestamp } from '../components/SoldOutBadge';

const LotusOrnament: React.FC<{ className?: string }> = ({ className = "w-6 h-5 text-[#DFB982]" }) => (
  <svg className={className} viewBox="0 0 32 24" fill="currentColor">
    <path d="M16 2 C14 8 13 14 16 19 C19 14 18 8 16 2 Z" opacity="0.95" />
    <path d="M16 8 C12 11 10 16 13 19 C15 17 16 13 16 8 Z" opacity="0.85" />
    <path d="M16 8 C20 11 22 16 19 19 C17 17 16 13 16 8 Z" opacity="0.85" />
    <path d="M16 12 C9 13 7 18 10 20 C13 19 15 16 16 12 Z" opacity="0.75" />
    <path d="M16 12 C23 13 25 18 22 20 C19 19 17 16 16 12 Z" opacity="0.75" />
    <circle cx="16" cy="20.5" r="1.5" />
  </svg>
);

const CertifiedPurityIcon: React.FC<{ className?: string }> = ({ className = "w-7 h-7 text-[#DFB982]" }) => (
  <svg className={className} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.5">
    <path d="M16 3 L27 7 V16 C27 23 22 28 16 30 C10 28 5 23 5 16 V7 Z" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M16 6 L24 9.5 V16 C24 21.5 20 25.5 16 27 C12 25.5 8 21.5 8 16 V9.5 Z" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" opacity="0.65" />
    <path d="M12 16 L15 19 L21 13" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

const UpiCheckoutIcon: React.FC<{ className?: string }> = ({ className = "w-7 h-7 text-[#DFB982]" }) => (
  <svg className={className} viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.5">
    <rect x="7" y="4" width="13" height="24" rx="2.5" />
    <line x1="11" y1="7" x2="16" y2="7" strokeLinecap="round" strokeWidth="1" />
    <path d="M10.5 12 H15.5 M10.5 15 H15.5 M10.5 12 V18.5 M10.5 15 C13 15 14.5 14.5 14.5 13.5 C14.5 12.5 13 12 10.5 12 M13 15 L16 19" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
    <path d="M23 11 C24.5 13 24.5 17 23 19" strokeWidth="1.4" strokeLinecap="round" />
    <path d="M26 8 C28.5 11.5 28.5 19.5 26 23" strokeWidth="1.4" strokeLinecap="round" />
  </svg>
);

interface HomeViewProps {
  products: Product[];
  categories: Category[];
  onNavigate: (view: string, param?: string) => void;
  onSelectProduct: (product: Product) => void;
  onOpenQuickView: (product: Product, variation?: ProductVariation) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  products,
  categories,
  onNavigate,
  onSelectProduct,
  onOpenQuickView
}) => {
  const [activeTab, setActiveTab] = useState<'featured' | 'bestsellers' | 'new'>('featured');
  const [failedImageUrls, setFailedImageUrls] = useState<Set<string>>(new Set());
  const mediaInventory = useAvailableMediaInventory();

  const handleImageError = (url: string) => {
    setFailedImageUrls((prev) => {
      const updated = new Set(prev);
      updated.add(url);
      return updated;
    });
  };

  const genuineProducts = useMemo(() => {
    return products.filter((p: Product) => isGenuineProduct(p) && p.active !== false && (p as any).status !== 'draft');
  }, [products]);

  const filteredProducts = useMemo(() => {
    let base: Product[] = genuineProducts;
    if (activeTab === 'bestsellers') {
      const best = genuineProducts.filter((p) => p.isBestseller);
      if (best.length > 0) base = best;
    } else if (activeTab === 'new') {
      const newItems = genuineProducts.filter((p) => p.isNewArrival);
      if (newItems.length > 0) base = newItems;
    } else {
      // 'featured' tab: prioritize featured products, backfilled with newest active catalog pieces
      const feat = genuineProducts.filter((p) => p.isFeatured);
      if (feat.length >= 8) {
        base = feat;
      } else {
        const seenIds = new Set(feat.map((p) => p.id));
        const remaining = genuineProducts.filter((p) => !seenIds.has(p.id));
        base = [...feat, ...remaining];
      }
    }

    // Ensure products with verified renderable photos always appear ahead of media-less legacy rows
    return [...base].sort((a, b) => {
      const aHas = hasRenderableProductImage(a, mediaInventory) ? 1 : 0;
      const bHas = hasRenderableProductImage(b, mediaInventory) ? 1 : 0;
      return bHas - aHas;
    });
  }, [genuineProducts, activeTab, mediaInventory]);

  const recentlySoldProducts = useMemo(() => {
    return genuineProducts
      .filter((p) => isProductSold(p))
      .sort((a, b) => getSoldTimestamp(b) - getSoldTimestamp(a));
  }, [genuineProducts]);

  const handleShopNow = () => {
    const el = document.getElementById('shop-products');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    } else {
      onNavigate('shop', 'all');
    }
  };

  const handleExploreCollection = () => {
    const el = document.getElementById('categories-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth' });
    } else {
      onNavigate('shop', 'necklaces');
    }
  };

  return (
    <div className="space-y-16 pb-16">
      {/* Homepage SEO & Jewelry Store Structured Data via react-helmet-async */}
      <MetadataManager
        title="VIDHYAA Jewellery Studio | Premium Women's Jewellery & Watches"
        description="Shop exclusive handcrafted gold imitation jewellery, certified 92.5 sterling silver, luxury watches, and oxidised bridal & festive collections with insured pan-India delivery."
        image="/hero-section-image-final.jpg"
      />

      {/* 1. Hero Section - Original Hero Banner with Teak Green Buttons */}
      <section className="relative w-full bg-[#2b040c] border-b border-[#e5c158]/20 flex items-center justify-center overflow-hidden">
        <div className="relative w-full max-w-[1920px] mx-auto">
          {/* Original Hero Banner Image */}
          <img
            src="/hero-section-image-final.jpg"
            alt="VIDHYAA Jewellery Studio - Timeless Jewellery"
            className="w-full h-auto block select-none"
            loading="eager"
            onError={(e) => {
              const img = e.currentTarget;
              if (img.dataset.fallbackApplied === '1') return;
              img.dataset.fallbackApplied = '1';
              img.src = '/vidhyaa-home-hero.jpg';
            }}
          />

          {/* Button 1: SHOP NOW directly over the original SHOP NOW button */}
          <button
            onClick={handleShopNow}
            style={{
              position: 'absolute',
              left: '4.14%',
              top: '64.08%',
              width: '15.47%',
              height: '7.21%',
            }}
            className="bg-[#0F5C4D] hover:bg-[#0A4338] text-[#FAF7F2] font-semibold text-[8px] sm:text-[11px] md:text-xs lg:text-[14px] xl:text-[15px] tracking-[0.10em] uppercase border border-[#0F5C4D] rounded-[2px] shadow-md hover:shadow-lg flex items-center justify-center transition-all duration-200 cursor-pointer hover:scale-[1.01] active:scale-[0.99] z-20"
            title="Shop Now - View All Jewellery"
            aria-label="Shop Now"
          >
            <span>SHOP NOW &rarr;</span>
          </button>

          {/* Button 2: EXPLORE COLLECTION directly over the original EXPLORE COLLECTION button */}
          <button
            onClick={handleExploreCollection}
            style={{
              position: 'absolute',
              left: '20.70%',
              top: '64.08%',
              width: '20.16%',
              height: '7.21%',
            }}
            className="bg-[#0F5C4D] hover:bg-[#0A4338] text-[#FAF7F2] font-semibold text-[7.5px] sm:text-[10px] md:text-[11.5px] lg:text-[13px] xl:text-[14px] tracking-[0.08em] uppercase border border-[#0F5C4D] rounded-[2px] shadow-md hover:shadow-lg flex items-center justify-center transition-all duration-200 cursor-pointer hover:scale-[1.01] active:scale-[0.99] z-20"
            title="Explore Curated Jewellery Collections"
            aria-label="Explore Collection"
          >
            <span>EXPLORE COLLECTION &rarr;</span>
          </button>
        </div>
      </section>

      {/* 2. Jewellery Category Section - 9 Large Circular Category Thumbnails (5+4 Desktop, 2-Col Centered Mobile) */}
      <div id="shop-by-category" />
      <section id="categories-section" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
        <div className="text-center max-w-2xl mx-auto mb-10 sm:mb-12">
          <span className="text-xs font-bold tracking-[0.25em] text-[#0F4C4A] uppercase">
            Curated For You
          </span>
          <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#241C1A] mt-1.5 text-balance">
            Shop by Category
          </h2>
          <div className="w-16 h-0.5 bg-[#DFB982] mx-auto mt-3.5" />
        </div>

        {(() => {
          const storefrontCategories = [
            // First Row (5 categories on desktop)
            {
              name: 'Necklace Sets',
              slug: 'necklaces',
              image: '/categories/thumb_necklaces.jpg'
            },
            {
              name: 'Earrings / Cuffs',
              slug: 'earrings-cuffs',
              image: '/categories/thumb_earrings_cuffs.jpg'
            },
            {
              name: 'Kada & Bangles',
              slug: 'kada-bangles',
              image: '/categories/thumb_kada_bangles.jpg'
            },
            {
              name: 'Rings',
              slug: 'rings',
              image: '/categories/thumb_rings.jpg'
            },
            {
              name: 'Mangalsutra',
              slug: 'mangalsutra',
              image: '/categories/thumb_mangalsutra.jpg'
            },
            // Second Row (4 centered categories on desktop)
            {
              name: 'Devotional Jewellery',
              slug: 'devotional-jewellery',
              image: '/categories/thumb_devotional.jpg'
            },
            {
              name: 'Watches',
              slug: 'watches',
              image: '/categories/thumb_watches.jpg'
            },
            {
              name: 'Oxidised Jewellery',
              slug: 'oxidised-jewellery',
              image: '/categories/thumb_oxidised.jpg'
            },
            {
              name: 'Choker',
              slug: 'choker',
              image: '/categories/thumb_choker.jpg'
            }
          ];

          return (
            <div className="grid grid-cols-2 lg:grid-cols-10 gap-x-5 gap-y-8 sm:gap-x-8 sm:gap-y-10 lg:gap-x-4 lg:gap-y-12 xl:gap-x-6 xl:gap-y-14 max-w-7xl mx-auto items-start justify-items-center">
              {storefrontCategories.map((cat, idx) => {
                const catImgUrl = resolveSafeProductImageUrl(cat.image, mediaInventory);
                const effectiveCatImg =
                  failedImageUrls.has(cat.image) || catImgUrl === JEWELLERY_PLACEHOLDER_IMAGE
                    ? resolveCategoryCoverImage(cat.slug, cat.slug)
                    : catImgUrl;
                const finalSrc = failedImageUrls.has(effectiveCatImg)
                  ? JEWELLERY_PLACEHOLDER_IMAGE
                  : effectiveCatImg;

                // Desktop 5 + 4 balanced alignment: each item spans 2 of 10 tracks;
                // item 6 (index 5) starts at track 2 so the 4 second-row items sit centered with equal left/right margins.
                // Mobile 2-column layout: the 9th item spans both columns and centers horizontally.
                const gridPlacementClass =
                  idx === 5
                    ? 'lg:col-start-2 lg:col-span-2'
                    : idx === 8
                      ? 'col-span-2 lg:col-span-2'
                      : 'lg:col-span-2';

                return (
                  <button
                    key={cat.slug}
                    type="button"
                    onClick={() => onNavigate('collections', cat.slug)}
                    aria-label={`Explore ${cat.name}`}
                    title={`Explore ${cat.name}`}
                    className={`${gridPlacementClass} group flex flex-col items-center text-center cursor-pointer rounded-2xl p-1 w-full max-w-[180px] sm:max-w-[210px] lg:max-w-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#802336] focus-visible:ring-offset-4 focus-visible:ring-offset-[#FAF7F2] transition-transform duration-200 ease-out active:scale-[0.97]`}
                  >
                    {/* Large Circular Luxury Jewellery Medallion (identical dimensions across all 9 categories) */}
                    <div className="w-36 h-36 sm:w-44 sm:h-44 lg:w-40 lg:h-40 xl:w-48 xl:h-48 rounded-full p-[6px] sm:p-2 bg-gradient-to-br from-[#F7E8CF] via-[#FFFDF9] to-[#DFB982]/75 ring-1 ring-[#DFB982]/90 shadow-[0_12px_30px_-14px_rgba(36,28,26,0.22)] transition-all duration-300 ease-out lg:group-hover:-translate-y-1 group-hover:ring-[#802336]/75 group-hover:shadow-[0_20px_40px_-16px_rgba(128,35,54,0.28)] flex items-center justify-center shrink-0">
                      <div className="w-full h-full rounded-full overflow-hidden bg-[#F5EFE6] ring-1 ring-white/90 relative aspect-square">
                        <img
                          src={finalSrc}
                          alt={cat.name}
                          className="w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.06]"
                          loading="eager"
                          referrerPolicy="no-referrer"
                          onError={() => handleImageError(effectiveCatImg)}
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-black/[0.04] group-hover:ring-[#DFB982]/30 transition-colors duration-300"
                        />
                      </div>
                    </div>

                    {/* Clear Category Name Below Circle */}
                    <span className="font-serif text-[15px] sm:text-base lg:text-[17px] xl:text-[18px] font-semibold text-[#241C1A] group-hover:text-[#802336] transition-colors duration-200 leading-snug tracking-[0.01em] mt-3.5 sm:mt-4 px-1">
                      {cat.name}
                    </span>
                    <span
                      aria-hidden="true"
                      className="block h-[1.5px] w-0 bg-[#DFB982] group-hover:w-10 transition-all duration-300 ease-out mt-1.5 rounded-full"
                    />
                  </button>
                );
              })}
            </div>
          );
        })()}
      </section>

      {/* 2.5 Live Shopping Atelier Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-gradient-to-r from-[#241C1A] via-[#3B1E22] to-[#1C1615] rounded-3xl p-6 sm:p-8 border border-[#DFB982]/40 shadow-xl flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden">
          <div className="space-y-2 z-10 text-center md:text-left">
            <div className="inline-flex items-center gap-2 bg-[#802336] text-white text-xs font-bold uppercase px-3 py-1 rounded-full animate-pulse">
              <span className="w-2 h-2 rounded-full bg-white" />
              <span>LIVE BROADCAST ON AIR</span>
            </div>
            <h3 className="font-serif text-2xl sm:text-3xl font-bold text-white tracking-wide">
              VIDHYAA Studio Live Shopping Experience
            </h3>
            <p className="text-xs sm:text-sm text-[#E8DCCF] max-w-xl leading-relaxed">
              Watch real-time live demonstrations of royal polki chokers, certified 92.5 sterling silver, and swiss-style watches. Claim <strong>15% OFF</strong> live exclusive discounts and chat with our master stylists!
            </p>
          </div>

          <div className="flex items-center gap-3 z-10 flex-shrink-0">
            <button
              onClick={() => onNavigate('go-live')}
              className="bg-[#DFB982] hover:bg-[#c9a36b] text-[#241C1A] px-6 py-3.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer shadow-lg flex items-center gap-2"
            >
              <span>Join Live Stream</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

      {/* 3. Featured Products Responsive Grid */}
      <section id="shop-products" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-8">
          <div>
            <span className="text-xs font-bold tracking-[0.25em] text-[#0F4C4A] uppercase">
              Trending & Handcrafted Heirlooms
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#241C1A]">
              Featured Jewellery
            </h2>
          </div>

          {/* Filter Tabs */}
          <div className="flex items-center p-1 bg-[#F4EBE1] rounded-xl border border-[#E8DCCF]">
            <button
              onClick={() => setActiveTab('featured')}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'featured'
                  ? 'bg-[#0F4C4A] text-white shadow-xs'
                  : 'text-gray-600 hover:text-black'
              }`}
            >
              Featured
            </button>
            <button
              onClick={() => setActiveTab('bestsellers')}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'bestsellers'
                  ? 'bg-[#0F4C4A] text-white shadow-xs'
                  : 'text-gray-600 hover:text-black'
              }`}
            >
              Best Sellers
            </button>
            <button
              onClick={() => setActiveTab('new')}
              className={`px-4 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                activeTab === 'new'
                  ? 'bg-[#0F4C4A] text-white shadow-xs'
                  : 'text-gray-600 hover:text-black'
              }`}
            >
              New Arrivals
            </button>
          </div>
        </div>

        {/* Product Grid */}
        {filteredProducts.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#E8DCCF] p-8 sm:p-12 text-center space-y-3">
            <div className="w-12 h-12 rounded-full bg-[#0F5B46]/10 flex items-center justify-center mx-auto text-[#0F5B46]">
              <Sparkles className="w-6 h-6" />
            </div>
            <h3 className="font-serif text-lg sm:text-xl font-bold text-[#241C1A]">
              No Jewellery Designs Currently Listed
            </h3>
            <p className="text-xs sm:text-sm text-gray-600 max-w-md mx-auto">
              Please explore our complete collection or add new pieces through the Administrator Executive Portal.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredProducts.slice(0, 8).map((prod: Product) => (
              <ProductCard
                key={prod.id}
                product={prod}
                onSelectProduct={onSelectProduct}
                onOpenQuickView={onOpenQuickView}
              />
            ))}
          </div>
        )}

        <div className="text-center mt-10">
          <button
            onClick={() => onNavigate('shop', 'all')}
            className="inline-flex items-center gap-2 bg-transparent hover:bg-[#0F4C4A] text-[#0F4C4A] hover:text-white border-2 border-[#0F4C4A] px-8 py-3.5 rounded-xl text-xs font-bold uppercase tracking-wider transition-all cursor-pointer shadow-xs hover:shadow-md"
          >
            <span>Explore All {genuineProducts.length} Designs</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* NEW: Premium SHOPPING VIDEO Section */}
      <ShopByVideoSection
        products={products}
        onSelectProduct={onSelectProduct}
      />

      {/* Recently Sold Collection Showcase */}
      {recentlySoldProducts.length > 0 && (
        <section
          id="recently-sold-collection"
          className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8 pb-4 border-b border-[#E8DCCF]">
            <div>
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#802336]">
                Atelier Archive • Patron Favourites
              </span>
              <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#241C1A] mt-1">
                Recently Sold Collection
              </h2>
              <p className="text-xs sm:text-sm text-gray-600 mt-1 max-w-xl">
                Timeless handcrafted pieces recently claimed by our patrons. Displayed as part of our atelier gallery.
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('shop', 'recently-sold')}
              className="self-start md:self-auto inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#802336] hover:text-[#5E1221] border border-[#802336]/30 hover:border-[#802336] bg-[#FAF7F2] hover:bg-white px-4 py-2.5 rounded-xl transition-all cursor-pointer"
            >
              <span>View All Recently Sold ({recentlySoldProducts.length})</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {recentlySoldProducts.slice(0, 8).map((prod: Product) => (
              <ProductCard
                key={prod.id}
                product={prod}
                onSelectProduct={onSelectProduct}
                onOpenQuickView={onOpenQuickView}
              />
            ))}
          </div>
        </section>
      )}

      {/* 5. Featured Collections Banner Duo */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-2 gap-8">
        <div
          className="relative rounded-3xl overflow-hidden aspect-[4/3] group cursor-pointer shadow-lg bg-white flex items-center justify-center"
          onClick={() => onNavigate('shop', 'necklaces')}
        >
          <img
            src="/categories/necklaces_category.jpg"
            alt="Necklaces & Bridal Sets"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
            onError={(e) => {
              const img = e.currentTarget;
              if (img.dataset.fallbackApplied === '1') return;
              img.dataset.fallbackApplied = '1';
              img.src = JEWELLERY_PLACEHOLDER_IMAGE;
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent pointer-events-none" />
          <div className="absolute inset-x-0 bottom-0 p-8 text-white space-y-2 pointer-events-none">
            <span className="text-xs font-bold text-[#DFB982] uppercase tracking-widest">
              Royal Heritage Collection
            </span>
            <h3 className="font-serif text-2xl sm:text-3xl font-bold">
              Necklaces & Bridal Sets
            </h3>
            <p className="text-xs text-gray-300 max-w-sm line-clamp-2">
              Regal bridal chokers, temple necklaces, and 22K micron gold-plated heirlooms with matching earrings.
            </p>
            <div className="pt-2 flex items-center gap-1 text-xs font-semibold text-[#DFB982]">
              <span>Discover Collection</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </div>
        </div>

        <div
          className="relative rounded-3xl overflow-hidden aspect-[4/3] group cursor-pointer shadow-lg bg-white flex items-center justify-center"
          onClick={() => onNavigate('shop', 'kangan-kada-and-bracelet')}
        >
          <img
            src="/categories/kada_bangles_category.jpg"
            alt="Royal Kangan & Kadas"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
            onError={(e) => {
              const img = e.currentTarget;
              if (img.dataset.fallbackApplied === '1') return;
              img.dataset.fallbackApplied = '1';
              img.src = JEWELLERY_PLACEHOLDER_IMAGE;
            }}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent pointer-events-none" />
          <div className="absolute inset-x-0 bottom-0 p-8 text-white space-y-2 pointer-events-none">
            <span className="text-xs font-bold text-[#DFB982] uppercase tracking-widest">
              Artisan Wristwear
            </span>
            <h3 className="font-serif text-2xl sm:text-3xl font-bold">
              Royal Kangan & Kadas
            </h3>
            <p className="text-xs text-gray-300 max-w-sm line-clamp-2">
              Handcrafted 22K micro gold plated kangan, artisanal openable kadas, and luxury American diamond bracelets.
            </p>
            <div className="pt-2 flex items-center gap-1 text-xs font-semibold text-[#DFB982]">
              <span>Shop Wristwear</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
            </div>
          </div>
        </div>
      </section>

      {/* 6. Trust & Craftsmanship Section */}
      <section className="bg-[#FAF7F2] py-14 border-y border-[#E8DCCF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="text-xs font-bold tracking-[0.25em] text-[#802336] uppercase">
              The VIDHYAA Promise
            </span>
            <h2 className="font-serif text-3xl sm:text-4xl font-bold text-[#241C1A] mt-1">
              Why Discerning Women Choose VIDHYAA
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="bg-white p-8 rounded-2xl border border-[#E8DCCF] shadow-sm text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-[#FAF7F2] border border-[#D4AF37] flex items-center justify-center mx-auto text-[#802336]">
                <ShieldCheck className="w-7 h-7" />
              </div>
              <h3 className="font-serif text-lg font-bold text-[#3B1E22]">
                Certified 92.5 Silver & 24K Plating
              </h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                Authentic hallmarked purity stamp on every sterling silver piece and durable 24K micro-gold plating that resists daily fading.
              </p>
            </div>

            <div className="bg-white p-8 rounded-2xl border border-[#E8DCCF] shadow-sm text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-[#FAF7F2] border border-[#0F4C4A] flex items-center justify-center mx-auto text-[#0F4C4A]">
                <Truck className="w-7 h-7" />
              </div>
              <h3 className="font-serif text-lg font-bold text-[#3B1E22]">
                Insured Pan-India Express Delivery
              </h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                Prompt dispatch within 24 hours with BlueDart & Delhivery express tracking right to your doorstep anywhere in India.
              </p>
            </div>

            <div className="bg-white p-8 rounded-2xl border border-[#E8DCCF] shadow-sm text-center space-y-3">
              <div className="w-14 h-14 rounded-full bg-[#FAF7F2] border border-[#D4AF37] flex items-center justify-center mx-auto text-[#802336]">
                <Sparkles className="w-7 h-7" />
              </div>
              <h3 className="font-serif text-lg font-bold text-[#3B1E22]">
                Instant UPI & Card Verification
              </h3>
              <p className="text-xs text-gray-600 leading-relaxed">
                Pay seamlessly via UPI (Google Pay, PhonePe, Paytm, BHIM), Credit Cards, or Debit Cards with zero transaction surcharges and bank-level safety.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 7. Patron Reviews / Testimonials */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <span className="text-xs font-bold tracking-[0.25em] text-[#802336] uppercase">
            Patron Love
          </span>
          <h2 className="font-serif text-3xl font-bold text-[#241C1A] mt-1">
            Cherished by Women Across India
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              name: 'Dr. Ananya Mathur',
              city: 'Jaipur',
              piece: 'Padmavati Royal Kundan Set',
              quote: 'Wore the Kundan choker for my cousin’s wedding and received non-stop compliments. The finish is indistinguishable from solid heritage gold!'
            },
            {
              name: 'Pooja Iyer',
              city: 'Bangalore',
              piece: '92.5 Silver Solitaire Ring',
              quote: 'The 92.5 stamp is genuine and the stone sparkles brilliantly even under dim evening lights. Very prompt delivery within 3 days.'
            },
            {
              name: 'Meera Deshmukh',
              city: 'Mumbai',
              piece: 'Aurelia Rose Gold Mesh Watch',
              quote: 'The magnetic mesh strap is so comfortable. It looks like a high-end luxury Swiss watch. Super impressed with VIDHYAA packaging.'
            }
          ].map((item, idx) => (
            <div
              key={idx}
              className="bg-white p-6 rounded-2xl border border-[#E8DCCF] shadow-sm flex flex-col justify-between"
            >
              <div>
                <div className="flex text-[#D4AF37] mb-3">
                  {[...Array(5)].map((_, i) => (
                    <Star key={i} className="w-4 h-4 fill-[#D4AF37]" />
                  ))}
                </div>
                <p className="text-xs text-gray-700 italic leading-relaxed">
                  "{item.quote}"
                </p>
              </div>
              <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-xs">
                <div>
                  <h4 className="font-bold text-[#3B1E22]">{item.name}</h4>
                  <span className="text-gray-400 text-[11px]">{item.city}</span>
                </div>
                <span className="text-[10px] text-[#802336] font-medium bg-[#FAF7F2] px-2 py-0.5 rounded">
                  {item.piece}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
