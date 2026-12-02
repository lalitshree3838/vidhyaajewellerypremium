import React, { useState, useEffect } from 'react';
import {
  BarChart3,
  Package,
  ShoppingBag,
  Settings,
  Plus,
  Edit,
  Trash2,
  Copy,
  Eye,
  CheckCircle,
  AlertCircle,
  Truck,
  RotateCcw,
  RefreshCw,
  Sparkles,
  Search,
  Layers,
  X,
  Save,
  Printer,
  Star,
  MessageSquare,
  Check,
  ArrowRight,
  Clock,
  ShieldCheck,
  TrendingUp,
  Tag,
  Radio,
  Users,
  Shield,
  KeyRound,
  CreditCard,
  LogOut,
  Menu,
  ChevronRight,
  Gem,
  Lock,
  Smartphone,
  History,
  DollarSign,
  Upload,
  Image as ImageIcon,
  Loader2
} from 'lucide-react';
import { Product, ProductVariation, Order, OrderStatus, Category, StoreSettings, Review } from '../types';
import { CategoryCMSPanel } from '../components/admin/CategoryCMSPanel';
import { VideoDropzoneUploader, VideoPipelineEvent } from '../components/admin/VideoDropzoneUploader';
import { AdminLoginView } from '../components/admin/AdminLoginView';
import { AdminSecurityDashboard } from '../components/admin/AdminSecurityDashboard';
import { AdminManagementPanel } from '../components/admin/AdminManagementPanel';
import { AdminMarketingPanel } from '../components/admin/AdminMarketingPanel';
import { AdminJewelleryPanel } from '../components/admin/AdminJewelleryPanel';
import { AdminCashfreeSettingsPanel } from '../components/admin/AdminCashfreeSettingsPanel';
import { AdminSensitiveActionModal } from '../components/admin/AdminSensitiveActionModal';
import { logAuditEvent } from '../lib/securityService';
import {
  saveProduct,
  deleteProduct,
  fetchAllOrders,
  updateOrderStatus,
  confirmOrderPaymentAdmin,
  isOrderPaid,
  formatFullAddress,
  formatIndianPhone,
  saveCategory,
  deleteCategory,
  updateStoreSettings,
  forceReseedCatalog,
  fetchAllReviews,
  deleteReview
} from '../lib/dbService';
import { useAuth } from '../context/AuthContext';
import { isGenuineImageUrl } from '../lib/sampleData';
import { calculateDiscountPercent, formatPrice, validatePrices } from '../lib/priceUtils';
import { isProductSold } from '../components/SoldOutBadge';
import {
  JEWELLERY_PLACEHOLDER_IMAGE,
  getProductPrimaryImage,
  hasRenderableProductImage,
  resolveSafeProductImageUrl,
  uploadProductImageToStorage,
  uploadMultipleProductImages,
  useAvailableMediaInventory
} from '../lib/storageService';
import { validateDirectPlayableVideoUrl } from '../lib/videoFallback';
import {
  createInitialPipelineStages,
  fetchProductionGatewayStatus,
  isCanonicalProductionMediaUrl,
  isPreviewGatewayMode,
  readBackProductionProduct,
  verifyProductionMediaLive,
  PipelineStageItem,
  PipelineStageKey,
  PipelineStageStatus,
  ProductionGatewayStatus
} from '../lib/productionMediaClient';

interface AdminViewProps {
  products: Product[];
  categories: Category[];
  storeSettings: StoreSettings;
  catalogError?: string | null;
  onRefreshData: () => Promise<void>;
  onExitAdmin: () => void;
  onNavigateGoLive?: () => void;
  onNavigateCategory?: (categoryId: string) => void;
}

export const AdminView: React.FC<AdminViewProps> = ({
  products,
  categories,
  storeSettings,
  catalogError,
  onRefreshData,
  onExitAdmin,
  onNavigateGoLive,
  onNavigateCategory
}) => {
  const { user, isAdmin, adminSessionActive, adminUser, logoutAdminSession, signOut } = useAuth();
  const mediaInventory = useAvailableMediaInventory();
  const [adminNotice, setAdminNotice] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  // Authentication session state for dedicated /admin/login gate
  const [adminAuthSession, setAdminAuthSession] = useState<boolean>(() => {
    return Boolean(adminSessionActive);
  });

  useEffect(() => {
    setAdminAuthSession(Boolean(adminSessionActive));
  }, [adminSessionActive]);

  // Mobile sidebar drawer state
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Inactivity auto-lock and warning state (15 min policy with 60s countdown)
  const [inactivityWarning, setInactivityWarning] = useState(false);
  const [countdownSeconds, setCountdownSeconds] = useState(60);

  const handleAdminLogout = async (reason = 'ADMIN_MANUAL_LOGOUT') => {
    setInactivityWarning(false);
    setAdminAuthSession(false);
    await logoutAdminSession();
    await signOut();
    await logAuditEvent({
      adminId: user?.uid || adminUser?.email || 'super_admin',
      adminEmail: user?.email || adminUser?.email || 'anavneeraj2003@gmail.com',
      action: reason === 'SESSION_INACTIVITY_AUTOLOCK' ? 'SESSION_EXPIRED_AUTOLOCK' : 'ADMIN_LOGOUT',
      category: 'auth',
      ipAddress: '103.212.144.20',
      userAgent: navigator.userAgent,
      result: 'success',
      details: reason === 'SESSION_INACTIVITY_AUTOLOCK'
        ? 'Executive admin session secured following 15 minutes of inactivity.'
        : 'Administrator manual logout from Executive Portal.'
    });
  };

  useEffect(() => {
    if (!adminAuthSession) return;

    let warningTimer: any;
    let autoLockTimer: any;
    let countdownInterval: any;

    const INACTIVITY_LIMIT_MS = 14 * 60 * 1000; // 14 mins until warning
    const WARNING_DURATION_MS = 60 * 1000; // 60s warning countdown

    const resetInactivityTimers = () => {
      setInactivityWarning(false);
      setCountdownSeconds(60);
      clearTimeout(warningTimer);
      clearTimeout(autoLockTimer);
      clearInterval(countdownInterval);

      warningTimer = setTimeout(() => {
        setInactivityWarning(true);
        setCountdownSeconds(60);

        countdownInterval = setInterval(() => {
          setCountdownSeconds((prev) => {
            if (prev <= 1) {
              clearInterval(countdownInterval);
              return 0;
            }
            return prev - 1;
          });
        }, 1000);

        autoLockTimer = setTimeout(async () => {
          await handleAdminLogout('SESSION_INACTIVITY_AUTOLOCK');
        }, WARNING_DURATION_MS);
      }, INACTIVITY_LIMIT_MS);
    };

    const activityEvents = ['mousemove', 'keydown', 'mousedown', 'touchstart', 'scroll'];
    const handleActivity = () => {
      if (!inactivityWarning) {
        resetInactivityTimers();
      }
    };

    activityEvents.forEach((ev) => window.addEventListener(ev, handleActivity));
    resetInactivityTimers();

    return () => {
      activityEvents.forEach((ev) => window.removeEventListener(ev, handleActivity));
      clearTimeout(warningTimer);
      clearTimeout(autoLockTimer);
      clearInterval(countdownInterval);
    };
  }, [adminAuthSession, inactivityWarning]);

  // Active navigation tab
  const [activeTab, setActiveTab] = useState<
    | 'overview'
    | 'products'
    | 'orders'
    | 'categories'
    | 'customers'
    | 'marketing'
    | 'jewellery'
    | 'payments'
    | 'reviews'
    | 'analytics'
    | 'admin_management'
    | 'security'
    | 'settings'
  >('overview');

  // Sensitive action confirmation modal state
  const [sensitiveModal, setSensitiveModal] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    actionLabel: string;
    isDestructive?: boolean;
    onConfirm: () => Promise<void> | void;
  }>({
    isOpen: false,
    title: '',
    description: '',
    actionLabel: '',
    isDestructive: true,
    onConfirm: () => {}
  });

  // Orders State
  const [orders, setOrders] = useState<Order[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(false);
  const [orderSearchQuery, setOrderSearchQuery] = useState('');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('all');
  const [selectedOrderDetails, setSelectedOrderDetails] = useState<Order | null>(null);
  const [courierInput, setCourierInput] = useState('');
  const [trackingNumberInput, setTrackingNumberInput] = useState('');
  const [orderStatusInput, setOrderStatusInput] = useState<OrderStatus>('Pending');
  const [updatingFulfillment, setUpdatingFulfillment] = useState(false);
  const [fulfillmentSavedMsg, setFulfillmentSavedMsg] = useState<string | null>(null);
  const [confirmingPaymentId, setConfirmingPaymentId] = useState<string | null>(null);

  // Reviews State
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);

  // Local reactive states for instantaneous catalog & category updates
  const [localProducts, setLocalProducts] = useState<Product[]>(products);
  const [localCategories, setLocalCategories] = useState<Category[]>(categories);
  const [isRefreshingCatalog, setIsRefreshingCatalog] = useState(false);

  useEffect(() => {
    setLocalProducts(products);
  }, [products]);

  useEffect(() => {
    setLocalCategories(categories);
  }, [categories]);

  // Ensure Admin Panel fetches the absolute latest database records upon mount
  useEffect(() => {
    onRefreshData().catch((err) => {
      console.warn('[AdminView] Auto-refresh catalog notice:', err);
    });

    const handleProductsUpdated = (e: any) => {
      if (e.detail && Array.isArray(e.detail)) {
        setLocalProducts(e.detail);
      }
    };
    window.addEventListener('vidhyaa_products_updated', handleProductsUpdated);
    return () => window.removeEventListener('vidhyaa_products_updated', handleProductsUpdated);
  }, []);

  const handleManualRefreshCatalog = async () => {
    setIsRefreshingCatalog(true);
    try {
      await onRefreshData();
    } catch (err: any) {
      console.error('[AdminView] Manual refresh error:', err);
    } finally {
      setIsRefreshingCatalog(false);
    }
  };

  // Product Deletion Confirmation Modal State
  const [productToDelete, setProductToDelete] = useState<Product | null>(null);
  const [isDeletingProduct, setIsDeletingProduct] = useState(false);
  const [deleteProductError, setDeleteProductError] = useState<string | null>(null);
  const [deleteProductSuccess, setDeleteProductSuccess] = useState<string | null>(null);

  // Product Filter & Edit Modal State
  const [productSearch, setProductSearch] = useState('');
  const [productCategoryFilter, setProductCategoryFilter] = useState('all');
  const [productStockFilter, setProductStockFilter] = useState<'all' | 'in_stock' | 'low_stock' | 'out_of_stock' | 'sold'>('all');
  const [togglingSoldId, setTogglingSoldId] = useState<string | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isCreatingNewProduct, setIsCreatingNewProduct] = useState(false);
  const [confirmFirstProductionCreate, setConfirmFirstProductionCreate] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [saveProductError, setSaveProductError] = useState<string | null>(null);
  const [saveProductSuccess, setSaveProductSuccess] = useState<string | null>(null);
  const [imageUrlInput, setImageUrlInput] = useState('');
  const productFormRef = React.useRef<HTMLFormElement>(null);

  const reportSaveError = (msg: string) => {
    setSaveProductError(msg);
    setSaveProductSuccess(null);
    productFormRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };
  
  // Dedicated Image Upload State (Supports multi-image selection & per-variation upload)
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const [selectedFilesForUpload, setSelectedFilesForUpload] = useState<
    Array<{
      file: File;
      previewUrl: string;
      name: string;
      size: number;
    }>
  >([]);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageUploadProgress, setImageUploadProgress] = useState(0);
  const [uploadingVariationIdx, setUploadingVariationIdx] = useState<number | null>(null);
  const [imageUploadStatus, setImageUploadStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Hostinger Production Upload Gateway & 7-Stage Pipeline State
  const isPreviewGateway = isPreviewGatewayMode();
  const [gatewayStatus, setGatewayStatus] = useState<ProductionGatewayStatus | null>(null);
  const [checkingGatewayStatus, setCheckingGatewayStatus] = useState(false);
  const [pipelineStages, setPipelineStages] = useState<PipelineStageItem[]>(() => createInitialPipelineStages());
  const [verifiedProductionUrls, setVerifiedProductionUrls] = useState<string[]>([]);
  const [lastSavedForVerification, setLastSavedForVerification] = useState<Product | null>(null);
  const [retryingVerification, setRetryingVerification] = useState(false);

  const applyGatewayStatusToPipeline = (status: ProductionGatewayStatus | null) => {
    if (!isPreviewGateway) {
      updatePipelineStage(
        'gateway_ready',
        'done',
        'Running directly on Hostinger Production (https://vidhyaajewellerystudio.com).'
      );
      return;
    }
    if (!status) {
      updatePipelineStage('gateway_ready', 'active', 'Checking Hostinger Production Upload Gateway...');
      return;
    }
    if (status.configured && status.hostingerGatewayDeployed) {
      updatePipelineStage(
        'gateway_ready',
        'done',
        `Ready (Key ${status.keyId} • Live Catalog: ${status.liveCatalogCount ?? 'reachable'})`
      );
    } else if (!status.configured) {
      updatePipelineStage(
        'gateway_ready',
        'error',
        'Set VIDHYAA_PROD_UPLOAD_SECRET in AI Studio Secrets & Hostinger private config.'
      );
    } else {
      updatePipelineStage(
        'gateway_ready',
        'error',
        'AI Studio secret set, but Hostinger gateway PHP endpoints are not deployed yet.'
      );
    }
  };

  const resetPipelineState = () => {
    const initial = createInitialPipelineStages();
    setPipelineStages(
      initial.map((item) => {
        if (item.key !== 'gateway_ready') return item;
        if (!isPreviewGateway) {
          return {
            ...item,
            status: 'done',
            detail: 'Running directly on Hostinger Production.'
          };
        }
        if (gatewayStatus?.configured && gatewayStatus?.hostingerGatewayDeployed) {
          return {
            ...item,
            status: 'done',
            detail: `Ready (Key ${gatewayStatus.keyId} • Live Catalog: ${gatewayStatus.liveCatalogCount ?? 'reachable'})`
          };
        }
        if (gatewayStatus && !gatewayStatus.configured) {
          return {
            ...item,
            status: 'error',
            detail: 'Set VIDHYAA_PROD_UPLOAD_SECRET in AI Studio Secrets & Hostinger private config.'
          };
        }
        return item;
      })
    );
    setImageUploadProgress(0);
    setVerifiedProductionUrls([]);
    setLastSavedForVerification(null);
  };

  const updatePipelineStage = (
    key: PipelineStageKey,
    status: PipelineStageStatus,
    detail?: string
  ) => {
    setPipelineStages((prev) =>
      prev.map((item) => (item.key === key ? { ...item, status, detail } : item))
    );
  };

  const refreshProductionGatewayStatus = async () => {
    if (!isPreviewGateway) {
      applyGatewayStatusToPipeline(null);
      return;
    }
    setCheckingGatewayStatus(true);
    updatePipelineStage('gateway_ready', 'active', 'Checking Hostinger Production Upload Gateway...');
    try {
      const status = await fetchProductionGatewayStatus(true);
      setGatewayStatus(status);
      applyGatewayStatusToPipeline(status);
    } finally {
      setCheckingGatewayStatus(false);
    }
  };

  useEffect(() => {
    if (editingProduct) {
      if (isPreviewGateway) {
        refreshProductionGatewayStatus().catch(() => {});
      } else {
        applyGatewayStatusToPipeline(null);
      }
    }
  }, [Boolean(editingProduct), isPreviewGateway]);

  // Category Modal State
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [isCreatingNewCategory, setIsCreatingNewCategory] = useState(false);
  const [subcatInput, setSubcatInput] = useState('');

  // Settings State
  const [settingsForm, setSettingsForm] = useState<StoreSettings>(storeSettings);
  const [settingsSaved, setSettingsSaved] = useState(false);

  // Seeding Status
  const [isSeeding, setIsSeeding] = useState(false);
  const [seedSuccess, setSeedSuccess] = useState(false);

  // Packing slip printable preview
  const [printOrder, setPrintOrder] = useState<Order | null>(null);

  useEffect(() => {
    loadReviews();
  }, []);

  useEffect(() => {
    if (adminAuthSession) {
      loadOrders();
    }
  }, [adminAuthSession]);

  useEffect(() => {
    setSettingsForm(storeSettings);
  }, [storeSettings]);

  const loadOrders = async () => {
    setLoadingOrders(true);
    try {
      const all = await fetchAllOrders();
      setOrders(all);
    } catch (e) {
      console.error('Error fetching orders for admin:', e);
    } finally {
      setLoadingOrders(false);
    }
  };

  const loadReviews = async () => {
    setLoadingReviews(true);
    try {
      const all = await fetchAllReviews();
      setReviews(all);
    } catch (e) {
      console.warn('Error fetching reviews:', e);
    } finally {
      setLoadingReviews(false);
    }
  };

  // Metrics (exclude Sandbox test orders from live paid revenue)
  const paidOrders = orders.filter((o) => isOrderPaid(o) && !o.isTestOrder && o.paymentEnv !== 'SANDBOX');
  const totalSales = paidOrders.reduce((sum, o) => sum + (Number(o.verifiedAmount ?? o.totalAmount) || 0), 0);

  const todayDateString = new Date().toISOString().split('T')[0];
  const todaySales = paidOrders
    .filter((o) => String(o.createdAt || '').startsWith(todayDateString))
    .reduce((sum, o) => sum + (Number(o.verifiedAmount ?? o.totalAmount) || 0), 0);

  const pendingOrdersCount = orders.filter((o) => o.orderStatus === 'Pending' || o.orderStatus === 'Confirmed').length;
  const processingCount = orders.filter((o) => o.orderStatus === 'Processing' || o.orderStatus === 'Shipped').length;
  const completedOrdersCount = orders.filter((o) => o.orderStatus === 'Delivered').length;
  const lowStockProducts = localProducts.filter((p) => p.stock <= 5);

  // Reseed Catalog
  const handleReseed = () => {
    setSensitiveModal({
      isOpen: true,
      title: 'Reseed Luxury Catalogue',
      description: 'Synchronize initial jewellery catalogue products and categories cleanly? Existing product IDs will be refreshed.',
      actionLabel: 'Reseed Catalogue',
      isDestructive: true,
      onConfirm: async () => {
        setIsSeeding(true);
        setAdminNotice(null);
        try {
          await forceReseedCatalog();
          await onRefreshData();
          await loadOrders();
          await loadReviews();
          setSeedSuccess(true);
          setTimeout(() => setSeedSuccess(false), 3000);
        } catch (e) {
          setAdminNotice({ type: 'error', text: 'Error reseeding catalog: ' + String(e) });
        } finally {
          setIsSeeding(false);
          setSensitiveModal((prev) => ({ ...prev, isOpen: false }));
        }
      }
    });
  };

  // -------------------------------------------------------------
  // Product Operations
  // -------------------------------------------------------------
  const handleOpenNewProduct = () => {
    const defaultCat = categories[0] || { id: 'necklaces', name: 'Necklaces & Necklace Sets', subcategories: ['Necklaces', 'Chokers'] };
    const newProd: Product = {
      id: `prod_${Date.now()}`,
      name: '',
      slug: '',
      categoryId: defaultCat.id,
      categoryName: defaultCat.name,
      subcategory: defaultCat.subcategories[0] || 'Necklaces',
      description: '',
      shortDescription: '',
      material: '22K Micro Gold Plated Brass & Heritage Kundan',
      price: 1999,
      mrp: 3999,
      discountPercent: 50,
      images: [],
      stock: 10,
      inStock: true,
      isSold: false,
      soldAt: '',
      active: true,
      isFeatured: true,
      isBestseller: false,
      isNewArrival: true,
      rating: 5.0,
      reviewCount: 1,
      specifications: { 'Plating': '24K Micro Gold Plated', 'Craft': 'Handcrafted Heirlooms' },
      careInstructions: 'Keep away from water and perfumes. Store in airtight pouch.',
      variations: [
        {
          id: `var_${Date.now()}_1`,
          name: 'Imperial Yellow Gold',
          colorFinish: 'Yellow Gold',
          hexCode: '#D4AF37',
          sku: `VDH-PROD-${Math.floor(100 + Math.random() * 900)}-YG`,
          price: 1999,
          mrp: 3999,
          stock: 8,
          image: '',
          active: true
        }
      ],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    selectedFilesForUpload.forEach((item) => {
      try { URL.revokeObjectURL(item.previewUrl); } catch {}
    });
    setEditingProduct(newProd);
    setIsCreatingNewProduct(true);
    setConfirmFirstProductionCreate(false);
    setSelectedFilesForUpload([]);
    setImageUploadStatus(null);
    setSaveProductError(null);
    setSaveProductSuccess(null);
    setImageUrlInput('');
    resetPipelineState();
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleEditProduct = (prod: Product) => {
    // Deep clone product to prevent mutation of existing state
    selectedFilesForUpload.forEach((item) => {
      try { URL.revokeObjectURL(item.previewUrl); } catch {}
    });
    setEditingProduct(JSON.parse(JSON.stringify(prod)));
    setIsCreatingNewProduct(false);
    setConfirmFirstProductionCreate(false);
    setSelectedFilesForUpload([]);
    setImageUploadStatus(null);
    setSaveProductError(null);
    setSaveProductSuccess(null);
    setImageUrlInput('');
    resetPipelineState();
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    if (savingProduct) return; // Prevent duplicate submission

    setSaveProductError(null);
    setSaveProductSuccess(null);

    // 1. Validate Product Name / Title
    if (!editingProduct.name || !editingProduct.name.trim()) {
      reportSaveError('Design Title is required.');
      return;
    }

    // 2. Validate Category
    if (!editingProduct.categoryId || !editingProduct.categoryId.trim()) {
      reportSaveError('Jewellery Category must be selected.');
      return;
    }

    // 3. Validate Prices
    const sellingPrice = Number(editingProduct.price);
    const originalMrp = Number(editingProduct.mrp) || sellingPrice;
    if (isNaN(sellingPrice) || sellingPrice <= 0) {
      reportSaveError('Selling price must be greater than ₹0.');
      return;
    }
    const priceCheck = validatePrices(originalMrp, sellingPrice);
    if (!priceCheck.valid) {
      reportSaveError(priceCheck.error || 'Selling price cannot exceed Original MRP.');
      return;
    }

    // 4. Validate Stock, Material & Description (explicit validation because form uses noValidate)
    const stockQty = Number(editingProduct.stock);
    if (isNaN(stockQty) || stockQty < 0) {
      reportSaveError('Stock Quantity must be a valid non-negative number (0 or greater).');
      return;
    }

    if (!editingProduct.material || !editingProduct.material.trim()) {
      reportSaveError('Material Composition is required before saving to Hostinger Production.');
      return;
    }

    if (!editingProduct.description || !editingProduct.description.trim()) {
      reportSaveError('Product Description is required before saving to Hostinger Production.');
      return;
    }

    // 4a. Require explicit confirmation before creating a new Production product from Preview
    const operationIntent: 'create' | 'update' = isCreatingNewProduct ? 'create' : 'update';
    if (isPreviewGateway && operationIntent === 'create' && !confirmFirstProductionCreate) {
      reportSaveError(
        `Please check the confirmation box above "Save New Product" to confirm creating product ID "${editingProduct.id}" on Hostinger Production.`
      );
      return;
    }

    // 4b. Validate Product Video URL (if present)
    let normalizedVideoUrl: string | undefined = undefined;
    if (editingProduct.videoUrl && editingProduct.videoUrl.trim()) {
      const videoCheck = validateDirectPlayableVideoUrl(editingProduct.videoUrl);
      if (!videoCheck.valid) {
        reportSaveError(
          videoCheck.error ||
            'Invalid product video URL. Only direct playable MP4, WebM, or MOV video URLs are allowed.'
        );
        return;
      }
      normalizedVideoUrl = videoCheck.normalizedUrl;
    }

    const existingCatalogRecord = localProducts.find((p) => p.id === editingProduct.id);
    const existingCatalogVideoUrl =
      typeof existingCatalogRecord?.videoUrl === 'string' ? existingCatalogRecord.videoUrl.trim() : '';

    setSavingProduct(true);
    try {
      let productImages = [...(editingProduct.images || [])];
      let variationsList = [...(editingProduct.variations || [])];

      // 5. Automatically upload all queued selected files if user picked photos
      if (selectedFilesForUpload.length > 0) {
        updatePipelineStage('video_validation', 'done', `${selectedFilesForUpload.length} image(s) validated for Hostinger Production.`);
        updatePipelineStage('chunk_upload', 'active', 'Uploading queued image(s) to Hostinger Production...');
        setImageUploadProgress(5);
        setImageUploadStatus({
          type: 'success',
          message: `Uploading ${selectedFilesForUpload.length} selected ${selectedFilesForUpload.length === 1 ? 'image' : 'images'} to Hostinger Production...`
        });

        try {
          const uploadedUrls = await uploadMultipleProductImages(
            selectedFilesForUpload.map((item) => item.file),
            editingProduct.name.trim(),
            {
              onFileProgress: (fileIdx, totalFiles, overallPct) => {
                setImageUploadProgress(overallPct);
                updatePipelineStage(
                  'chunk_upload',
                  'active',
                  `Uploading image ${fileIdx + 1}/${totalFiles} to Hostinger Production (${overallPct}%)`
                );
              },
              onStage: (stage) => {
                if (stage === 'verifying') {
                  updatePipelineStage('chunk_upload', 'done', 'Image transfer to Hostinger complete.');
                  updatePipelineStage('file_verified', 'active', 'Verifying live public HTTPS image URL...');
                }
              }
            }
          );

          uploadedUrls.forEach((uploadedUrl) => {
            if (uploadedUrl && !productImages.includes(uploadedUrl)) {
              productImages.push(uploadedUrl);
            }
          });
          setVerifiedProductionUrls((prev) => Array.from(new Set([...prev, ...uploadedUrls])));
          updatePipelineStage('chunk_upload', 'done', `${uploadedUrls.length} image(s) transferred.`);
          updatePipelineStage('file_verified', 'done', `Verified live URL: ${uploadedUrls[uploadedUrls.length - 1]}`);

          selectedFilesForUpload.forEach((item) => {
            try { URL.revokeObjectURL(item.previewUrl); } catch {}
          });
          setSelectedFilesForUpload([]);
          if (fileInputRef.current) fileInputRef.current.value = '';
          // Sync uploaded URLs into form state immediately so they are never lost if saveProduct fails
          setEditingProduct((prev) =>
            prev
              ? {
                  ...prev,
                  images: productImages,
                  _strippedImg: undefined,
                  _imagesCleared: undefined
                }
              : prev
          );
        } catch (uploadErr: any) {
          console.warn('[AdminView] Image upload error during product save:', uploadErr);
          const errMsg = uploadErr?.message || String(uploadErr);
          updatePipelineStage('chunk_upload', 'error', errMsg);
          reportSaveError('Hostinger Production image upload failed: ' + errMsg);
          setSavingProduct(false);
          return;
        }
      }

      // Only populate primary variation image if empty — never clobber distinct variation photos
      if (productImages.length > 0 && variationsList.length > 0) {
        if (!variationsList[0].image || variationsList[0].image.trim() === '') {
          variationsList[0] = { ...variationsList[0], image: productImages[0] };
        }
      }

      const discount = calculateDiscountPercent(originalMrp, sellingPrice);

      const updatedVariations = variationsList.map((v) => ({
        ...v,
        price: sellingPrice,
        mrp: originalMrp
      }));

      const isItemActive = editingProduct.active !== false;
      const isMarkedSold = Boolean(editingProduct.isSold);
      const effectiveStockQty = !isMarkedSold && stockQty <= 0 && existingCatalogRecord?.isSold ? 1 : stockQty;
      const resolvedSoldAt = isMarkedSold
        ? (typeof editingProduct.soldAt === 'string' && editingProduct.soldAt.trim()
            ? editingProduct.soldAt.trim()
            : typeof existingCatalogRecord?.soldAt === 'string' && existingCatalogRecord.soldAt.trim()
              ? existingCatalogRecord.soldAt.trim()
              : new Date().toISOString())
        : '';

      const hadRemovedAllImages =
        productImages.length === 0 && Boolean((editingProduct as any)._imagesCleared);
      const hadRemovedVideo =
        !normalizedVideoUrl && Boolean((editingProduct as any)._videoCleared);

      const updated: Product = {
        ...editingProduct,
        images: productImages,
        videoUrl: normalizedVideoUrl,
        showInShoppingVideos: hadRemovedVideo
          ? false
          : editingProduct.showInShoppingVideos,
        name: editingProduct.name.trim(),
        slug: (editingProduct.slug || editingProduct.name)
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || `prod-${Date.now()}`,
        discountPercent: discount,
        stock: effectiveStockQty,
        inStock: !isMarkedSold && effectiveStockQty > 0,
        isSold: isMarkedSold,
        soldAt: resolvedSoldAt,
        price: sellingPrice,
        mrp: originalMrp,
        variations: updatedVariations,
        active: isItemActive,
        status: isItemActive ? 'published' : 'draft',
        published: isItemActive,
        _strippedImg: undefined,
        _imagesCleared: hadRemovedAllImages ? true : undefined,
        _videoCleared: hadRemovedVideo ? true : undefined,
        updatedAt: new Date().toISOString()
      };

      // Stage 5: Product Save to Hostinger Production
      updatePipelineStage('product_save', 'active', 'Saving product record to Hostinger Production...');
      updatePipelineStage('product_readback', 'idle');
      updatePipelineStage('homepage_verified', 'idle');

      const saved = await saveProduct(updated, {
        operationIntent,
        confirmFirstProductionCreate: operationIntent === 'create' ? confirmFirstProductionCreate : false
      });
      setLastSavedForVerification(saved);
      setIsCreatingNewProduct(false);
      setConfirmFirstProductionCreate(false);
      setEditingProduct(JSON.parse(JSON.stringify(saved)));

      setLocalProducts((prev) => {
        const idx = prev.findIndex((p) => p.id === saved.id);
        if (idx !== -1) {
          const clone = [...prev];
          clone[idx] = saved;
          return clone;
        }
        return [saved, ...prev];
      });

      updatePipelineStage(
        'product_save',
        'done',
        `Saved product ID "${saved.id}" on Hostinger Production.`
      );

      // Stages 6 & 7: Product Read-back + Homepage Publish Verification
      const expectedVideoUrlForVerify =
        (normalizedVideoUrl || '').trim() ||
        (operationIntent === 'update' ? existingCatalogVideoUrl : '') ||
        (saved.videoUrl || '').trim();
      const verified = await runLiveStorefrontVerification(saved, expectedVideoUrlForVerify);
      if (verified) {
        setSaveProductSuccess(
          saved.active !== false
            ? `✓ Product "${saved.name}" (ID: ${saved.id}) saved, read back, and verified live on Hostinger Production!`
            : `✓ Draft product "${saved.name}" (ID: ${saved.id}) saved and read-back verified on Hostinger Production.`
        );
        setAdminNotice({ type: 'success', text: `Product "${saved.name}" saved & verified on Hostinger Production.` });
      }

      await onRefreshData().catch((refreshErr) => {
        console.warn('[AdminView] Post-save catalog refresh notice:', refreshErr);
      });
    } catch (e: any) {
      console.error('Failed to save product in AdminView:', e);
      const errMsg = e?.message || 'Failed to save product to Hostinger Production.';
      updatePipelineStage('product_save', 'error', errMsg);
      reportSaveError(errMsg);
    } finally {
      setSavingProduct(false);
    }
  };

  const runLiveStorefrontVerification = async (
    targetProduct: Product,
    expectedVideoUrlOverride?: string
  ): Promise<boolean> => {
    setRetryingVerification(true);
    updatePipelineStage(
      'product_readback',
      'active',
      'Reading back saved product record from Hostinger Production...'
    );
    updatePipelineStage('homepage_verified', 'idle');
    try {
      // Stage 6: Product Read-back
      const readBack = await readBackProductionProduct(targetProduct.id);
      if (!readBack.ok || !readBack.product) {
        const errMsg =
          readBack.error || 'Product read-back could not locate the saved record on Hostinger.';
        updatePipelineStage('product_readback', 'error', errMsg);
        reportSaveError(`Product saved, but Hostinger read-back failed: ${errMsg}`);
        return false;
      }

      if (readBack.product.id !== targetProduct.id) {
        const errMsg = `Persisted product ID mismatch on Hostinger (expected "${targetProduct.id}", read back "${readBack.product.id}").`;
        updatePipelineStage('product_readback', 'error', errMsg);
        reportSaveError(errMsg);
        return false;
      }

      const expectedVideoUrl = String(
        expectedVideoUrlOverride !== undefined ? expectedVideoUrlOverride : (targetProduct.videoUrl || '')
      ).trim();
      const persistedVideoUrl = String(readBack.product.videoUrl || '').trim();
      if (expectedVideoUrl && persistedVideoUrl !== expectedVideoUrl) {
        const errMsg = `Persisted product videoUrl mismatch on Hostinger (expected "${expectedVideoUrl}", read back "${persistedVideoUrl || '(empty)'}").`;
        updatePipelineStage('product_readback', 'error', errMsg);
        reportSaveError(errMsg);
        return false;
      }

      updatePipelineStage(
        'product_readback',
        'done',
        expectedVideoUrl
          ? `Read back ID "${readBack.product.id}" with matching videoUrl.`
          : `Read back ID "${readBack.product.id}" from Hostinger catalog.`
      );

      // Stage 7: Homepage Publish Verification
      updatePipelineStage(
        'homepage_verified',
        'active',
        'Verifying live Hostinger media URLs & Homepage Shopping Videos publish status...'
      );

      const canonicalImages = (readBack.product.images || []).filter((u: string) =>
        isCanonicalProductionMediaUrl(u)
      );
      for (const imgUrl of canonicalImages.slice(0, 4)) {
        const imgCheck = await verifyProductionMediaLive(imgUrl, 'image');
        if (!imgCheck.ok) {
          const errMsg = imgCheck.error || `Live image URL check failed for ${imgUrl}`;
          updatePipelineStage('homepage_verified', 'error', errMsg);
          setSaveProductError(`Live image verification failed: ${errMsg}`);
          return false;
        }
      }

      let videoRangeVerified = false;
      if (persistedVideoUrl && isCanonicalProductionMediaUrl(persistedVideoUrl)) {
        const vidCheck = await verifyProductionMediaLive(persistedVideoUrl, 'video');
        if (!vidCheck.ok) {
          const errMsg = vidCheck.error || `Live video stream check failed for ${persistedVideoUrl}`;
          updatePipelineStage('homepage_verified', 'error', errMsg);
          setSaveProductError(`Live video verification failed: ${errMsg}`);
          return false;
        }
        videoRangeVerified = Boolean(vidCheck.rangeSupported);
      }

      const isPublished = readBack.product.active !== false;
      const inShoppingVideos =
        isPublished && Boolean(persistedVideoUrl) && readBack.product.showInShoppingVideos !== false;

      if (!isPublished) {
        updatePipelineStage(
          'homepage_verified',
          'done',
          'Saved as Draft (hidden from public storefront & Homepage Shopping Videos).'
        );
      } else if (inShoppingVideos) {
        updatePipelineStage(
          'homepage_verified',
          'done',
          videoRangeVerified
            ? 'Published to Homepage Shopping Videos (HTTP 206 Range verified on vidhyaajewellerystudio.com).'
            : 'Published & verified for Homepage Shopping Videos on vidhyaajewellerystudio.com.'
        );
      } else {
        updatePipelineStage(
          'homepage_verified',
          'done',
          persistedVideoUrl
            ? 'Published on live catalog (unchecked for Homepage Shopping Videos).'
            : 'Published & verified live on https://vidhyaajewellerystudio.com.'
        );
      }

      setSaveProductError(null);
      return true;
    } catch (err: any) {
      const errMsg = err?.message || 'Live storefront verification error.';
      updatePipelineStage('homepage_verified', 'error', errMsg);
      setSaveProductError(`Live storefront verification error: ${errMsg}`);
      return false;
    } finally {
      setRetryingVerification(false);
    }
  };

  const handleVideoPipelineEvent = (ev: VideoPipelineEvent) => {
    if (ev.stage === 'validating') {
      updatePipelineStage('video_validation', 'active', ev.detail);
      updatePipelineStage('chunk_upload', 'idle');
      updatePipelineStage('file_verified', 'idle');
    } else if (ev.stage === 'validated') {
      updatePipelineStage('video_validation', 'done', ev.detail);
    } else if (ev.stage === 'chunk_uploading') {
      updatePipelineStage('video_validation', 'done');
      updatePipelineStage('chunk_upload', 'active', ev.detail);
    } else if (ev.stage === 'verifying') {
      updatePipelineStage('chunk_upload', 'done', 'All video chunks uploaded to Hostinger Production.');
      updatePipelineStage('file_verified', 'active', ev.detail || 'Verifying live HTTP 200/206 playback...');
    } else if (ev.stage === 'file_verified') {
      updatePipelineStage('video_validation', 'done');
      updatePipelineStage('chunk_upload', 'done', 'All chunks assembled on Hostinger /videos/uploads/.');
      updatePipelineStage('file_verified', 'done', ev.detail);
      if (ev.url) {
        setVerifiedProductionUrls((prev) => Array.from(new Set([...prev, ev.url!])));
      }
    } else if (ev.stage === 'error') {
      updatePipelineStage(ev.errorStage || 'chunk_upload', 'error', ev.detail);
    }
  };

  const handleDuplicateProduct = async (prod: Product) => {
    try {
      const copy: Product = {
        ...prod,
        id: `prod_${Date.now()}`,
        name: `${prod.name} (Copy)`,
        slug: `${prod.slug}-copy-${Math.floor(Math.random() * 1000)}`,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };
      await saveProduct(copy, {
        operationIntent: 'create',
        confirmFirstProductionCreate: true
      });
      await onRefreshData();
      setAdminNotice({ type: 'success', text: `Duplicated "${prod.name}" into catalog.` });
    } catch (err: any) {
      console.error('Failed to duplicate product:', err);
      setAdminNotice({ type: 'error', text: err?.message || 'Failed to duplicate product.' });
    }
  };

  const handleRequestDeleteProduct = (prod: Product) => {
    setDeleteProductError(null);
    setProductToDelete(prod);
  };

  const handleConfirmDeleteProduct = async () => {
    if (!productToDelete) return;
    setIsDeletingProduct(true);
    setDeleteProductError(null);
    const targetId = productToDelete.id;
    const targetName = productToDelete.name;

    try {
      // 1. Immediately remove from local list for instant visual feedback
      setLocalProducts((prev) => prev.filter((p) => p.id !== targetId));

      // 2. Delete from database & persistent store
      await deleteProduct(targetId);

      // 3. Show clear success message
      setDeleteProductSuccess(`"${targetName}" was successfully removed from the store catalog.`);
      setTimeout(() => setDeleteProductSuccess(null), 4000);

      // 4. Close confirmation dialog
      setProductToDelete(null);

      // 5. Sync parent catalog
      await onRefreshData();
    } catch (err: any) {
      console.error('Error deleting product:', err);
      setDeleteProductError(err?.message || 'Failed to delete product. Please try again.');
      setLocalProducts(products); // Rollback if error
    } finally {
      setIsDeletingProduct(false);
    }
  };

  // Quick inline stock adjustment (+ / -)
  const handleAdjustStock = async (prod: Product, delta: number) => {
    try {
      const newStock = Math.max(0, prod.stock + delta);
      const restoringFromSold = newStock > 0 && prod.isSold === true;
      const nextIsSold = restoringFromSold ? false : Boolean(prod.isSold);
      const updated: Product = {
        ...prod,
        stock: newStock,
        inStock: !nextIsSold && newStock > 0,
        isSold: nextIsSold,
        soldAt: nextIsSold ? (prod.soldAt || new Date().toISOString()) : '',
        updatedAt: new Date().toISOString()
      };
      const saved = await saveProduct(updated, { operationIntent: 'update' });
      setLocalProducts((prev) => prev.map((item) => (item.id === saved.id ? saved : item)));
      await onRefreshData();
    } catch (err: any) {
      console.error('Failed to adjust stock:', err);
      setAdminNotice({ type: 'error', text: err?.message || 'Failed to update product stock.' });
    }
  };

  // One-click Mark as Sold / Set Available toggle synced with Hostinger + Firestore + Live Website
  const handleToggleProductSold = async (prod: Product) => {
    if (togglingSoldId) return;
    setTogglingSoldId(prod.id);
    setAdminNotice(null);
    try {
      const currentlySold = isProductSold(prod);
      const nextIsSold = !currentlySold;
      const restoredStock = prod.stock > 0 ? prod.stock : 1;

      const updatedVariations = Array.isArray(prod.variations)
        ? prod.variations.map((v) => {
            if (!nextIsSold && (typeof v.stock !== 'number' || v.stock <= 0)) {
              return { ...v, stock: 1 };
            }
            return v;
          })
        : prod.variations;

      const updated: Product = {
        ...prod,
        isSold: nextIsSold,
        soldAt: nextIsSold ? new Date().toISOString() : '',
        stock: nextIsSold ? prod.stock : restoredStock,
        inStock: !nextIsSold,
        variations: updatedVariations,
        updatedAt: new Date().toISOString()
      };

      const saved = await saveProduct(updated, { operationIntent: 'update' });
      setLocalProducts((prev) => prev.map((item) => (item.id === saved.id ? saved : item)));
      await onRefreshData();
      setAdminNotice({
        type: 'success',
        text: nextIsSold
          ? `"${saved.name}" marked as SOLD OUT and added to the Recently Sold collection.`
          : `"${saved.name}" restored to AVAILABLE for purchase on the live storefront.`
      });
    } catch (err: any) {
      console.error('Failed to toggle product sold status:', err);
      setAdminNotice({
        type: 'error',
        text: err?.message || 'Failed to update product Sold Out status.'
      });
    } finally {
      setTogglingSoldId(null);
    }
  };

  const handleToggleProductActive = async (prod: Product) => {
    try {
      const updated: Product = {
        ...prod,
        active: !prod.active,
        updatedAt: new Date().toISOString()
      };
      await saveProduct(updated, { operationIntent: 'update' });
      await onRefreshData();
      setAdminNotice({
        type: 'success',
        text: `"${prod.name}" is now ${updated.active ? 'visible in storefront' : 'hidden (draft)'}.`
      });
    } catch (err: any) {
      console.error('Failed to toggle product visibility:', err);
      setAdminNotice({ type: 'error', text: err?.message || 'Failed to update product visibility.' });
    }
  };

  // Variation helper within edit product
  const handleAddVariation = () => {
    if (!editingProduct) return;
    const newVar: ProductVariation = {
      id: `var_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
      name: 'New Color Finish',
      colorFinish: 'Rose Gold',
      hexCode: '#E0A996',
      sku: `VDH-VAR-${Math.floor(100 + Math.random() * 900)}`,
      price: editingProduct.price,
      mrp: editingProduct.mrp,
      stock: 5,
      image: editingProduct.images[0] || '',
      active: true
    };
    setEditingProduct({
      ...editingProduct,
      variations: [...editingProduct.variations, newVar]
    });
  };

  const handleUpdateVariation = (index: number, field: keyof ProductVariation, value: any) => {
    if (!editingProduct) return;
    const vars = [...editingProduct.variations];
    vars[index] = { ...vars[index], [field]: value };
    setEditingProduct({ ...editingProduct, variations: vars });
  };

  const handleRemoveVariation = (index: number) => {
    if (!editingProduct) return;
    const vars = editingProduct.variations.filter((_, i) => i !== index);
    setEditingProduct({ ...editingProduct, variations: vars });
  };

  // -------------------------------------------------------------
  // Dedicated Product Image Handlers (Multi-image & Variation Upload)
  // -------------------------------------------------------------
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    setImageUploadStatus(null);

    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const validExts = ['jpg', 'jpeg', 'png', 'webp'];
    const accepted: Array<{ file: File; previewUrl: string; name: string; size: number }> = [];
    const errors: string[] = [];

    for (const file of files) {
      const ext = file.name.split('.').pop()?.toLowerCase() || '';
      if (!validTypes.includes(file.type) && !validExts.includes(ext)) {
        errors.push(`"${file.name}" has an unsupported format (only JPG, JPEG, PNG, or WebP are allowed).`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        errors.push(`"${file.name}" exceeds the 10 MB per-image limit.`);
        continue;
      }
      accepted.push({
        file,
        previewUrl: URL.createObjectURL(file),
        name: file.name,
        size: file.size
      });
    }

    if (fileInputRef.current) fileInputRef.current.value = '';

    if (accepted.length === 0) {
      updatePipelineStage('video_validation', 'error', errors[0] || 'Invalid image format.');
      setImageUploadStatus({
        type: 'error',
        message: errors[0] || 'Please select valid JPG, JPEG, PNG, or WebP images (max 10 MB each).'
      });
      return;
    }

    setSelectedFilesForUpload((prev) => [...prev, ...accepted]);
    updatePipelineStage(
      'video_validation',
      'done',
      `${accepted.length} image(s) validated (${accepted.map((a) => a.name).join(', ')}).`
    );
    setImageUploadStatus({
      type: errors.length > 0 ? 'error' : 'success',
      message:
        errors.length > 0
          ? `${accepted.length} image(s) queued; skipped invalid file: ${errors[0]}`
          : `${accepted.length} ${accepted.length === 1 ? 'photo' : 'photos'} selected. Click "Add Image" below to upload directly to Hostinger Production.`
    });
  };

  const handleRemoveQueuedFile = (index: number) => {
    setSelectedFilesForUpload((prev) => {
      const target = prev[index];
      if (target?.previewUrl) {
        try { URL.revokeObjectURL(target.previewUrl); } catch {}
      }
      const next = prev.filter((_, i) => i !== index);
      if (next.length === 0) setImageUploadStatus(null);
      return next;
    });
  };

  const handleClearSelectedFiles = () => {
    selectedFilesForUpload.forEach((item) => {
      try { URL.revokeObjectURL(item.previewUrl); } catch {}
    });
    setSelectedFilesForUpload([]);
    setImageUploadStatus(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleAddImageToProduct = async () => {
    if (!editingProduct) return;

    if (selectedFilesForUpload.length === 0) {
      setImageUploadStatus({
        type: 'error',
        message: 'Please click "Upload Image" first to select one or more photos from your device.'
      });
      return;
    }

    setUploadingImage(true);
    setImageUploadProgress(5);
    setImageUploadStatus(null);
    updatePipelineStage('video_validation', 'done', `${selectedFilesForUpload.length} image(s) validated.`);
    updatePipelineStage('chunk_upload', 'active', 'Uploading to Hostinger Production...');
    updatePipelineStage('file_verified', 'idle');

    try {
      const uploadedUrls = await uploadMultipleProductImages(
        selectedFilesForUpload.map((item) => item.file),
        editingProduct.name,
        {
          onFileProgress: (fileIdx, totalFiles, overallPct) => {
            setImageUploadProgress(overallPct);
            updatePipelineStage(
              'chunk_upload',
              'active',
              `Uploading image ${fileIdx + 1}/${totalFiles} to Hostinger Production (${overallPct}%)`
            );
          },
          onStage: (stage) => {
            if (stage === 'verifying') {
              updatePipelineStage('chunk_upload', 'done', 'Upload transfer complete.');
              updatePipelineStage('file_verified', 'active', 'Verifying live Hostinger HTTPS URL...');
            }
          }
        }
      );

      const updatedImages = [...(editingProduct.images || [])];
      uploadedUrls.forEach((url) => {
        if (url && !updatedImages.includes(url)) {
          updatedImages.push(url);
        }
      });

      const primaryUploadedUrl = uploadedUrls[0] || updatedImages[0] || '';
      const updatedVariations = (editingProduct.variations || []).map((v, idx) => {
        if (idx === 0 && (!v.image || v.image.trim() === '') && primaryUploadedUrl) {
          return { ...v, image: primaryUploadedUrl };
        }
        return v;
      });

      setEditingProduct({
        ...editingProduct,
        images: updatedImages,
        _strippedImg: undefined,
        _imagesCleared: undefined,
        variations: updatedVariations.length > 0 ? updatedVariations : [
          {
            id: `var_${Date.now()}`,
            name: 'Standard',
            colorFinish: 'Yellow Gold',
            hexCode: '#D4AF37',
            sku: `VDH-${Date.now()}`,
            stock: editingProduct.stock || 5,
            image: primaryUploadedUrl,
            active: true
          }
        ]
      });

      setVerifiedProductionUrls((prev) => Array.from(new Set([...prev, ...uploadedUrls])));
      updatePipelineStage('chunk_upload', 'done', `${uploadedUrls.length} image(s) transferred (100%).`);
      updatePipelineStage('file_verified', 'done', `Verified live URL: ${uploadedUrls[uploadedUrls.length - 1]}`);
      setImageUploadProgress(100);

      const uploadedCount = uploadedUrls.length;
      selectedFilesForUpload.forEach((item) => {
        try { URL.revokeObjectURL(item.previewUrl); } catch {}
      });
      setSelectedFilesForUpload([]);
      if (fileInputRef.current) fileInputRef.current.value = '';

      setImageUploadStatus({
        type: 'success',
        message: `✓ ${uploadedCount} ${uploadedCount === 1 ? 'image' : 'images'} uploaded and verified on Hostinger Production! Click "${isCreatingNewProduct ? 'Save New Product' : 'Save Changes'}" to save & verify live.`
      });
    } catch (err: any) {
      console.error('Image attachment failed:', err);
      const errMsg = err?.message || 'Could not upload image(s) to Hostinger Production.';
      updatePipelineStage('chunk_upload', 'error', errMsg);
      setImageUploadStatus({
        type: 'error',
        message: `Hostinger Upload Failed: ${errMsg}`
      });
    } finally {
      setUploadingImage(false);
    }
  };

  const handleUploadVariationImage = async (variationIndex: number, file?: File) => {
    if (!editingProduct || !file) return;
    setUploadingVariationIdx(variationIndex);
    setSaveProductError(null);
    setImageUploadStatus(null);
    updatePipelineStage('video_validation', 'done', `Variation image validated: ${file.name}`);
    updatePipelineStage('chunk_upload', 'active', 'Uploading variation image to Hostinger Production...');
    try {
      const uploadedUrl = await uploadProductImageToStorage(
        file,
        `${editingProduct.name} - ${editingProduct.variations[variationIndex]?.name || 'Variation'}`,
        {
          onProgress: (pct) => {
            setImageUploadProgress(pct);
            updatePipelineStage('chunk_upload', 'active', `Uploading variation photo (${pct}%)`);
          },
          onStage: (stage) => {
            if (stage === 'verifying') {
              updatePipelineStage('chunk_upload', 'done', 'Variation photo transferred.');
              updatePipelineStage('file_verified', 'active', 'Verifying live Hostinger URL...');
            }
          }
        }
      );
      const nextImages = [...(editingProduct.images || [])];
      if (!nextImages.includes(uploadedUrl)) {
        nextImages.push(uploadedUrl);
      }
      const nextVars = editingProduct.variations.map((v, i) =>
        i === variationIndex ? { ...v, image: uploadedUrl } : v
      );
      setEditingProduct({
        ...editingProduct,
        images: nextImages,
        _strippedImg: undefined,
        _imagesCleared: undefined,
        variations: nextVars
      });
      setVerifiedProductionUrls((prev) => Array.from(new Set([...prev, uploadedUrl])));
      updatePipelineStage('chunk_upload', 'done', 'Variation photo uploaded.');
      updatePipelineStage('file_verified', 'done', `Verified live URL: ${uploadedUrl}`);
      setImageUploadStatus({
        type: 'success',
        message: `✓ Uploaded & verified variation photo on Hostinger Production (${uploadedUrl}).`
      });
    } catch (err: any) {
      const errMsg = err?.message || 'Unable to upload variation image to Hostinger Production.';
      updatePipelineStage('chunk_upload', 'error', errMsg);
      setImageUploadStatus({
        type: 'error',
        message: `Variation image upload failed: ${errMsg}`
      });
    } finally {
      setUploadingVariationIdx(null);
    }
  };

  const handleRemoveImageFromProduct = (index: number) => {
    if (!editingProduct) return;
    const removedUrl = editingProduct.images[index] || '';
    const imgs = editingProduct.images.filter((_, i) => i !== index);
    const newPrimary = imgs[0] || '';
    const updatedVariations = (editingProduct.variations || []).map((v, i) => {
      if (v.image === removedUrl || (i === 0 && !v.image)) {
        return { ...v, image: newPrimary };
      }
      return v;
    });
    setEditingProduct({
      ...editingProduct,
      images: imgs,
      variations: updatedVariations,
      _strippedImg: undefined,
      _imagesCleared: imgs.length === 0 ? true : undefined
    });
  };

  const handleSetPrimaryImage = (index: number) => {
    if (!editingProduct || index === 0) return;
    const imgs = [...editingProduct.images];
    const [selected] = imgs.splice(index, 1);
    imgs.unshift(selected);
    const updatedVariations = (editingProduct.variations || []).map((v, i) => {
      if (i === 0) {
        return { ...v, image: selected };
      }
      return v;
    });
    setEditingProduct({ ...editingProduct, images: imgs, variations: updatedVariations });
  };

  // -------------------------------------------------------------
  // Order Operations
  // -------------------------------------------------------------
  const handleUpdateOrderStatus = async (
    orderId: string,
    status: OrderStatus,
    trackingNumber?: string,
    courierName?: string
  ) => {
    try {
      await updateOrderStatus(orderId, status, trackingNumber, courierName);
      await loadOrders();
      if (selectedOrderDetails && (selectedOrderDetails.id === orderId || selectedOrderDetails.orderNumber === orderId)) {
        setSelectedOrderDetails({
          ...selectedOrderDetails,
          orderStatus: status,
          trackingNumber: trackingNumber ?? selectedOrderDetails.trackingNumber,
          courierName: courierName ?? selectedOrderDetails.courierName
        });
      }
    } catch (e) {
      setFulfillmentSavedMsg('Failed to update order status: ' + String(e));
    }
  };

  const handleSaveFulfillment = async () => {
    if (!selectedOrderDetails) return;
    setUpdatingFulfillment(true);
    setFulfillmentSavedMsg(null);
    try {
      await handleUpdateOrderStatus(
        selectedOrderDetails.id || selectedOrderDetails.orderNumber,
        orderStatusInput,
        trackingNumberInput.trim() || selectedOrderDetails.trackingNumber,
        courierInput.trim() || selectedOrderDetails.courierName
      );
      setFulfillmentSavedMsg('Order status and tracking details updated successfully.');
    } finally {
      setUpdatingFulfillment(false);
    }
  };

  const handleConfirmPaymentAdminAction = async (order: Order) => {
    const id = order.id || order.orderNumber;
    setConfirmingPaymentId(id);
    setFulfillmentSavedMsg(null);
    try {
      const updated = await confirmOrderPaymentAdmin(id);
      await loadOrders();
      if (updated) {
        setSelectedOrderDetails(updated);
        setOrderStatusInput(updated.orderStatus || 'Confirmed');
        setFulfillmentSavedMsg('Payment marked verified and order confirmed.');
      }
    } finally {
      setConfirmingPaymentId(null);
    }
  };

  // -------------------------------------------------------------
  // Category Operations
  // -------------------------------------------------------------
  const handleOpenNewCategory = () => {
    setEditingCategory({
      id: `cat_${Date.now()}`,
      name: '',
      slug: '',
      description: '',
      image: '',
      subcategories: ['Necklaces', 'Earrings', 'Sets'],
      active: true,
      order: categories.length + 1
    });
    setIsCreatingNewCategory(true);
    setSubcatInput('');
  };

  const handleEditCategory = (cat: Category) => {
    setEditingCategory({ ...cat });
    setIsCreatingNewCategory(false);
    setSubcatInput('');
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    setAdminNotice(null);
    try {
      const slug = editingCategory.slug || editingCategory.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const finalCat: Category = {
        ...editingCategory,
        slug,
        id: editingCategory.id || slug
      };
      await saveCategory(finalCat);
      await onRefreshData();
      setEditingCategory(null);
      setIsCreatingNewCategory(false);
      setAdminNotice({ type: 'success', text: `Category "${finalCat.name}" saved successfully.` });
    } catch (e) {
      setAdminNotice({ type: 'error', text: 'Failed to save category: ' + String(e) });
    }
  };

  const handleDeleteCategory = (catId: string) => {
    setSensitiveModal({
      isOpen: true,
      title: 'Delete Jewellery Category',
      description: 'Delete this category? Products assigned to this category will remain preserved.',
      actionLabel: 'Delete Category',
      isDestructive: true,
      onConfirm: async () => {
        setAdminNotice(null);
        try {
          await deleteCategory(catId);
          await onRefreshData();
          setAdminNotice({ type: 'success', text: 'Category deleted successfully.' });
        } catch (e) {
          setAdminNotice({ type: 'error', text: 'Failed to delete category: ' + String(e) });
        } finally {
          setSensitiveModal((prev) => ({ ...prev, isOpen: false }));
        }
      }
    });
  };

  const handleAddSubcatToCategory = () => {
    if (!editingCategory || !subcatInput.trim()) return;
    if (editingCategory.subcategories.includes(subcatInput.trim())) return;
    setEditingCategory({
      ...editingCategory,
      subcategories: [...editingCategory.subcategories, subcatInput.trim()]
    });
    setSubcatInput('');
  };

  const handleRemoveSubcat = (sc: string) => {
    if (!editingCategory) return;
    setEditingCategory({
      ...editingCategory,
      subcategories: editingCategory.subcategories.filter((s) => s !== sc)
    });
  };

  // -------------------------------------------------------------
  // Review Moderation
  // -------------------------------------------------------------
  const handleDeleteReview = (revId: string) => {
    setSensitiveModal({
      isOpen: true,
      title: 'Remove Customer Review',
      description: 'Permanently remove this customer review from product listings?',
      actionLabel: 'Remove Review',
      isDestructive: true,
      onConfirm: async () => {
        setAdminNotice(null);
        try {
          await deleteReview(revId);
          await loadReviews();
          setAdminNotice({ type: 'success', text: 'Customer review removed.' });
        } catch (e) {
          setAdminNotice({ type: 'error', text: 'Error deleting review: ' + String(e) });
        } finally {
          setSensitiveModal((prev) => ({ ...prev, isOpen: false }));
        }
      }
    });
  };

  // -------------------------------------------------------------
  // Settings Save
  // -------------------------------------------------------------
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminNotice(null);
    try {
      await updateStoreSettings(settingsForm);
      setSettingsSaved(true);
      await onRefreshData();
      setTimeout(() => setSettingsSaved(false), 2500);
    } catch (e) {
      setAdminNotice({ type: 'error', text: 'Error updating settings: ' + String(e) });
    }
  };

  // Filtered products
  const filteredProducts = localProducts.filter((p) => {
    if (productCategoryFilter !== 'all' && p.categoryId !== productCategoryFilter) return false;
    if (productStockFilter === 'in_stock' && (p.stock <= 0 || isProductSold(p))) return false;
    if (productStockFilter === 'low_stock' && (p.stock <= 0 || p.stock > 5 || isProductSold(p))) return false;
    if (productStockFilter === 'out_of_stock' && p.stock > 0) return false;
    if (productStockFilter === 'sold' && !isProductSold(p)) return false;
    if (!productSearch.trim()) return true;
    const q = productSearch.toLowerCase();
    return (
      p.name.toLowerCase().includes(q) ||
      p.material.toLowerCase().includes(q) ||
      p.categoryName.toLowerCase().includes(q) ||
      p.subcategory.toLowerCase().includes(q)
    );
  });

  // Filtered orders
  const filteredOrders = orders.filter((o) => {
    if (orderStatusFilter !== 'all' && o.orderStatus !== orderStatusFilter) return false;
    if (!orderSearchQuery.trim()) return true;
    const q = orderSearchQuery.toLowerCase();
    return (
      String(o.orderNumber || '').toLowerCase().includes(q) ||
      String(o.customerName || '').toLowerCase().includes(q) ||
      String(o.customerEmail || '').toLowerCase().includes(q) ||
      String(o.customerPhone || '').toLowerCase().includes(q) ||
      String(o.upiReference || '').toLowerCase().includes(q) ||
      String(o.paymentId || '').toLowerCase().includes(q) ||
      String(o.bankReference || '').toLowerCase().includes(q) ||
      String(o.cfOrderId || '').toLowerCase().includes(q)
    );
  });

  if (!adminAuthSession) {
    return (
      <AdminLoginView
        onSuccessLogin={() => setAdminAuthSession(true)}
        onNavigateHome={onExitAdmin}
      />
    );
  }

  return (
    <div className="bg-[#FAF7F2] min-h-screen pb-20">
      {/* Top Admin Header Bar */}
      <header className="bg-[#241C1A] text-white border-b border-[#3B1E22] px-4 sm:px-8 py-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="text-[#D4AF37] text-xl">✦</span>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-serif text-xl font-bold tracking-wider">
                  VIDHYAA Jewellery Studio
                </span>
                <span className="bg-[#802336] text-[10px] font-bold uppercase px-2 py-0.5 rounded text-white tracking-widest">
                  ADMIN PANEL
                </span>
              </div>
              <p className="text-[11px] text-gray-400">
                Atelier Operations, Inventory & Live Order Fulfillment • Roorkee, District Haridwar, Uttarakhand
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap justify-center">
            {/* Launch Go Live Stream Studio */}
            {onNavigateGoLive && (
              <button
                onClick={onNavigateGoLive}
                className="bg-red-600 hover:bg-red-700 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer shadow-md transition-colors"
                title="Launch Live Atelier Broadcast"
              >
                <Radio className="w-3.5 h-3.5 animate-pulse" />
                <span>Go Live Studio</span>
              </button>
            )}

            {/* Verified Admin Security Status Badge */}
            <div
              className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border bg-emerald-500/10 text-emerald-300 border-emerald-500/30"
              title="Verified Administrator Session"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>Admin: Verified</span>
            </div>

            {/* Reseed Button */}
            <button
              onClick={handleReseed}
              disabled={isSeeding}
              className="bg-[#3B1E22] hover:bg-[#802336] text-white border border-[#D4AF37]/40 px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Restore / seed initial catalog"
            >
              <RotateCcw className={`w-3.5 h-3.5 ${isSeeding ? 'animate-spin' : ''}`} />
              <span>{isSeeding ? 'Seeding...' : 'Reseed Catalog'}</span>
            </button>

            {/* Lock / Logout Portal */}
            <button
              onClick={() => handleAdminLogout('ADMIN_MANUAL_LOGOUT')}
              className="bg-red-950/70 hover:bg-red-900 border border-red-800 text-red-200 px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer shadow-sm"
              title="Lock admin session and log out"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Lock Portal</span>
            </button>

            {/* Exit to Storefront */}
            <button
              onClick={onExitAdmin}
              className="bg-white/10 hover:bg-white/20 text-white px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>View Storefront</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Tab Navigation */}
      <div className="bg-white border-b border-[#E8DCCF] sticky top-0 z-20 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 flex overflow-x-auto space-x-1 sm:space-x-3 text-xs font-bold uppercase tracking-wider py-2">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-3.5 py-2.5 rounded-xl flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap ${
              activeTab === 'overview'
                ? 'bg-[#3B1E22] text-[#FAF7F2] shadow-xs'
                : 'text-gray-600 hover:text-black hover:bg-gray-100'
            }`}
          >
            <BarChart3 className="w-4 h-4" />
            <span>Overview</span>
          </button>

          <button
            onClick={() => setActiveTab('products')}
            className={`px-3.5 py-2.5 rounded-xl flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap ${
              activeTab === 'products'
                ? 'bg-[#3B1E22] text-[#FAF7F2] shadow-xs'
                : 'text-gray-600 hover:text-black hover:bg-gray-100'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>Products ({localProducts.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('orders')}
            className={`px-3.5 py-2.5 rounded-xl flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap ${
              activeTab === 'orders'
                ? 'bg-[#3B1E22] text-[#FAF7F2] shadow-xs'
                : 'text-gray-600 hover:text-black hover:bg-gray-100'
            }`}
          >
            <Truck className="w-4 h-4" />
            <span>Orders ({orders.length})</span>
            {pendingOrdersCount > 0 && (
              <span className="bg-[#802336] text-white text-[10px] px-1.5 py-0.2 rounded-full">
                {pendingOrdersCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setActiveTab('categories')}
            className={`px-3.5 py-2.5 rounded-xl flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap ${
              activeTab === 'categories'
                ? 'bg-[#3B1E22] text-[#FAF7F2] shadow-xs'
                : 'text-gray-600 hover:text-black hover:bg-gray-100'
            }`}
          >
            <Layers className="w-4 h-4" />
            <span>Categories ({localCategories.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('jewellery')}
            className={`px-3.5 py-2.5 rounded-xl flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap ${
              activeTab === 'jewellery'
                ? 'bg-[#3B1E22] text-[#FAF7F2] shadow-xs'
                : 'text-gray-600 hover:text-black hover:bg-gray-100'
            }`}
          >
            <Gem className="w-4 h-4" />
            <span>Atelier & Crafts</span>
          </button>

          <button
            onClick={() => setActiveTab('marketing')}
            className={`px-3.5 py-2.5 rounded-xl flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap ${
              activeTab === 'marketing'
                ? 'bg-[#3B1E22] text-[#FAF7F2] shadow-xs'
                : 'text-gray-600 hover:text-black hover:bg-gray-100'
            }`}
          >
            <Tag className="w-4 h-4" />
            <span>Coupons & Marketing</span>
          </button>

          <button
            onClick={() => setActiveTab('admin_management')}
            className={`px-3.5 py-2.5 rounded-xl flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap ${
              activeTab === 'admin_management'
                ? 'bg-[#3B1E22] text-[#FAF7F2] shadow-xs'
                : 'text-gray-600 hover:text-black hover:bg-gray-100'
            }`}
          >
            <Users className="w-4 h-4" />
            <span>Team & RBAC</span>
          </button>

          <button
            onClick={() => setActiveTab('security')}
            className={`px-3.5 py-2.5 rounded-xl flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap ${
              activeTab === 'security'
                ? 'bg-[#3B1E22] text-[#FAF7F2] shadow-xs'
                : 'text-gray-600 hover:text-black hover:bg-gray-100'
            }`}
          >
            <ShieldCheck className="w-4 h-4 text-[#DFB982]" />
            <span>Security & Audit</span>
          </button>

          <button
            onClick={() => setActiveTab('reviews')}
            className={`px-3.5 py-2.5 rounded-xl flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap ${
              activeTab === 'reviews'
                ? 'bg-[#3B1E22] text-[#FAF7F2] shadow-xs'
                : 'text-gray-600 hover:text-black hover:bg-gray-100'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            <span>Reviews ({reviews.length})</span>
          </button>

          <button
            onClick={() => setActiveTab('settings')}
            className={`px-3.5 py-2.5 rounded-xl flex items-center gap-2 cursor-pointer transition-all whitespace-nowrap ${
              activeTab === 'settings'
                ? 'bg-[#3B1E22] text-[#FAF7F2] shadow-xs'
                : 'text-gray-600 hover:text-black hover:bg-gray-100'
            }`}
          >
            <Settings className="w-4 h-4" />
            <span>Store Settings</span>
          </button>
        </div>
      </div>

      <main className="max-w-7xl mx-auto px-4 sm:px-8 py-8">
        {adminNotice && (
          <div
            className={`mb-6 p-4 rounded-xl text-xs font-semibold flex items-center justify-between gap-2 animate-fadeIn ${
              adminNotice.type === 'error'
                ? 'bg-red-50 border border-red-200 text-red-800'
                : 'bg-emerald-50 border border-emerald-200 text-emerald-800'
            }`}
          >
            <span className="flex items-center gap-2">
              {adminNotice.type === 'error' ? (
                <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
              ) : (
                <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
              )}
              <span>{adminNotice.text}</span>
            </span>
            <button
              type="button"
              onClick={() => setAdminNotice(null)}
              className="text-gray-500 hover:text-black cursor-pointer"
              aria-label="Dismiss notice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {catalogError && (
          <div className="mb-6 p-4 bg-red-50 border border-red-300 rounded-xl text-red-900 text-xs font-semibold flex flex-wrap items-center justify-between gap-3 animate-fadeIn">
            <span className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0" />
              <span className="break-words">{catalogError}</span>
            </span>
            <button
              type="button"
              onClick={() => void handleManualRefreshCatalog()}
              disabled={isRefreshingCatalog}
              className="px-3 py-1.5 bg-red-700 hover:bg-red-800 disabled:bg-red-400 text-white rounded-lg text-[11px] font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshingCatalog ? 'animate-spin' : ''}`} />
              <span>Retry Production Sync</span>
            </button>
          </div>
        )}

        {seedSuccess && (
          <div className="mb-6 p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-semibold flex items-center gap-2 animate-fadeIn">
            <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
            <span>Luxury catalogue and store settings successfully reset and synchronized with Firestore!</span>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 1: OVERVIEW & ANALYTICS */}
        {/* ======================================================== */}
        {activeTab === 'overview' && (
          <div className="space-y-8 animate-fadeIn">
            {/* Metric KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              <div className="bg-white p-5 rounded-2xl border border-[#E8DCCF] shadow-xs space-y-2">
                <div className="flex items-center justify-between text-gray-500 text-xs font-semibold uppercase">
                  <span>Gross Revenue</span>
                  <div className="w-8 h-8 rounded-full bg-[#FAF7F2] flex items-center justify-center text-[#802336]">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-serif font-bold text-[#3B1E22]">
                  ₹{totalSales.toLocaleString('en-IN')}
                </div>
                <p className="text-[11px] text-emerald-700 font-medium">
                  {paidOrders.length} verified paid orders (Today: ₹{todaySales.toLocaleString('en-IN')})
                </p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-[#E8DCCF] shadow-xs space-y-2">
                <div className="flex items-center justify-between text-gray-500 text-xs font-semibold uppercase">
                  <span>Pending Fulfillment</span>
                  <div className="w-8 h-8 rounded-full bg-[#FAF7F2] flex items-center justify-center text-amber-700">
                    <Clock className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-serif font-bold text-amber-700">
                  {pendingOrdersCount}
                </div>
                <p className="text-[11px] text-gray-500">
                  Requires packaging & dispatch
                </p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-[#E8DCCF] shadow-xs space-y-2">
                <div className="flex items-center justify-between text-gray-500 text-xs font-semibold uppercase">
                  <span>In Transit / Dispatched</span>
                  <div className="w-8 h-8 rounded-full bg-[#FAF7F2] flex items-center justify-center text-[#802336]">
                    <Truck className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-serif font-bold text-[#802336]">
                  {processingCount}
                </div>
                <p className="text-[11px] text-gray-500">
                  {completedOrdersCount} total orders delivered
                </p>
              </div>

              <div className="bg-white p-5 rounded-2xl border border-[#E8DCCF] shadow-xs space-y-2">
                <div className="flex items-center justify-between text-gray-500 text-xs font-semibold uppercase">
                  <span>Low Stock Warnings</span>
                  <div className="w-8 h-8 rounded-full bg-[#FAF7F2] flex items-center justify-center text-red-600">
                    <AlertCircle className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-serif font-bold text-red-600">
                  {lowStockProducts.length}
                </div>
                <p className="text-[11px] text-gray-500">
                  Designs with 5 or fewer items
                </p>
              </div>
            </div>

            {/* Quick Actions Strip */}
            <div className="bg-white rounded-2xl border border-[#E8DCCF] p-6 shadow-xs">
              <h3 className="font-serif text-base font-bold text-[#3B1E22] mb-3">
                Quick Atelier Actions
              </h3>
              <div className="flex flex-wrap gap-3">
                {onNavigateGoLive && (
                  <button
                    onClick={onNavigateGoLive}
                    className="bg-red-600 hover:bg-red-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer transition-colors shadow-xs"
                  >
                    <Radio className="w-4 h-4 animate-pulse" />
                    <span>Host Live Stream Studio</span>
                  </button>
                )}

                <button
                  onClick={handleOpenNewProduct}
                  className="bg-[#3B1E22] hover:bg-[#802336] text-[#FAF7F2] px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer transition-colors shadow-xs"
                >
                  <Plus className="w-4 h-4 text-[#DFB982]" />
                  <span>Add New Jewellery Design</span>
                </button>

                <button
                  onClick={handleOpenNewCategory}
                  className="bg-white hover:bg-gray-50 text-[#3B1E22] border border-[#E8DCCF] px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Layers className="w-4 h-4 text-[#802336]" />
                  <span>Add Store Category</span>
                </button>

                <button
                  onClick={() => setActiveTab('orders')}
                  className="bg-white hover:bg-gray-50 text-[#3B1E22] border border-[#E8DCCF] px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Truck className="w-4 h-4 text-[#802336]" />
                  <span>Manage Live Orders ({orders.length})</span>
                </button>

                <button
                  onClick={() => setActiveTab('settings')}
                  className="bg-white hover:bg-gray-50 text-[#3B1E22] border border-[#E8DCCF] px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer transition-colors"
                >
                  <Settings className="w-4 h-4 text-gray-500" />
                  <span>Configure UPI & Free Delivery</span>
                </button>
              </div>
            </div>

            {/* Low Stock Alerts & Recent Orders Split Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
              {/* Low Stock Alert List */}
              <div className="bg-white rounded-2xl border border-[#E8DCCF] p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-base font-bold text-[#3B1E22] flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-red-600" />
                    <span>Low Stock Inventory Alerts</span>
                  </h3>
                  <span className="text-xs text-gray-500">{lowStockProducts.length} items</span>
                </div>

                {lowStockProducts.length === 0 ? (
                  <div className="py-8 text-center text-xs text-gray-500 bg-[#FAF7F2] rounded-xl border border-dashed border-[#E8DCCF]">
                    All jewellery items are healthy in stock!
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100 max-h-72 overflow-y-auto pr-1">
                    {lowStockProducts.map((prod) => (
                      <div key={prod.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          {hasRenderableProductImage(prod, mediaInventory) ? (
                            <img
                              src={getProductPrimaryImage(prod, mediaInventory)}
                              alt=""
                              className="w-10 h-10 object-contain bg-white p-0.5 rounded-lg border border-[#E8DCCF]"
                              onError={(e) => {
                                const imgEl = e.currentTarget;
                                if (imgEl.dataset.fallbackApplied === '1' || imgEl.src.startsWith('data:image/svg+xml')) return;
                                imgEl.dataset.fallbackApplied = '1';
                                imgEl.src = JEWELLERY_PLACEHOLDER_IMAGE;
                              }}
                            />
                          ) : (
                            <div className="w-10 h-10 rounded-lg bg-[#FAF7F2] border border-[#E8DCCF] flex items-center justify-center text-xs text-[#802336] font-bold">
                              VDH
                            </div>
                          )}
                          <div>
                            <h4 className="text-xs font-bold text-[#3B1E22] truncate max-w-[180px]">
                              {prod.name}
                            </h4>
                            <span className="text-[10px] text-gray-500 block">
                              {prod.categoryName} • ₹{prod.price.toLocaleString('en-IN')}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-xs font-bold text-red-600 bg-red-50 px-2 py-0.5 rounded border border-red-200">
                            {prod.stock} left
                          </span>
                          <button
                            onClick={() => handleAdjustStock(prod, 10)}
                            className="text-[10px] bg-[#FAF7F2] hover:bg-[#F4EBE1] text-[#802336] px-2 py-1 rounded font-bold border border-[#E8DCCF] cursor-pointer"
                            title="Quick replenish +10 items"
                          >
                            +10 Stock
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Orders Overview */}
              <div className="bg-white rounded-2xl border border-[#E8DCCF] p-6 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-serif text-base font-bold text-[#3B1E22] flex items-center gap-2">
                    <Truck className="w-4 h-4 text-[#802336]" />
                    <span>Recent Customer Orders</span>
                  </h3>
                  <button
                    onClick={() => setActiveTab('orders')}
                    className="text-xs font-bold text-[#802336] hover:underline cursor-pointer"
                  >
                    View All ({orders.length}) →
                  </button>
                </div>

                {orders.length === 0 ? (
                  <div className="py-8 text-center text-xs text-gray-500 bg-[#FAF7F2] rounded-xl border border-dashed border-[#E8DCCF]">
                    No orders placed yet.
                  </div>
                ) : (
                  <div className="divide-y divide-gray-100 max-h-72 overflow-y-auto pr-1">
                    {orders.slice(0, 5).map((ord) => {
                      const ordPaid = isOrderPaid(ord);
                      return (
                        <div key={ord.id} className="py-3 flex items-center justify-between gap-3 text-xs">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-bold text-[#3B1E22]">
                                {ord.orderNumber}
                              </span>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                                ord.orderStatus === 'Delivered' || ord.orderStatus === 'Confirmed'
                                  ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                  : ord.orderStatus === 'Shipped' || ord.orderStatus === 'Processing'
                                  ? 'bg-blue-100 text-blue-800'
                                  : ord.orderStatus === 'Cancelled'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-amber-100 text-amber-800'
                              }`}>
                                {ord.orderStatus}
                              </span>
                              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                                ordPaid
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : ord.paymentStatus === 'failed'
                                  ? 'bg-red-50 text-red-700 border border-red-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}>
                                {ordPaid ? 'PAID' : ord.paymentStatus === 'failed' ? 'FAILED' : 'PENDING PAY'}
                              </span>
                            </div>
                            <span className="text-gray-500 text-[11px] block mt-0.5">
                              {ord.customerName} • {(ord.items || []).length} item(s)
                            </span>
                          </div>

                          <div className="text-right">
                            <span className="font-bold text-[#802336] block">
                              ₹{Number(ord.totalAmount || 0).toLocaleString('en-IN')}
                            </span>
                            <button
                              onClick={() => {
                                setSelectedOrderDetails(ord);
                                setOrderStatusInput(ord.orderStatus || 'Pending');
                                setCourierInput(ord.courierName || 'BlueDart Express');
                                setTrackingNumberInput(ord.trackingNumber || '');
                                setFulfillmentSavedMsg(null);
                              }}
                              className="text-[10px] text-gray-500 underline hover:text-black cursor-pointer"
                            >
                              Details
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 2: PRODUCTS & INVENTORY MANAGEMENT */}
        {/* ======================================================== */}
        {activeTab === 'products' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <h2 className="font-serif text-2xl font-bold text-[#3B1E22]">
                  Jewellery Catalog & Inventory
                </h2>
                <p className="text-xs text-gray-500">
                  Manage designs, pricing, specifications, image galleries, and multi-color variations.
                </p>
              </div>

              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <button
                  onClick={handleManualRefreshCatalog}
                  disabled={isRefreshingCatalog}
                  className="bg-white hover:bg-gray-50 text-[#3B1E22] border border-[#E8DCCF] px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors shadow-xs"
                  title="Force re-fetch all products from database"
                >
                  <RefreshCw className={`w-3.5 h-3.5 text-[#802336] ${isRefreshingCatalog ? 'animate-spin' : ''}`} />
                  <span>{isRefreshingCatalog ? 'Syncing...' : 'Sync Database'}</span>
                </button>

                <button
                  onClick={handleOpenNewProduct}
                  className="bg-[#3B1E22] hover:bg-[#802336] text-[#FAF7F2] px-5 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer transition-colors shadow-md w-full sm:w-auto justify-center"
                >
                  <Plus className="w-4 h-4 text-[#DFB982]" />
                  <span>Add New Jewellery Design</span>
                </button>
              </div>
            </div>

            {/* Product Deletion Feedback */}
            {deleteProductSuccess && (
              <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl flex items-center gap-3 text-xs font-semibold animate-fadeIn shadow-xs">
                <CheckCircle className="w-5 h-5 text-emerald-600 flex-shrink-0" />
                <span>{deleteProductSuccess}</span>
              </div>
            )}

            {/* Product Search & Filter Bar */}
            <div className="bg-white p-4 rounded-2xl border border-[#E8DCCF] shadow-xs flex flex-col md:flex-row gap-3 items-center justify-between">
              <div className="relative w-full md:w-80">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search design, material, style..."
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-[#E8DCCF] rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-[#802336]"
                />
              </div>

              <div className="flex items-center gap-2 w-full md:w-auto flex-wrap">
                <select
                  value={productCategoryFilter}
                  onChange={(e) => setProductCategoryFilter(e.target.value)}
                  className="bg-[#FAF7F2] border border-[#E8DCCF] rounded-xl px-3 py-2 text-xs font-semibold text-gray-700 cursor-pointer focus:outline-none"
                >
                  <option value="all">All Categories ({localProducts.length})</option>
                  {localCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>

                <select
                  value={productStockFilter}
                  onChange={(e) => setProductStockFilter(e.target.value as any)}
                  className="bg-[#FAF7F2] border border-[#E8DCCF] rounded-xl px-3 py-2 text-xs font-semibold text-gray-700 cursor-pointer focus:outline-none"
                >
                  <option value="all">All Stock Statuses</option>
                  <option value="in_stock">In Stock (&gt;0)</option>
                  <option value="low_stock">Low Stock (≤5)</option>
                  <option value="out_of_stock">Out of Stock (0)</option>
                  <option value="sold">
                    Sold Out ({localProducts.filter((p) => isProductSold(p)).length})
                  </option>
                </select>
              </div>
            </div>

            {/* Products Table */}
            <div className="bg-white rounded-2xl border border-[#E8DCCF] shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-gray-700">
                  <thead className="bg-[#FAF7F2] text-[#3B1E22] font-serif border-b border-[#E8DCCF]">
                    <tr>
                      <th className="py-3.5 px-4 font-bold">Piece & Image</th>
                      <th className="py-3.5 px-4 font-bold">Category & Style</th>
                      <th className="py-3.5 px-4 font-bold">Variations</th>
                      <th className="py-3.5 px-4 font-bold">Price & MRP</th>
                      <th className="py-3.5 px-4 font-bold">Stock Inventory</th>
                      <th className="py-3.5 px-4 font-bold">Status</th>
                      <th className="py-3.5 px-4 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredProducts.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="text-center py-10 text-gray-500">
                          No jewellery products found matching your filters.
                        </td>
                      </tr>
                    ) : (
                      filteredProducts.map((prod) => (
                        <tr key={prod.id} className="hover:bg-[#FAF7F2]/50 transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-3">
                              <div className="relative flex-shrink-0">
                                {hasRenderableProductImage(prod, mediaInventory) ? (
                                  <img
                                    src={getProductPrimaryImage(prod, mediaInventory)}
                                    alt=""
                                    className="w-12 h-12 object-contain bg-white p-0.5 rounded-xl border border-[#E8DCCF]"
                                    onError={(e) => {
                                      const imgEl = e.currentTarget;
                                      if (imgEl.dataset.fallbackApplied === '1' || imgEl.src.startsWith('data:image/svg+xml')) return;
                                      imgEl.dataset.fallbackApplied = '1';
                                      imgEl.src = JEWELLERY_PLACEHOLDER_IMAGE;
                                    }}
                                  />
                                ) : (
                                  <div className="w-12 h-12 rounded-xl bg-[#FAF7F2] border border-[#E8DCCF] flex items-center justify-center text-xs text-[#802336] font-bold">
                                    VDH
                                  </div>
                                )}
                                {isProductSold(prod) && (
                                  <span className="absolute -top-1.5 -right-1.5 bg-[#6D1829] text-[#FCE28B] border border-[#E9C66B] text-[8px] font-extrabold uppercase tracking-wider px-1.5 py-0.5 rounded shadow-sm leading-none">
                                    SOLD
                                  </span>
                                )}
                              </div>
                              <div>
                                <h4 className="font-bold text-[#241C1A] text-xs max-w-xs truncate">
                                  {prod.name}
                                </h4>
                                <span className="text-[11px] text-gray-500 block truncate max-w-[200px]">
                                  {prod.material}
                                </span>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <span className="font-semibold text-gray-800 block">
                              {prod.categoryName}
                            </span>
                            <span className="text-[11px] text-gray-500">
                              {prod.subcategory}
                            </span>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-1.5 flex-wrap max-w-xs">
                              {prod.variations.map((v) => (
                                <span
                                  key={v.id}
                                  className="inline-flex items-center gap-1 text-[10px] bg-[#FAF7F2] border border-[#E8DCCF] px-1.5 py-0.5 rounded"
                                  title={`${v.name} (${v.colorFinish}) - SKU: ${v.sku}`}
                                >
                                  <span
                                    className="w-2.5 h-2.5 rounded-full border border-black/20"
                                    style={{ backgroundColor: v.hexCode }}
                                  />
                                  <span>{v.colorFinish}</span>
                                </span>
                              ))}
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <span className="font-bold text-[#802336] text-sm block">
                              {formatPrice(prod.price)}
                            </span>
                            {prod.mrp > prod.price ? (
                              <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                <span className="text-[11px] text-gray-400 line-through">
                                  {formatPrice(prod.mrp)}
                                </span>
                                <span className="text-[10px] bg-[#D4AF37] text-[#3B1E22] font-bold px-1.5 py-0.5 rounded leading-none">
                                  {calculateDiscountPercent(prod.mrp, prod.price)}% OFF
                                </span>
                              </div>
                            ) : (
                              <span className="text-[10px] text-gray-400">Regular Price</span>
                            )}
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleAdjustStock(prod, -1)}
                                className="w-6 h-6 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 flex items-center justify-center font-bold cursor-pointer"
                                title="Decrease stock"
                              >
                                -
                              </button>
                              <span
                                className={`font-bold px-2 py-0.5 rounded text-xs min-w-8 text-center ${
                                  prod.stock <= 0
                                    ? 'bg-red-100 text-red-800'
                                    : prod.stock <= 5
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-emerald-100 text-emerald-800'
                                }`}
                              >
                                {prod.stock}
                              </span>
                              <button
                                onClick={() => handleAdjustStock(prod, 1)}
                                className="w-6 h-6 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 flex items-center justify-center font-bold cursor-pointer"
                                title="Increase stock"
                              >
                                +
                              </button>
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex flex-col items-start gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleToggleProductActive(prod)}
                                className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition-colors ${
                                  prod.active
                                    ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                                    : 'bg-gray-200 text-gray-600 hover:bg-gray-300'
                                }`}
                              >
                                {prod.active ? 'ACTIVE' : 'INACTIVE'}
                              </button>

                              <button
                                type="button"
                                disabled={togglingSoldId === prod.id}
                                onClick={() => handleToggleProductSold(prod)}
                                className={`px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer disabled:opacity-60 disabled:cursor-wait ${
                                  isProductSold(prod)
                                    ? 'bg-[#6D1829] text-[#FCE28B] border border-[#E9C66B] hover:bg-[#54101E] shadow-xs'
                                    : 'bg-white text-[#722F37] border border-[#722F37]/40 hover:bg-[#722F37] hover:text-[#FCE28B]'
                                }`}
                                title={
                                  isProductSold(prod)
                                    ? 'Click to change status back to Available'
                                    : 'Click to mark this product as Sold Out'
                                }
                              >
                                {togglingSoldId === prod.id
                                  ? 'Syncing...'
                                  : isProductSold(prod)
                                  ? 'SOLD OUT • Set Available'
                                  : 'Mark as Sold'}
                              </button>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleEditProduct(prod)}
                                className="p-1.5 rounded-lg bg-[#FAF7F2] hover:bg-[#F4EBE1] text-[#3B1E22] transition-colors cursor-pointer"
                                title="Edit jewellery design"
                              >
                                <Edit className="w-4 h-4 text-[#802336]" />
                              </button>

                              <button
                                onClick={() => handleDuplicateProduct(prod)}
                                className="p-1.5 rounded-lg bg-[#FAF7F2] hover:bg-[#F4EBE1] text-gray-600 transition-colors cursor-pointer"
                                title="Duplicate product"
                              >
                                <Copy className="w-4 h-4" />
                              </button>

                              <button
                                onClick={() => handleRequestDeleteProduct(prod)}
                                className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 transition-colors cursor-pointer"
                                title="Delete product"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 3: LIVE ORDERS & FULFILLMENT */}
        {/* ======================================================== */}
        {activeTab === 'orders' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <h2 className="font-serif text-2xl font-bold text-[#3B1E22]">
                  Orders & Shipping Fulfillment
                </h2>
                <p className="text-xs text-gray-500">
                  Manage verified online & direct UPI orders, update fulfillment status, and assign tracking AWB numbers.
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={loadOrders}
                  className="bg-white border border-[#E8DCCF] text-gray-700 hover:text-black px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <RotateCcw className={`w-3.5 h-3.5 ${loadingOrders ? 'animate-spin' : ''}`} />
                  <span>Refresh Orders</span>
                </button>
              </div>
            </div>

            {/* Filter & Search Bar */}
            <div className="bg-white p-4 rounded-2xl border border-[#E8DCCF] shadow-xs flex flex-col md:flex-row gap-3 items-center justify-between">
              <div className="relative w-full md:w-96">
                <Search className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search order ID, name, phone, email, transaction ID..."
                  value={orderSearchQuery}
                  onChange={(e) => setOrderSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-[#E8DCCF] rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-[#802336]"
                />
              </div>

              {/* Status Filter Chips */}
              <div className="flex items-center gap-1.5 overflow-x-auto w-full md:w-auto">
                {['all', 'Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setOrderStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                      orderStatusFilter === st
                        ? 'bg-[#3B1E22] text-white shadow-xs'
                        : 'bg-[#FAF7F2] text-gray-700 hover:bg-gray-100'
                    }`}
                  >
                    {st === 'all' ? `All (${orders.length})` : st}
                  </button>
                ))}
              </div>
            </div>

            {/* Orders Table */}
            <div className="bg-white rounded-2xl border border-[#E8DCCF] shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-gray-700">
                  <thead className="bg-[#FAF7F2] text-[#3B1E22] font-serif border-b border-[#E8DCCF]">
                    <tr>
                      <th className="py-3.5 px-4 font-bold">Order #</th>
                      <th className="py-3.5 px-4 font-bold">Date & Time</th>
                      <th className="py-3.5 px-4 font-bold">Customer & Address</th>
                      <th className="py-3.5 px-4 font-bold">Items Ordered</th>
                      <th className="py-3.5 px-4 font-bold">Payment & Tx ID</th>
                      <th className="py-3.5 px-4 font-bold">Amount</th>
                      <th className="py-3.5 px-4 font-bold">Order Status</th>
                      <th className="py-3.5 px-4 font-bold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="text-center py-10 text-gray-500">
                          No customer orders match the current criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map((ord) => {
                        const ordPaid = isOrderPaid(ord);
                        const txRef =
                          ord.paymentId ||
                          ord.upiReference ||
                          (ord.cfOrderId ? String(ord.cfOrderId) : '') ||
                          'Pending';
                        return (
                          <tr key={ord.id} className="hover:bg-[#FAF7F2]/50 transition-colors">
                            <td className="py-3.5 px-4 font-mono font-bold text-[#3B1E22]">
                              {ord.orderNumber}
                            </td>

                            <td className="py-3.5 px-4 text-gray-500 text-[11px] whitespace-nowrap">
                              {new Date(ord.createdAt).toLocaleDateString('en-IN', {
                                timeZone: 'Asia/Kolkata',
                                day: 'numeric',
                                month: 'short',
                                year: 'numeric'
                              })}
                              <span className="block text-gray-400">
                                {new Date(ord.createdAt).toLocaleTimeString('en-IN', {
                                  timeZone: 'Asia/Kolkata',
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}
                              </span>
                            </td>

                            <td className="py-3.5 px-4">
                              <span className="font-bold text-[#241C1A] block">
                                {ord.customerName}
                              </span>
                              <span className="text-[11px] text-gray-500 block truncate max-w-[170px]">
                                {ord.customerEmail || 'No email'}
                              </span>
                              <span className="text-[11px] text-gray-700 font-mono block">
                                {formatIndianPhone(ord.customerPhone) || 'N/A'}
                              </span>
                              {(ord.shippingAddress?.city || ord.shippingAddress?.pincode) && (
                                <span className="text-[10px] text-gray-500 block truncate max-w-[180px]">
                                  {[ord.shippingAddress?.city, ord.shippingAddress?.state].filter(Boolean).join(', ')}
                                  {ord.shippingAddress?.pincode ? ` - ${ord.shippingAddress.pincode}` : ''}
                                </span>
                              )}
                            </td>

                            <td className="py-3.5 px-4">
                              <div className="space-y-1.5">
                                {(ord.items || []).map((it, idx) => (
                                  <div key={idx} className="flex items-center gap-2">
                                    {Boolean(it.image && isGenuineImageUrl(it.image)) && (
                                      <img
                                        src={resolveSafeProductImageUrl(it.image, mediaInventory)}
                                        alt=""
                                        className="w-7 h-7 rounded object-contain border border-[#E8DCCF] bg-white shrink-0"
                                        onError={(e) => {
                                          const imgEl = e.currentTarget;
                                          if (imgEl.dataset.fallbackApplied === '1') return;
                                          imgEl.dataset.fallbackApplied = '1';
                                          imgEl.src = JEWELLERY_PLACEHOLDER_IMAGE;
                                        }}
                                      />
                                    )}
                                    <span className="font-semibold text-gray-800 truncate max-w-[130px]">
                                      {it.productName}
                                    </span>
                                    {it.variationName && (
                                      <span className="text-[10px] bg-[#FAF7F2] px-1.5 py-0.2 rounded border border-[#E8DCCF] text-[#802336]">
                                        {it.variationName}
                                      </span>
                                    )}
                                    <span className="text-[10px] text-gray-500 font-semibold">×{it.quantity}</span>
                                  </div>
                                ))}
                              </div>
                            </td>

                            <td className="py-3.5 px-4 space-y-1">
                              <span className="block text-[11px] font-semibold text-gray-800 truncate max-w-[165px]">
                                {ord.paymentMethod || 'Online Payment'}
                              </span>
                              <span className="block font-mono text-[10px] text-gray-600 truncate max-w-[165px]" title={txRef}>
                                {txRef}
                              </span>
                              {ord.bankReference && ord.bankReference !== txRef && (
                                <span className="block font-mono text-[10px] text-gray-500 truncate max-w-[165px]">
                                  Ref: {ord.bankReference}
                                </span>
                              )}
                              <span
                                className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold border ${
                                  ordPaid
                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                    : ord.paymentStatus === 'failed'
                                    ? 'bg-red-50 text-red-700 border-red-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}
                              >
                                {ordPaid ? '✓ PAID' : ord.paymentStatus === 'failed' ? 'FAILED' : 'PENDING'}
                              </span>
                              {(ord.isTestOrder || ord.paymentEnv === 'SANDBOX') && (
                                <span className="inline-block ml-1 px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                                  SANDBOX TEST
                                </span>
                              )}
                            </td>

                            <td className="py-3.5 px-4 font-bold text-sm text-[#802336] whitespace-nowrap">
                              ₹{Number(ord.totalAmount || 0).toLocaleString('en-IN')}
                            </td>

                            <td className="py-3.5 px-4">
                              <span
                                className={`inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-bold border ${
                                  ord.orderStatus === 'Delivered' || ord.orderStatus === 'Confirmed'
                                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                    : ord.orderStatus === 'Processing' || ord.orderStatus === 'Shipped'
                                    ? 'bg-blue-50 border-blue-300 text-blue-800'
                                    : ord.orderStatus === 'Cancelled'
                                    ? 'bg-red-50 border-red-300 text-red-700'
                                    : 'bg-amber-50 border-amber-300 text-amber-800'
                                }`}
                              >
                                {ord.orderStatus || 'Pending'}
                              </span>
                            </td>

                            <td className="py-3.5 px-4 text-right">
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  onClick={() => {
                                    setSelectedOrderDetails(ord);
                                    setOrderStatusInput(ord.orderStatus || 'Pending');
                                    setCourierInput(ord.courierName || 'BlueDart Express');
                                    setTrackingNumberInput(ord.trackingNumber || '');
                                    setFulfillmentSavedMsg(null);
                                  }}
                                  className="px-3 py-1.5 rounded-lg bg-[#3B1E22] hover:bg-[#802336] text-white text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Details</span>
                                </button>

                                <button
                                  onClick={() => setPrintOrder(ord)}
                                  className="p-1.5 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 cursor-pointer"
                                  title="Print Packing Slip"
                                >
                                  <Printer className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 4: CATEGORIES MANAGEMENT CMS */}
        {/* ======================================================== */}
        {activeTab === 'categories' && (
          <CategoryCMSPanel
            categories={localCategories}
            products={localProducts}
            onCategoriesUpdated={async (updatedCats) => {
              if (updatedCats) {
                setLocalCategories(updatedCats);
              }
              await onRefreshData();
            }}
            onPreviewCategory={(cat) => {
              if (onNavigateCategory) {
                onNavigateCategory(cat.id);
              } else {
                onExitAdmin();
              }
            }}
          />
        )}

        {/* ======================================================== */}
        {/* TAB 5: REVIEWS MODERATION */}
        {/* ======================================================== */}
        {activeTab === 'reviews' && (
          <div className="space-y-6 animate-fadeIn">
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
              <div>
                <h2 className="font-serif text-2xl font-bold text-[#3B1E22]">
                  Customer Reviews & Testimonials
                </h2>
                <p className="text-xs text-gray-500">
                  Moderate customer feedback submitted across product detail pages.
                </p>
              </div>

              <button
                onClick={loadReviews}
                className="bg-white border border-[#E8DCCF] text-gray-700 hover:text-black px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
              >
                <RotateCcw className={`w-3.5 h-3.5 ${loadingReviews ? 'animate-spin' : ''}`} />
                <span>Refresh Reviews</span>
              </button>
            </div>

            <div className="bg-white rounded-2xl border border-[#E8DCCF] shadow-xs overflow-hidden">
              <div className="divide-y divide-gray-100">
                {reviews.length === 0 ? (
                  <div className="py-12 text-center text-xs text-gray-500">
                    No customer reviews found.
                  </div>
                ) : (
                  reviews.map((rev) => {
                    const prod = products.find((p) => p.id === rev.productId);
                    return (
                      <div key={rev.id} className="p-5 flex flex-col sm:flex-row items-start justify-between gap-4 hover:bg-[#FAF7F2]/40 transition-colors">
                        <div className="space-y-1.5 text-xs flex-1">
                          <div className="flex items-center gap-3">
                            <span className="font-bold text-[#3B1E22] text-sm">
                              {rev.userName}
                            </span>
                            <div className="flex text-[#D4AF37]">
                              {[...Array(5)].map((_, i) => (
                                <Star
                                  key={i}
                                  className={`w-3.5 h-3.5 ${
                                    i < rev.rating ? 'fill-[#D4AF37]' : 'text-gray-300'
                                  }`}
                                />
                              ))}
                            </div>
                            {rev.verifiedPurchase && (
                              <span className="bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold px-1.5 py-0.2 rounded">
                                Verified Purchase
                              </span>
                            )}
                          </div>

                          <p className="text-gray-700 italic">
                            "{rev.comment}"
                          </p>

                          <div className="text-[11px] text-gray-400 flex items-center gap-2">
                            <span>Product: <strong className="text-gray-600">{prod?.name || rev.productId}</strong></span>
                            <span>•</span>
                            <span>{new Date(rev.createdAt).toLocaleDateString('en-IN')}</span>
                          </div>
                        </div>

                        <button
                          onClick={() => handleDeleteReview(rev.id)}
                          className="p-2 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 transition-colors cursor-pointer text-xs font-semibold flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 6: GLOBAL STORE SETTINGS */}
        {/* ======================================================== */}
        {activeTab === 'settings' && (
          <div className="bg-white rounded-2xl border border-[#E8DCCF] p-8 shadow-xs max-w-3xl animate-fadeIn space-y-6">
            <div>
              <h2 className="font-serif text-2xl font-bold text-[#3B1E22]">
                Store Settings & Delivery Parameters
              </h2>
              <p className="text-xs text-gray-500">
                Configure UPI checkout receiver credentials, delivery fees, and headquarters contact details.
              </p>
            </div>

            {settingsSaved && (
              <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-800 font-semibold flex items-center gap-2">
                <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                <span>Store configuration saved successfully to Firestore!</span>
              </div>
            )}

            <form onSubmit={handleSaveSettings} className="space-y-5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Free Delivery Threshold (INR) *
                  </label>
                  <input
                    type="number"
                    required
                    value={settingsForm.freeDeliveryThreshold}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, freeDeliveryThreshold: Number(e.target.value) })
                    }
                    className="w-full px-3.5 py-2.5 border border-[#E8DCCF] rounded-xl font-bold text-sm focus:outline-none focus:ring-1 focus:ring-[#802336]"
                  />
                  <p className="text-[11px] text-gray-500 mt-1">
                    Cart subtotal above which shipping is automatically FREE across India.
                  </p>
                </div>

                <div>
                  <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Standard Delivery Fee (INR) *
                  </label>
                  <input
                    type="number"
                    required
                    value={settingsForm.deliveryCharge}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, deliveryCharge: Number(e.target.value) })
                    }
                    className="w-full px-3.5 py-2.5 border border-[#E8DCCF] rounded-xl font-bold text-sm focus:outline-none focus:ring-1 focus:ring-[#802336]"
                  />
                  <p className="text-[11px] text-gray-500 mt-1">
                    Applied only on orders below the threshold (e.g., ₹60).
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Merchant UPI VPA ID *
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsForm.upiVpa}
                    onChange={(e) => setSettingsForm({ ...settingsForm, upiVpa: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-[#E8DCCF] rounded-xl font-mono text-sm focus:outline-none focus:ring-1 focus:ring-[#802336]"
                  />
                  <p className="text-[11px] text-gray-500 mt-1">
                    The UPI VPA for Google Pay, PhonePe, Paytm, and BHIM QR code generation.
                  </p>
                </div>

                <div>
                  <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                    UPI Payee Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsForm.upiPayeeName}
                    onChange={(e) => setSettingsForm({ ...settingsForm, upiPayeeName: e.target.value })}
                    className="w-full px-3.5 py-2.5 border border-[#E8DCCF] rounded-xl text-sm focus:outline-none focus:ring-1 focus:ring-[#802336]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Top Announcement Bar Text *
                </label>
                <input
                  type="text"
                  required
                  value={settingsForm.announcementText}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, announcementText: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 border border-[#E8DCCF] rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-[#802336]"
                />
              </div>

              {/* House of Parati Style Scrolling Offer Bar & Gift Offer Config */}
              <div className="p-4 bg-[#FAF7F2] border border-[#DFB982]/60 rounded-2xl space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-[#174A3A]" />
                    <h4 className="font-serif text-sm font-bold text-[#174A3A] uppercase tracking-wider">
                      Teak-Green Scrolling Offer Bar & Gifts (House of Parati Style)
                    </h4>
                  </div>
                  <label className="flex items-center gap-2 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={settingsForm.scrollingOfferBarEnabled !== false}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, scrollingOfferBarEnabled: e.target.checked })
                      }
                      className="w-4 h-4 rounded text-[#174A3A] focus:ring-[#174A3A]"
                    />
                    <span className="text-xs font-semibold text-gray-700">Enable Offer Bar</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                      Tier 1 Gift Threshold (INR) *
                    </label>
                    <input
                      type="number"
                      value={settingsForm.offerTier1MinAmount ?? 1500}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, offerTier1MinAmount: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 border border-[#E8DCCF] rounded-xl font-bold bg-white"
                    />
                    <p className="text-[10px] text-gray-500 mt-0.5">e.g. ₹1,500</p>
                  </div>

                  <div>
                    <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                      Tier 1 Free Gift Name *
                    </label>
                    <input
                      type="text"
                      value={settingsForm.offerTier1GiftName || 'Gold Imitation Jhoomki'}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, offerTier1GiftName: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-[#E8DCCF] rounded-xl font-bold bg-white"
                    />
                    <p className="text-[10px] text-gray-500 mt-0.5">e.g. Gold Imitation Jhoomki</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                      Tier 2 Gift Threshold (INR) *
                    </label>
                    <input
                      type="number"
                      value={settingsForm.offerTier2MinAmount ?? 2000}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, offerTier2MinAmount: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 border border-[#E8DCCF] rounded-xl font-bold bg-white"
                    />
                    <p className="text-[10px] text-gray-500 mt-0.5">e.g. ₹2,000</p>
                  </div>

                  <div>
                    <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                      Tier 2 Free Gift Name *
                    </label>
                    <input
                      type="text"
                      value={settingsForm.offerTier2GiftName || 'Gold Imitation Bangles'}
                      onChange={(e) =>
                        setSettingsForm({ ...settingsForm, offerTier2GiftName: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-[#E8DCCF] rounded-xl font-bold bg-white"
                    />
                    <p className="text-[10px] text-gray-500 mt-0.5">e.g. Gold Imitation Bangles</p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Studio Contact Phone *
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsForm.contactPhone}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, contactPhone: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 border border-[#E8DCCF] rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-[#802336]"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Studio Customer Care Email *
                  </label>
                  <input
                    type="email"
                    required
                    value={settingsForm.contactEmail}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, contactEmail: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 border border-[#E8DCCF] rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-[#802336]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Business Owner *
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsForm.businessOwner || 'Neeraj Chauhan'}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, businessOwner: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 border border-[#E8DCCF] rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-[#802336]"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                    PIN Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsForm.pincode || '247667'}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, pincode: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 border border-[#E8DCCF] rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-[#802336]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Studio Headquarters Address *
                </label>
                <input
                  type="text"
                  required
                  value={settingsForm.contactAddress}
                  onChange={(e) =>
                    setSettingsForm({ ...settingsForm, contactAddress: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 border border-[#E8DCCF] rounded-xl text-xs focus:outline-none focus:ring-1 focus:ring-[#802336]"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  className="bg-[#3B1E22] hover:bg-[#802336] text-[#FAF7F2] px-8 py-3 rounded-xl font-bold uppercase tracking-wider cursor-pointer shadow-md transition-colors flex items-center gap-2"
                >
                  <Save className="w-4 h-4 text-[#DFB982]" />
                  <span>Save Store Configuration</span>
                </button>
              </div>
            </form>

            {/* Customer Authentication Policy Card */}
            <div className="bg-white rounded-3xl border border-[#E8DCCF] p-6 sm:p-8 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-[#E8DCCF]">
                <div>
                  <h3 className="font-serif text-lg font-bold text-[#3B1E22] flex items-center gap-2">
                    <Smartphone className="w-5 h-5 text-[#802336]" />
                    <span>Customer Authentication Policy</span>
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Active storefront patron sign-in methods managed by the studio backend.
                  </p>
                </div>
                <span className="inline-flex items-center px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold uppercase tracking-wider">
                  SMS OTP Disabled
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#E8DCCF] space-y-1">
                  <span className="font-bold text-[#3B1E22] block">+91 Mobile + Password</span>
                  <p className="text-gray-600 leading-relaxed">
                    Server-backed Indian 10-digit mobile registration and sign-in with scrypt / PHP password verification.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#E8DCCF] space-y-1">
                  <span className="font-bold text-[#3B1E22] block">Email & Password</span>
                  <p className="text-gray-600 leading-relaxed">
                    Firebase patron email account creation, password login, and reset support.
                  </p>
                </div>
                <div className="p-4 rounded-2xl bg-[#FAF7F2] border border-[#E8DCCF] space-y-1">
                  <span className="font-bold text-[#3B1E22] block">Google Sign-In</span>
                  <p className="text-gray-600 leading-relaxed">
                    Instant one-click Google OAuth checkout and patron session sync.
                  </p>
                </div>
              </div>
            </div>

            {/* Cashfree Payments Gateway (Credit / Debit Cards) Configuration */}
            <AdminCashfreeSettingsPanel />
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 7: FINE JEWELLERY ATELIER */}
        {/* ======================================================== */}
        {activeTab === 'jewellery' && (
          <div className="animate-fadeIn">
            <AdminJewelleryPanel
              products={products}
              onEditProduct={(p) => handleEditProduct(p)}
              onOpenNewProduct={handleOpenNewProduct}
            />
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 8: COUPONS & MARKETING */}
        {/* ======================================================== */}
        {activeTab === 'marketing' && (
          <div className="animate-fadeIn">
            <AdminMarketingPanel />
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 9: TEAM & RBAC MANAGEMENT */}
        {/* ======================================================== */}
        {activeTab === 'admin_management' && (
          <div className="animate-fadeIn">
            <AdminManagementPanel />
          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 10: SECURITY DASHBOARD & AUDIT LOGS */}
        {/* ======================================================== */}
        {activeTab === 'security' && (
          <div className="animate-fadeIn">
            <AdminSecurityDashboard />
          </div>
        )}
      </main>

      {/* ======================================================== */}
      {/* ORDER DETAILS & FULFILLMENT MODAL */}
      {/* ======================================================== */}
      {selectedOrderDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div
            className="bg-white w-full max-w-2xl rounded-2xl shadow-2xl border border-[#E8DCCF] max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-[#E8DCCF] flex items-center justify-between bg-[#FAF7F2]">
              <div>
                <h3 className="font-serif text-lg font-bold text-[#3B1E22]">
                  Order #{selectedOrderDetails.orderNumber}
                </h3>
                <span className="text-[11px] text-gray-500">
                  Placed on {new Date(selectedOrderDetails.createdAt).toLocaleString('en-IN')}
                </span>
              </div>
              <button
                onClick={() => setSelectedOrderDetails(null)}
                className="p-1 rounded-full text-gray-500 hover:text-black cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-6 text-xs flex-1">
              {/* Customer & Address Details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-[#FAF7F2] rounded-xl border border-[#E8DCCF]">
                <div className="space-y-0.5">
                  <h4 className="font-bold text-[#3B1E22] uppercase tracking-wider text-[11px] mb-1">
                    Patron Information
                  </h4>
                  <p className="font-semibold text-gray-800">{selectedOrderDetails.customerName}</p>
                  <p className="text-gray-600 break-all">{selectedOrderDetails.customerEmail || 'Not provided'}</p>
                  <p className="text-gray-700 font-mono">
                    {formatIndianPhone(selectedOrderDetails.customerPhone) || 'Not provided'}
                  </p>
                </div>

                <div className="space-y-0.5">
                  <h4 className="font-bold text-[#3B1E22] uppercase tracking-wider text-[11px] mb-1">
                    Complete Delivery Address
                  </h4>
                  <p className="text-gray-800 leading-relaxed">
                    {formatFullAddress(selectedOrderDetails.shippingAddress) || 'Address not provided'}
                  </p>
                </div>
              </div>

              {/* Items List */}
              <div>
                <h4 className="font-bold text-[#3B1E22] uppercase tracking-wider text-[11px] mb-2">
                  Items Ordered ({(selectedOrderDetails.items || []).reduce((a, b) => a + (b.quantity || 1), 0)})
                </h4>
                <div className="divide-y divide-gray-100 border border-[#E8DCCF] rounded-xl overflow-hidden">
                  {(selectedOrderDetails.items || []).map((item, idx) => (
                    <div key={idx} className="p-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {Boolean(item.image && isGenuineImageUrl(item.image)) ? (
                          <img
                            src={resolveSafeProductImageUrl(item.image, mediaInventory)}
                            alt=""
                            className="w-12 h-12 object-contain rounded-lg border border-[#E8DCCF] bg-white"
                            onError={(e) => {
                              const imgEl = e.currentTarget;
                              if (imgEl.dataset.fallbackApplied === '1') return;
                              imgEl.dataset.fallbackApplied = '1';
                              imgEl.src = JEWELLERY_PLACEHOLDER_IMAGE;
                            }}
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-lg border border-[#E8DCCF] bg-[#FAF7F2] flex items-center justify-center text-[#802336]">
                            <ShoppingBag className="w-5 h-5 opacity-70" />
                          </div>
                        )}
                        <div>
                          <h5 className="font-bold text-gray-900">{item.productName}</h5>
                          {item.variationName && (
                            <span className="text-[10px] text-[#802336] bg-[#FAF7F2] px-1.5 py-0.2 rounded border border-[#E8DCCF]">
                              {item.variationName}
                            </span>
                          )}
                          <span className="text-gray-400 block text-[11px] mt-0.5">
                            Qty: {item.quantity} × ₹{Number(item.price || 0).toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                      <span className="font-bold text-sm text-[#802336]">
                        ₹{(Number(item.price || 0) * Number(item.quantity || 1)).toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Payment & Totals Breakdown */}
              <div className={`p-4 border rounded-xl space-y-2 ${
                isOrderPaid(selectedOrderDetails)
                  ? 'bg-emerald-50 border-emerald-200'
                  : selectedOrderDetails.paymentStatus === 'failed'
                  ? 'bg-red-50 border-red-200'
                  : 'bg-amber-50 border-amber-200'
              }`}>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <span className={`text-[10px] font-bold uppercase block ${
                      isOrderPaid(selectedOrderDetails)
                        ? 'text-emerald-800'
                        : selectedOrderDetails.paymentStatus === 'failed'
                        ? 'text-red-700'
                        : 'text-amber-800'
                    }`}>
                      {selectedOrderDetails.paymentMethod || 'Online Payment'} •{' '}
                      {isOrderPaid(selectedOrderDetails)
                        ? 'PAYMENT VERIFIED (PAID)'
                        : selectedOrderDetails.paymentStatus === 'failed'
                        ? 'PAYMENT FAILED'
                        : 'PAYMENT PENDING VERIFICATION'}
                    </span>
                    <span className="font-mono text-xs text-gray-800 block">
                      Cashfree / Transaction ID:{' '}
                      <strong>
                        {selectedOrderDetails.paymentId ||
                          selectedOrderDetails.upiReference ||
                          (selectedOrderDetails.cfOrderId ? String(selectedOrderDetails.cfOrderId) : 'Pending')}
                      </strong>
                    </span>
                    {selectedOrderDetails.bankReference && (
                      <span className="font-mono text-[11px] text-gray-700 block">
                        Bank / UPI Reference: <strong>{selectedOrderDetails.bankReference}</strong>
                      </span>
                    )}
                    {(selectedOrderDetails.cardNetwork || selectedOrderDetails.cardType) && (
                      <span className="text-[11px] text-gray-700 block">
                        Card Details: <strong>{[selectedOrderDetails.cardType, selectedOrderDetails.cardNetwork].filter(Boolean).join(' • ')}</strong>
                      </span>
                    )}
                    {selectedOrderDetails.gatewayOrderId && (
                      <span className="font-mono text-[11px] text-gray-600 block">
                        Gateway Order ID: {selectedOrderDetails.gatewayOrderId}
                      </span>
                    )}
                    {(selectedOrderDetails.isTestOrder || selectedOrderDetails.paymentEnv === 'SANDBOX') && (
                      <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-200">
                        SANDBOX TEST ORDER (Excluded from Live Revenue)
                      </span>
                    )}
                    {selectedOrderDetails.verifiedVia && (
                      <span className="text-[11px] text-gray-600 block">
                        Verification Source: <strong>{selectedOrderDetails.verifiedVia}</strong>
                      </span>
                    )}
                    {selectedOrderDetails.failureReason && (
                      <span className="text-[11px] text-red-700 font-semibold block">
                        Reason: {selectedOrderDetails.failureReason}
                      </span>
                    )}
                  </div>

                  <div className="sm:text-right space-y-0.5">
                    <span className="text-[10px] text-gray-500 block">
                      Subtotal: ₹{Number(selectedOrderDetails.subtotal || selectedOrderDetails.totalAmount || 0).toLocaleString('en-IN')}
                      {Number(selectedOrderDetails.discount || 0) > 0
                        ? ` | Discount: -₹${Number(selectedOrderDetails.discount).toLocaleString('en-IN')}`
                        : ''}
                      {` | Shipping: ₹${Number(selectedOrderDetails.deliveryCharge || 0).toLocaleString('en-IN')}`}
                    </span>
                    <span className="font-serif font-bold text-lg text-[#802336] block">
                      Total: ₹{Number(selectedOrderDetails.totalAmount || 0).toLocaleString('en-IN')}
                    </span>
                    {selectedOrderDetails.verifiedAmount !== undefined && (
                      <span className="text-[11px] font-semibold text-emerald-700 block">
                        Verified Paid Amount: ₹{Number(selectedOrderDetails.verifiedAmount).toLocaleString('en-IN')}
                      </span>
                    )}
                  </div>
                </div>

                {!isOrderPaid(selectedOrderDetails) && (
                  <div className="pt-2 border-t border-amber-200/70 flex items-center justify-between gap-2">
                    <span className="text-[11px] text-amber-900">
                      For direct UPI transfers, verify receipt in your bank app before confirming:
                    </span>
                    <button
                      type="button"
                      disabled={confirmingPaymentId === (selectedOrderDetails.id || selectedOrderDetails.orderNumber)}
                      onClick={() => handleConfirmPaymentAdminAction(selectedOrderDetails)}
                      className="bg-emerald-700 hover:bg-emerald-800 text-white px-3 py-1.5 rounded-lg text-[11px] font-bold cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      {confirmingPaymentId === (selectedOrderDetails.id || selectedOrderDetails.orderNumber)
                        ? 'Confirming...'
                        : '✓ Mark Payment Verified'}
                    </button>
                  </div>
                )}
              </div>

              {/* Courier & Tracking Fulfillment Form */}
              <div className="p-4 border border-[#E8DCCF] rounded-xl bg-white space-y-3">
                <h4 className="font-bold text-[#3B1E22] uppercase tracking-wider text-[11px]">
                  Fulfillment Status & Tracking Information
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                      Order Status
                    </label>
                    <select
                      value={orderStatusInput}
                      onChange={(e) => setOrderStatusInput(e.target.value as OrderStatus)}
                      className="w-full px-3 py-2 border border-[#E8DCCF] rounded-lg text-xs font-semibold bg-white"
                    >
                      {(['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'] as OrderStatus[]).map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                      Courier Partner
                    </label>
                    <select
                      value={courierInput}
                      onChange={(e) => setCourierInput(e.target.value)}
                      className="w-full px-3 py-2 border border-[#E8DCCF] rounded-lg text-xs bg-white"
                    >
                      <option value="BlueDart Express">BlueDart Express</option>
                      <option value="Delhivery Logistics">Delhivery Logistics</option>
                      <option value="DTDC Express">DTDC Express</option>
                      <option value="India Post Speed Post">India Post Speed Post</option>
                      <option value="Shree Tirupati Courier">Shree Tirupati Courier</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-gray-700 mb-1">
                      AWB / Tracking Number
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. BD98712345IN"
                      value={trackingNumberInput}
                      onChange={(e) => setTrackingNumberInput(e.target.value)}
                      className="w-full px-3 py-2 border border-[#E8DCCF] rounded-lg text-xs font-mono"
                    />
                  </div>
                </div>

                {fulfillmentSavedMsg && (
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-lg text-[11px] font-semibold text-emerald-800">
                    {fulfillmentSavedMsg}
                  </div>
                )}

                <div className="flex items-center justify-end pt-1">
                  <button
                    onClick={handleSaveFulfillment}
                    disabled={updatingFulfillment}
                    className="bg-[#3B1E22] hover:bg-[#802336] text-[#FAF7F2] px-5 py-2 rounded-lg font-bold text-xs cursor-pointer transition-colors"
                  >
                    {updatingFulfillment ? 'Saving...' : 'Save Status & Tracking'}
                  </button>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-[#E8DCCF] bg-[#FAF7F2] flex items-center justify-between">
              <button
                onClick={() => setPrintOrder(selectedOrderDetails)}
                className="px-4 py-2 border border-[#E8DCCF] rounded-xl text-xs font-bold flex items-center gap-1.5 hover:bg-white cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print Packing Slip</span>
              </button>

              <button
                onClick={() => setSelectedOrderDetails(null)}
                className="px-4 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 rounded-xl text-xs font-bold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* PRODUCT ADD / EDIT MODAL */}
      {/* ======================================================== */}
      {editingProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div
            className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-[#E8DCCF] max-h-[90vh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-[#E8DCCF] flex items-center justify-between gap-3 bg-[#FAF7F2]">
              <div>
                <h3 className="font-serif text-xl font-bold text-[#3B1E22]">
                  {isCreatingNewProduct ? 'Add New Jewellery Design' : `Edit: ${editingProduct.name}`}
                </h3>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md font-bold bg-[#0F5B46] text-white">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Storage Target: Hostinger Production
                  </span>
                  <span className="text-gray-500 font-mono">
                    https://vidhyaajewellerystudio.com
                  </span>
                </div>
              </div>
              <button
                onClick={() => setEditingProduct(null)}
                className="p-1 rounded-full text-gray-500 hover:text-black cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              ref={productFormRef}
              onSubmit={handleSaveProduct}
              noValidate
              className="p-6 overflow-y-auto space-y-6 text-xs flex-1"
            >
              {/* Hostinger Production Gateway Readiness Banner (Preview Mode) */}
              {isPreviewGateway && (
                <div
                  className={`p-3 rounded-xl border text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    gatewayStatus?.configured && gatewayStatus?.hostingerGatewayDeployed !== false
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      : 'bg-amber-50 border-amber-300 text-amber-950'
                  }`}
                >
                  <div className="space-y-0.5">
                    <div className="font-bold flex items-center gap-1.5">
                      {gatewayStatus?.configured && gatewayStatus?.hostingerGatewayDeployed !== false ? (
                        <CheckCircle className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      ) : (
                        <AlertCircle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                      )}
                      <span>
                        {checkingGatewayStatus
                          ? 'Checking Hostinger Production Upload Gateway...'
                          : gatewayStatus?.configured
                            ? gatewayStatus.hostingerGatewayDeployed
                              ? `Production Gateway Ready (Key ${gatewayStatus.keyId} • Live Catalog: ${gatewayStatus.liveCatalogCount ?? 'reachable'})`
                              : 'AI Studio gateway secret is configured, but Hostinger gateway PHP endpoints are not yet deployed.'
                            : 'Production Upload Gateway Not Configured Yet (Fail-Closed: no Preview or Base64 fallback will occur).'}
                      </span>
                    </div>
                    {!checkingGatewayStatus && (!gatewayStatus?.configured || !gatewayStatus?.hostingerGatewayDeployed) && (
                      <div className="text-[10px] opacity-90 space-y-0.5">
                        {!gatewayStatus?.configured ? (
                          <p>
                            Action Required: Set <code>VIDHYAA_PRODUCTION_ORIGIN=https://vidhyaajewellerystudio.com</code>,{' '}
                            <code>VIDHYAA_PROD_UPLOAD_KEY_ID=k1</code>, and a 64+ hex <code>VIDHYAA_PROD_UPLOAD_SECRET</code> in Google AI Studio Secrets AND in Hostinger&apos;s private config outside <code>public_html</code>.
                          </p>
                        ) : (
                          <p>
                            Action Required: Deploy the gateway PHP endpoints (<code>api/admin/_gateway_auth.php</code>,{' '}
                            <code>api/videos/upload.php</code>, <code>api/media/upload.php</code>, <code>api/products.php</code>) and private secret file to Hostinger Production.
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => void refreshProductionGatewayStatus()}
                    disabled={checkingGatewayStatus}
                    className="px-2.5 py-1 bg-white border border-current/20 rounded-lg font-bold text-[10px] flex items-center gap-1 hover:bg-white/80 cursor-pointer shrink-0 self-start sm:self-center"
                  >
                    <RefreshCw className={`w-3 h-3 ${checkingGatewayStatus ? 'animate-spin' : ''}`} />
                    <span>Recheck</span>
                  </button>
                </div>
              )}

              {/* 7-Stage Upload, Save & Live Storefront Verification Tracker */}
              <div className="bg-[#FAF7F2] border border-[#E8DCCF] rounded-xl p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#3B1E22]">
                    Production Upload &amp; Publish Verification Status
                  </span>
                  {uploadingImage && (
                    <span className="text-[11px] font-bold text-[#0F5B46]">
                      Uploading: {imageUploadProgress}%
                    </span>
                  )}
                </div>

                {uploadingImage && (
                  <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0F5B46] transition-all duration-200"
                      style={{ width: `${Math.max(5, imageUploadProgress)}%` }}
                    />
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {pipelineStages.map((stage) => (
                    <div
                      key={stage.key}
                      className={`px-2.5 py-2 rounded-lg border text-[10px] flex items-start gap-2 ${
                        stage.status === 'done'
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                          : stage.status === 'active'
                            ? 'bg-amber-50 border-amber-300 text-amber-950'
                            : stage.status === 'error'
                              ? 'bg-red-50 border-red-300 text-red-950'
                              : 'bg-white border-[#E8DCCF] text-gray-500'
                      }`}
                    >
                      <span className="mt-0.5 shrink-0">
                        {stage.status === 'done' ? (
                          <CheckCircle className="w-3.5 h-3.5 text-emerald-600" />
                        ) : stage.status === 'active' ? (
                          <Loader2 className="w-3.5 h-3.5 text-amber-600 animate-spin" />
                        ) : stage.status === 'error' ? (
                          <AlertCircle className="w-3.5 h-3.5 text-red-600" />
                        ) : (
                          <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full border border-gray-300 text-[9px] font-bold text-gray-400">
                            {stage.stepNumber}
                          </span>
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="font-bold leading-tight">
                          {stage.stepNumber}. {stage.label}
                        </div>
                        {stage.detail && (
                          <div className="text-[9px] opacity-85 truncate mt-0.5" title={stage.detail}>
                            {stage.detail}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Verified Canonical Hostinger Production URLs */}
                {verifiedProductionUrls.length > 0 && (
                  <div className="pt-1 border-t border-[#E8DCCF] space-y-1">
                    <div className="text-[10px] font-bold text-emerald-800">
                      Verified Hostinger Production Media URLs:
                    </div>
                    <div className="space-y-1 max-h-20 overflow-y-auto">
                      {verifiedProductionUrls.map((url) => (
                        <div
                          key={url}
                          className="text-[10px] font-mono text-gray-700 bg-white border border-emerald-200 rounded px-2 py-1 truncate"
                          title={url}
                        >
                          {url}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Per-Stage Retry Controls (No Duplicate Products) */}
                {(pipelineStages.some((s) => s.status === 'error')) && (
                  <div className="pt-1 flex flex-wrap items-center gap-2">
                    {selectedFilesForUpload.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleAddImageToProduct()}
                        disabled={uploadingImage}
                        className="px-3 py-1 bg-[#0F5B46] text-white rounded-lg text-[10px] font-bold flex items-center gap-1 hover:bg-[#0B4636] cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Retry Image Upload</span>
                      </button>
                    )}
                    {lastSavedForVerification && (
                      <button
                        type="button"
                        onClick={() => void runLiveStorefrontVerification(lastSavedForVerification)}
                        disabled={retryingVerification}
                        className="px-3 py-1 bg-[#802336] text-white rounded-lg text-[10px] font-bold flex items-center gap-1 hover:bg-[#631B2A] cursor-pointer"
                      >
                        <RefreshCw className={`w-3 h-3 ${retryingVerification ? 'animate-spin' : ''}`} />
                        <span>Retry Live Storefront Verification</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Product Save Status Banners */}
              {saveProductSuccess && (
                <div className="p-3.5 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl flex items-center justify-between gap-2.5 animate-fadeIn shadow-xs">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="font-semibold">{saveProductSuccess}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingProduct(null)}
                    className="px-3 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg text-[11px] font-bold cursor-pointer shrink-0"
                  >
                    Done
                  </button>
                </div>
              )}

              {saveProductError && (
                <div className="p-3.5 bg-red-50 border border-red-300 text-red-900 rounded-xl flex items-center gap-2.5 animate-fadeIn shadow-xs">
                  <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span className="font-semibold flex-1">{saveProductError}</span>
                  <button
                    type="button"
                    onClick={() => setSaveProductError(null)}
                    className="text-red-400 hover:text-red-700 p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Design Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingProduct.name}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        name: e.target.value,
                        slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-')
                      })
                    }
                    className="w-full px-3 py-2 border border-[#E8DCCF] rounded-lg"
                    placeholder="e.g. Royal Padmavati Kundan Choker Set"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Store Category *
                  </label>
                  <select
                    value={editingProduct.categoryId}
                    onChange={(e) => {
                      const cat = categories.find((c) => c.id === e.target.value);
                      setEditingProduct({
                        ...editingProduct,
                        categoryId: e.target.value,
                        categoryName: cat?.name || e.target.value,
                        subcategory: cat?.subcategories[0] || 'Necklaces'
                      });
                    }}
                    className="w-full px-3 py-2 border border-[#E8DCCF] rounded-lg cursor-pointer"
                  >
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Subcategory Style
                  </label>
                  <input
                    type="text"
                    value={editingProduct.subcategory}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, subcategory: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-[#E8DCCF] rounded-lg"
                    placeholder="e.g. Chokers, Bangles, Rings"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-bold uppercase tracking-wider text-gray-700">
                      Selling Price (INR) *
                    </label>
                    <span className="text-xs font-semibold text-[#802336]">
                      {formatPrice(editingProduct.price)}
                    </span>
                  </div>
                  <input
                    type="number"
                    min="0"
                    required
                    value={editingProduct.price}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, price: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-[#E8DCCF] rounded-lg font-bold text-sm bg-white"
                    placeholder="e.g. 1499"
                  />
                  <span className="text-[11px] text-gray-500 mt-0.5 block">
                    Actual customer checkout price
                  </span>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block font-bold uppercase tracking-wider text-gray-700">
                      Original MRP (INR) *
                    </label>
                    <span className="text-xs font-semibold text-gray-600">
                      {formatPrice(editingProduct.mrp)}
                    </span>
                  </div>
                  <input
                    type="number"
                    min="0"
                    required
                    value={editingProduct.mrp}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, mrp: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 border border-[#E8DCCF] rounded-lg text-sm bg-white"
                    placeholder="e.g. 2499"
                  />
                  <span className="text-[11px] text-gray-500 mt-0.5 block">
                    Maximum Retail Price before discount
                  </span>
                </div>
              </div>

              {/* Price Calculation & Validation Indicator */}
              <div className="p-3 rounded-xl border bg-gray-50/80 transition-all text-xs">
                {editingProduct.price < 0 || editingProduct.mrp < 0 ? (
                  <div className="text-red-600 font-semibold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>Prices must be non-negative (₹0 or greater).</span>
                  </div>
                ) : editingProduct.price > editingProduct.mrp ? (
                  <div className="text-red-600 font-semibold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 flex-shrink-0" />
                    <span>
                      Selling price ({formatPrice(editingProduct.price)}) cannot exceed Original MRP ({formatPrice(editingProduct.mrp)}).
                    </span>
                  </div>
                ) : editingProduct.mrp > editingProduct.price ? (
                  <div className="flex items-center justify-between flex-wrap gap-2 text-emerald-800">
                    <div className="flex items-center gap-1.5">
                      <CheckCircle className="w-4 h-4 text-emerald-600 flex-shrink-0" />
                      <span>
                        Automatic Discount: <strong>{calculateDiscountPercent(editingProduct.mrp, editingProduct.price)}% OFF</strong> (Customer saves {formatPrice(editingProduct.mrp - editingProduct.price)})
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="font-bold text-[#802336]">{formatPrice(editingProduct.price)}</span>
                      <span className="line-through text-gray-400">{formatPrice(editingProduct.mrp)}</span>
                      <span className="bg-[#D4AF37] text-[#3B1E22] text-[10px] font-bold px-1.5 py-0.5 rounded">
                        {calculateDiscountPercent(editingProduct.mrp, editingProduct.price)}% OFF
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="text-gray-600 flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4 text-gray-400 flex-shrink-0" />
                    <span>
                      MRP and Selling Price are equal ({formatPrice(editingProduct.price)}). No discount badge or strikethrough will be displayed.
                    </span>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Stock Quantity *
                  </label>
                  <input
                    type="number"
                    required
                    value={editingProduct.stock}
                    onChange={(e) =>
                      setEditingProduct({
                        ...editingProduct,
                        stock: Number(e.target.value),
                        inStock: Number(e.target.value) > 0
                      })
                    }
                    className="w-full px-3 py-2 border border-[#E8DCCF] rounded-lg font-bold"
                  />
                </div>

                <div>
                  <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                    Material Composition *
                  </label>
                  <input
                    type="text"
                    required
                    value={editingProduct.material}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, material: e.target.value })
                    }
                    className="w-full px-3 py-2 border border-[#E8DCCF] rounded-lg"
                    placeholder="e.g. 24K Micro Gold Plating, 92.5 Hallmarked Silver"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Product Description *
                </label>
                <textarea
                  rows={3}
                  required
                  value={editingProduct.description}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, description: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-[#E8DCCF] rounded-lg"
                />
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Jewellery Care Instructions
                </label>
                <input
                  type="text"
                  value={editingProduct.careInstructions || ''}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, careInstructions: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-[#E8DCCF] rounded-lg"
                />
              </div>

              {/* Product Status & Merchandising Badges */}
              <div className="p-4 bg-[#FAF7F2] rounded-xl border border-[#E8DCCF] space-y-3">
                <label className="block font-bold uppercase tracking-wider text-gray-700 text-xs">
                  Store Visibility & Merchandising Badges
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <label className="flex items-center gap-2 cursor-pointer font-medium text-gray-700 select-none">
                    <input
                      type="checkbox"
                      checked={editingProduct.active !== false}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, active: e.target.checked })
                      }
                      className="w-4 h-4 rounded text-[#0F5B46] focus:ring-[#0F5B46] cursor-pointer"
                    />
                    <span>Active in Store</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-medium text-gray-700 select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(editingProduct.isFeatured)}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, isFeatured: e.target.checked })
                      }
                      className="w-4 h-4 rounded text-[#802336] focus:ring-[#802336] cursor-pointer"
                    />
                    <span>Featured Piece</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-medium text-gray-700 select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(editingProduct.isBestseller)}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, isBestseller: e.target.checked })
                      }
                      className="w-4 h-4 rounded text-[#802336] focus:ring-[#802336] cursor-pointer"
                    />
                    <span>Best Seller</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer font-medium text-gray-700 select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(editingProduct.isNewArrival)}
                      onChange={(e) =>
                        setEditingProduct({ ...editingProduct, isNewArrival: e.target.checked })
                      }
                      className="w-4 h-4 rounded text-[#802336] focus:ring-[#802336] cursor-pointer"
                    />
                    <span>New Arrival</span>
                  </label>
                </div>

                {/* Mark as Sold Out Control */}
                <div className="pt-3 border-t border-[#E8DCCF] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <label className="flex items-start gap-2.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={Boolean(editingProduct.isSold)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setEditingProduct({
                          ...editingProduct,
                          isSold: checked,
                          soldAt: checked
                            ? (editingProduct.soldAt || new Date().toISOString())
                            : '',
                          inStock: !checked && (Number(editingProduct.stock) > 0)
                        });
                      }}
                      className="mt-0.5 w-4 h-4 rounded text-[#722F37] focus:ring-[#722F37] cursor-pointer"
                    />
                    <div>
                      <span className="font-bold text-[#722F37] text-xs uppercase tracking-wider block">
                        Mark as Sold (SOLD OUT Badge &amp; Recently Sold Collection)
                      </span>
                      <span className="text-[11px] text-gray-500 block mt-0.5">
                        Displays the luxury SOLD OUT badge, disables Add to Cart &amp; Buy Now, keeps the product visible, and features it in Recently Sold. Uncheck anytime to make Available again.
                      </span>
                    </div>
                  </label>
                  <span
                    className={`self-start sm:self-center px-2.5 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider whitespace-nowrap ${
                      editingProduct.isSold
                        ? 'bg-[#6D1829] text-[#FCE28B] border border-[#E9C66B]'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                  >
                    {editingProduct.isSold ? 'SOLD OUT' : 'AVAILABLE'}
                  </span>
                </div>
              </div>

              {/* Product Images Manager - ONLY "Upload Image" & "Add Image" */}
              <div className="space-y-4 pt-2 border-t border-gray-100">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block font-bold uppercase tracking-wider text-gray-700 text-xs">
                      Product Images
                    </label>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                      Upload jewellery photos from mobile gallery or computer (JPG, JPEG, PNG, WebP)
                    </p>
                  </div>
                  {editingProduct.images && editingProduct.images.length > 0 && (
                    <span className="text-[11px] font-semibold text-[#0F5B46] bg-[#0F5B46]/10 px-2.5 py-0.5 rounded-full">
                      {editingProduct.images.length} {editingProduct.images.length === 1 ? 'Image' : 'Images'} attached
                    </span>
                  )}
                </div>

                {/* Hidden Native File & Gallery Picker (Single or Multiple) */}
                <input
                  type="file"
                  multiple
                  ref={fileInputRef}
                  onChange={handleFileSelect}
                  accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                  className="hidden"
                />

                {/* Action Buttons: "Upload Image" and "Add Image" */}
                <div className="flex flex-wrap items-center gap-3">
                  {/* Button 1: Upload Image (Opens gallery/file picker for 1+ images) */}
                  <button
                    type="button"
                    onClick={() => {
                      setImageUploadStatus(null);
                      fileInputRef.current?.click();
                    }}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-white hover:bg-[#FAF7F2] text-[#241C1A] border-2 border-[#E8DCCF] hover:border-[#0F5B46] px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider shadow-sm transition-all cursor-pointer active:scale-95"
                  >
                    <Upload className="w-4 h-4 text-[#0F5B46]" />
                    <span>Upload Image</span>
                  </button>

                  {/* Button 2: Add Image (Uploads all selected photos to product) */}
                  <button
                    type="button"
                    onClick={handleAddImageToProduct}
                    disabled={uploadingImage || selectedFilesForUpload.length === 0}
                    className={`flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider shadow-sm transition-all cursor-pointer active:scale-95 ${
                      uploadingImage || selectedFilesForUpload.length === 0
                        ? 'bg-gray-100 text-gray-400 border border-gray-200 cursor-not-allowed'
                        : 'btn-teak-green text-white shadow-[#0F5B46]/20'
                    }`}
                  >
                    {uploadingImage ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-white" />
                        <span>Uploading {selectedFilesForUpload.length} {selectedFilesForUpload.length === 1 ? 'Image' : 'Images'}...</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4 text-white" />
                        <span>
                          Add {selectedFilesForUpload.length > 1 ? `${selectedFilesForUpload.length} Images` : 'Image'}
                        </span>
                      </>
                    )}
                  </button>
                </div>

                {/* Direct Image URL input for quick web image attachment */}
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="url"
                    value={imageUrlInput}
                    onChange={(e) => setImageUrlInput(e.target.value)}
                    placeholder="Or enter direct image URL (https://...)"
                    className="flex-1 px-3 py-2 border border-[#E8DCCF] rounded-xl text-xs bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!editingProduct || !imageUrlInput.trim()) return;
                      const url = imageUrlInput.trim();
                      const updatedImages = [...(editingProduct.images || [])];
                      if (!updatedImages.includes(url)) updatedImages.push(url);
                      const updatedVariations = (editingProduct.variations || []).map((v, idx) => {
                        if (idx === 0 && (!v.image || v.image === '')) {
                          return { ...v, image: url };
                        }
                        return v;
                      });
                      setEditingProduct({
                        ...editingProduct,
                        images: updatedImages,
                        _strippedImg: undefined,
                        _imagesCleared: undefined,
                        variations: updatedVariations
                      });
                      setImageUrlInput('');
                      setImageUploadStatus({
                        type: 'success',
                        message: '✓ Image URL attached to product gallery!'
                      });
                    }}
                    disabled={!imageUrlInput.trim()}
                    className={`px-4 py-2 rounded-xl text-xs font-bold uppercase tracking-wider cursor-pointer border ${
                      !imageUrlInput.trim()
                        ? 'bg-gray-100 text-gray-400 border-gray-200 cursor-not-allowed'
                        : 'bg-white hover:bg-[#FAF7F2] text-[#3B1E22] border-[#E8DCCF]'
                    }`}
                  >
                    Attach URL
                  </button>
                </div>

                {/* Selected Queued Images Preview (Before Adding) */}
                {selectedFilesForUpload.length > 0 && (
                  <div className="bg-[#FAF7F2] border-2 border-dashed border-[#0F5B46]/40 rounded-xl p-3 space-y-2.5 animate-fadeIn">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#0F5B46] uppercase tracking-wider">
                        {selectedFilesForUpload.length} {selectedFilesForUpload.length === 1 ? 'Photo Queued' : 'Photos Queued'} — Click "Add Image" or Save Product
                      </span>
                      <button
                        type="button"
                        onClick={handleClearSelectedFiles}
                        className="px-2.5 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-50 rounded-lg border border-red-200 transition-colors cursor-pointer"
                      >
                        Clear Queue
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {selectedFilesForUpload.map((item, qIdx) => (
                        <div key={`${item.name}_${qIdx}`} className="flex items-center justify-between gap-2 bg-white border border-[#E8DCCF] rounded-lg p-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-11 h-11 rounded bg-white border border-[#E8DCCF] overflow-hidden flex items-center justify-center p-0.5 shrink-0">
                              <img
                                src={item.previewUrl}
                                alt={`Queued preview ${qIdx + 1}`}
                                className="w-full h-full object-contain"
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[#241C1A] truncate">{item.name}</div>
                              <div className="text-[10px] text-gray-500">{(item.size / 1024).toFixed(1)} KB</div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveQueuedFile(qIdx)}
                            className="p-1 text-red-500 hover:bg-red-50 rounded cursor-pointer shrink-0"
                            title="Remove queued image"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Status Message (Success / Error feedback) */}
                {imageUploadStatus && (
                  <div
                    className={`p-3 rounded-xl text-xs flex items-center gap-2.5 animate-fadeIn ${
                      imageUploadStatus.type === 'success'
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                        : 'bg-red-50 text-red-800 border border-red-200'
                    }`}
                  >
                    {imageUploadStatus.type === 'success' ? (
                      <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                    )}
                    <span className="flex-1 font-medium">{imageUploadStatus.message}</span>
                    <button
                      type="button"
                      onClick={() => setImageUploadStatus(null)}
                      className="text-gray-400 hover:text-gray-600 p-0.5"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {/* Attached Product Images Gallery */}
                <div>
                  <div className="flex items-center justify-between text-xs text-gray-600 mb-2">
                    <span className="font-semibold text-gray-700">Current Product Gallery</span>
                    <span className="text-[11px] text-gray-400">First photo is used as main thumbnail</span>
                  </div>

                  {editingProduct.images && editingProduct.images.length > 0 ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                      {editingProduct.images.map((img, idx) => (
                        <div
                          key={idx}
                          className="relative group aspect-square rounded-xl overflow-hidden border-2 border-[#E8DCCF] bg-white p-1.5 shadow-sm hover:border-[#0F5B46] transition-all flex items-center justify-center"
                        >
                          <img
                            src={resolveSafeProductImageUrl(img, mediaInventory)}
                            alt={`Product photo ${idx + 1}`}
                            className="w-full h-full object-contain"
                            onError={(e) => {
                              const imgEl = e.currentTarget;
                              if (imgEl.dataset.fallbackApplied === '1') return;
                              imgEl.dataset.fallbackApplied = '1';
                              imgEl.src = JEWELLERY_PLACEHOLDER_IMAGE;
                            }}
                          />

                          {/* Primary Badge */}
                          {idx === 0 ? (
                            <span className="absolute top-1.5 left-1.5 bg-[#0F5B46] text-white text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded shadow">
                              Primary
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleSetPrimaryImage(idx)}
                              className="absolute top-1.5 left-1.5 bg-black/75 hover:bg-[#0F5B46] text-white text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer"
                              title="Set as primary thumbnail"
                            >
                              Set Main
                            </button>
                          )}

                          {/* Remove button */}
                          <button
                            type="button"
                            onClick={() => handleRemoveImageFromProduct(idx)}
                            className="absolute top-1.5 right-1.5 bg-red-600 hover:bg-red-700 text-white rounded-full p-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity cursor-pointer shadow-md"
                            title="Remove image from product"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>

                          <div className="absolute bottom-1 right-1 bg-black/60 text-white text-[9px] px-1 rounded opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                            #{idx + 1}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="border border-dashed border-[#E8DCCF] rounded-xl p-6 text-center bg-[#FAF7F2]/60">
                      <div className="w-10 h-10 rounded-full bg-[#E8DCCF]/50 flex items-center justify-center text-gray-500 mx-auto mb-2">
                        <ImageIcon className="w-5 h-5 text-gray-400" />
                      </div>
                      <p className="text-xs font-semibold text-gray-700">No images added to this product yet</p>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        Click <strong className="text-[#0F5B46]">Upload Image</strong> to pick a photo, then click <strong className="text-[#0F5B46]">Add Image</strong> to save it.
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Product Video Showcase (Direct Drag & Drop) */}
              <div className="space-y-2 pt-2 border-t border-gray-100">
                <label className="font-bold uppercase tracking-wider text-gray-700 flex items-center justify-between text-xs">
                  <span>Product Video Demonstration (360° or Reel)</span>
                  <span className="text-[10px] text-gray-400 font-normal lowercase">MP4, MOV, WebM</span>
                </label>
                <VideoDropzoneUploader
                  currentVideoUrl={editingProduct.videoUrl}
                  onPipelineEvent={handleVideoPipelineEvent}
                  gatewayConfigured={gatewayStatus ? gatewayStatus.configured : undefined}
                  hostingerGatewayDeployed={
                    gatewayStatus ? gatewayStatus.hostingerGatewayDeployed : undefined
                  }
                  onVideoUploaded={(res) => {
                    setEditingProduct((prev) =>
                      prev
                        ? {
                            ...prev,
                            videoUrl: res.url,
                            showInShoppingVideos: true,
                            _videoCleared: undefined
                          }
                        : prev
                    );
                  }}
                  onClearVideo={() => {
                    setEditingProduct((prev) =>
                      prev
                        ? {
                            ...prev,
                            videoUrl: undefined,
                            showInShoppingVideos: false,
                            _videoCleared: true
                          }
                        : prev
                    );
                  }}
                />

                {/* Clear "Show in Homepage Shopping Videos" Toggle */}
                <div className="p-3 bg-[#FAF7F2] rounded-xl border border-[#DFB982]/60 flex items-center justify-between gap-3">
                  <div className="flex flex-col">
                    <span className="font-bold text-xs text-[#241C1A]">Show in Homepage Shopping Videos</span>
                    <span className="text-[11px] text-gray-500">
                      When enabled, this product's video will play in the homepage Shopping Videos slider.
                    </span>
                  </div>
                  <label className="relative inline-flex items-center cursor-pointer shrink-0">
                    <input
                      type="checkbox"
                      checked={editingProduct.showInShoppingVideos !== false}
                      onChange={(e) =>
                        setEditingProduct({
                          ...editingProduct,
                          showInShoppingVideos: e.target.checked
                        })
                      }
                      className="sr-only peer"
                    />
                    <div className="w-11 h-6 bg-gray-300 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0F5B46]"></div>
                  </label>
                </div>

                <p className="text-[11px] text-gray-500">
                  When you upload an MP4/WebM video for this piece and toggle this option on, it will automatically appear in the Shopping Videos slider on the homepage.
                </p>
              </div>

              {/* Variations Manager */}
              <div className="space-y-3 pt-2 border-t border-gray-100">
                <div className="flex items-center justify-between">
                  <label className="font-bold uppercase tracking-wider text-gray-700">
                    Product Variations (Finish, Color & Stock)
                  </label>
                  <button
                    type="button"
                    onClick={handleAddVariation}
                    className="bg-[#FAF7F2] hover:bg-[#F4EBE1] text-[#802336] px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 border border-[#E8DCCF] cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Variation</span>
                  </button>
                </div>

                <div className="space-y-3">
                  {editingProduct.variations.map((v, idx) => (
                    <div key={v.id || idx} className="p-3 bg-[#FAF7F2] rounded-xl border border-[#E8DCCF] space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-6 gap-2 items-center">
                        <div className="sm:col-span-2">
                          <label className="text-[10px] text-gray-500 block">Finish Name</label>
                          <input
                            type="text"
                            value={v.name}
                            onChange={(e) => handleUpdateVariation(idx, 'name', e.target.value)}
                            className="w-full px-2 py-1 bg-white border border-[#E8DCCF] rounded text-xs"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] text-gray-500 block">Color & Hex</label>
                          <div className="flex items-center gap-1">
                            <input
                              type="color"
                              value={v.hexCode}
                              onChange={(e) => handleUpdateVariation(idx, 'hexCode', e.target.value)}
                              className="w-6 h-6 rounded cursor-pointer border-0 p-0"
                            />
                            <input
                              type="text"
                              value={v.colorFinish}
                              onChange={(e) => handleUpdateVariation(idx, 'colorFinish', e.target.value)}
                              className="w-full px-1.5 py-1 bg-white border border-[#E8DCCF] rounded text-xs"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="text-[10px] text-gray-500 block">SKU</label>
                          <input
                            type="text"
                            value={v.sku}
                            onChange={(e) => handleUpdateVariation(idx, 'sku', e.target.value)}
                            className="w-full px-2 py-1 bg-white border border-[#E8DCCF] rounded text-xs font-mono text-[11px]"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] text-gray-500 block">Stock</label>
                          <input
                            type="number"
                            value={v.stock}
                            onChange={(e) => handleUpdateVariation(idx, 'stock', Number(e.target.value))}
                            className="w-full px-2 py-1 bg-white border border-[#E8DCCF] rounded text-xs font-bold"
                          />
                        </div>

                        <div className="text-right pt-2 sm:pt-0">
                          <button
                            type="button"
                            onClick={() => handleRemoveVariation(idx)}
                            className="p-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded cursor-pointer"
                            title="Remove variation"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Per-Variation Image Attachment & Gallery Selector */}
                      <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#E8DCCF]/70">
                        <div className="w-10 h-10 rounded-lg bg-white border border-[#E8DCCF] overflow-hidden flex items-center justify-center p-0.5 shrink-0">
                          <img
                            src={resolveSafeProductImageUrl(v.image, mediaInventory)}
                            alt={`${v.name || 'Variation'} photo`}
                            className="w-full h-full object-contain"
                            onError={(e) => {
                              const imgEl = e.currentTarget;
                              if (imgEl.dataset.fallbackApplied === '1') return;
                              imgEl.dataset.fallbackApplied = '1';
                              imgEl.src = JEWELLERY_PLACEHOLDER_IMAGE;
                            }}
                          />
                        </div>

                        <div className="flex-1 min-w-[160px]">
                          <select
                            value={editingProduct.images.includes(v.image) ? v.image : ''}
                            onChange={(e) => handleUpdateVariation(idx, 'image', e.target.value)}
                            className="w-full px-2.5 py-1.5 bg-white border border-[#E8DCCF] rounded-lg text-[11px] text-gray-700"
                          >
                            <option value="">
                              {v.image ? 'Custom Variation Image (Select gallery photo to replace)' : 'Select from product gallery...'}
                            </option>
                            {(editingProduct.images || []).map((gImg, gIdx) => (
                              <option key={`${gIdx}_${gImg.slice(0, 32)}`} value={gImg}>
                                Gallery Image #{gIdx + 1} ({gImg.startsWith('data:') ? 'Embedded photo' : gImg.split('/').pop()?.slice(0, 28) || 'photo'})
                              </option>
                            ))}
                          </select>
                        </div>

                        <label className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white hover:bg-[#FAF7F2] border border-[#E8DCCF] hover:border-[#0F5B46] rounded-lg text-[11px] font-bold text-[#0F5B46] cursor-pointer transition-colors shrink-0">
                          {uploadingVariationIdx === idx ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              <span>Uploading...</span>
                            </>
                          ) : (
                            <>
                              <Upload className="w-3.5 h-3.5" />
                              <span>Upload Finish Photo</span>
                            </>
                          )}
                          <input
                            type="file"
                            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                            className="hidden"
                            disabled={uploadingVariationIdx === idx}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (file) void handleUploadVariationImage(idx, file);
                            }}
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-gray-100 space-y-3">
                {isPreviewGateway && isCreatingNewProduct && (
                  <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmFirstProductionCreate}
                      onChange={(e) => setConfirmFirstProductionCreate(e.target.checked)}
                      className="mt-0.5 rounded border-amber-400 text-[#802336] focus:ring-[#802336]"
                    />
                    <span className="text-[11px] leading-snug">
                      <strong className="font-bold">Confirm First Production Create:</strong> I confirm this is an intentional first Hostinger Production save for product ID{' '}
                      <code className="font-mono bg-white/80 px-1 py-0.5 rounded border border-amber-200">
                        {editingProduct.id}
                      </code>
                      .
                    </span>
                  </label>
                )}

                {saveProductError && (
                  <div className="p-3 bg-red-50 border border-red-300 text-red-900 rounded-xl flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-start gap-2 min-w-0 flex-1">
                      <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                      <span className="font-semibold break-words">{saveProductError}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => productFormRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
                      className="px-2.5 py-1 bg-white border border-red-300 text-red-800 hover:bg-red-100 rounded-lg text-[10px] font-bold cursor-pointer shrink-0"
                    >
                      View Pipeline Status
                    </button>
                  </div>
                )}

                {(savingProduct || retryingVerification) && (
                  <div className="p-2.5 bg-amber-50 border border-amber-200 text-amber-900 rounded-xl flex items-center gap-2 text-[11px] font-semibold">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-700 shrink-0" />
                    <span>
                      {savingProduct
                        ? 'Saving product to Hostinger Production and running read-back verification...'
                        : 'Verifying live product read-back & media URLs on Hostinger Production...'}
                    </span>
                  </div>
                )}

                {saveProductSuccess && !saveProductError && (
                  <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-900 rounded-xl flex items-center gap-2 text-[11px] font-semibold">
                    <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{saveProductSuccess}</span>
                  </div>
                )}

                <div className="flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmFirstProductionCreate(false);
                      setEditingProduct(null);
                    }}
                    className="px-5 py-2.5 rounded-xl border border-gray-300 text-gray-700 font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingProduct || retryingVerification}
                    className="bg-[#3B1E22] hover:bg-[#802336] disabled:bg-gray-400 text-[#FAF7F2] px-6 py-2.5 rounded-xl font-bold uppercase tracking-wider cursor-pointer shadow-md transition-colors flex items-center gap-2"
                  >
                    {(savingProduct || retryingVerification) && <Loader2 className="w-4 h-4 animate-spin text-white" />}
                    <span>
                      {savingProduct
                        ? 'Saving to Hostinger...'
                        : retryingVerification
                          ? 'Verifying Read-Back...'
                          : isCreatingNewProduct
                            ? 'Save New Product'
                            : 'Save Changes'}
                    </span>
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* DELETE PRODUCT CONFIRMATION MODAL */}
      {/* ======================================================== */}
      {productToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div
            className="bg-white w-full max-w-md rounded-3xl shadow-2xl border border-red-100 p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-red-50 flex items-center justify-center flex-shrink-0 text-red-600 border border-red-100">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-serif text-lg font-bold text-[#3B1E22]">
                  Delete Jewellery Design
                </h3>
                <p className="text-xs text-gray-500">
                  This action cannot be undone.
                </p>
              </div>
            </div>

            <div className="bg-[#FAF7F2] p-3.5 rounded-2xl border border-[#E8DCCF] flex items-center gap-3">
              {hasRenderableProductImage(productToDelete, mediaInventory) ? (
                <img
                  src={getProductPrimaryImage(productToDelete, mediaInventory)}
                  alt={productToDelete.name}
                  className="w-12 h-12 object-cover rounded-xl border border-[#E8DCCF] bg-white"
                  onError={(e) => {
                    const imgEl = e.currentTarget;
                    if (imgEl.dataset.fallbackApplied === '1' || imgEl.src.startsWith('data:image/svg+xml')) return;
                    imgEl.dataset.fallbackApplied = '1';
                    imgEl.src = JEWELLERY_PLACEHOLDER_IMAGE;
                  }}
                />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-gray-200 flex items-center justify-center text-gray-400">
                  <Package className="w-5 h-5" />
                </div>
              )}
              <div className="min-w-0 flex-1">
                <p className="font-bold text-xs text-[#3B1E22] truncate">
                  {productToDelete.name}
                </p>
                <p className="text-[11px] text-gray-500">
                  {formatPrice(productToDelete.price)} • {productToDelete.categoryName}
                </p>
              </div>
            </div>

            {deleteProductError && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0 text-red-600" />
                <span className="font-medium">{deleteProductError}</span>
              </div>
            )}

            <p className="text-xs text-gray-600 leading-relaxed">
              Are you sure you want to permanently remove <span className="font-semibold text-gray-900">"{productToDelete.name}"</span> from the catalog? It will be deleted from the database and will no longer appear in the store.
            </p>

            <div className="pt-2 border-t border-gray-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={isDeletingProduct}
                onClick={() => setProductToDelete(null)}
                className="px-4 py-2 border border-gray-300 rounded-xl text-xs font-semibold text-gray-700 hover:bg-gray-50 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingProduct}
                onClick={handleConfirmDeleteProduct}
                className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-2 cursor-pointer shadow-sm disabled:opacity-50"
              >
                {isDeletingProduct ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete Product</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* CATEGORY ADD / EDIT MODAL */}
      {/* ======================================================== */}
      {editingCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
          <div
            className="bg-white w-full max-w-lg rounded-2xl shadow-2xl border border-[#E8DCCF] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E8DCCF] pb-3">
              <h3 className="font-serif text-lg font-bold text-[#3B1E22]">
                {isCreatingNewCategory ? 'Create New Store Category' : `Edit Category: ${editingCategory.name}`}
              </h3>
              <button
                onClick={() => setEditingCategory(null)}
                className="text-gray-500 hover:text-black cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Category Name *
                </label>
                <input
                  type="text"
                  required
                  value={editingCategory.name}
                  onChange={(e) =>
                    setEditingCategory({
                      ...editingCategory,
                      name: e.target.value,
                      slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-')
                    })
                  }
                  className="w-full px-3 py-2 border border-[#E8DCCF] rounded-lg"
                  placeholder="e.g. Temple Kundan Heirlooms"
                />
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Description *
                </label>
                <textarea
                  rows={2}
                  required
                  value={editingCategory.description}
                  onChange={(e) =>
                    setEditingCategory({ ...editingCategory, description: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-[#E8DCCF] rounded-lg"
                />
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Banner / Thumbnail Image URL *
                </label>
                <input
                  type="url"
                  required
                  value={editingCategory.image}
                  onChange={(e) =>
                    setEditingCategory({ ...editingCategory, image: e.target.value })
                  }
                  className="w-full px-3 py-2 border border-[#E8DCCF] rounded-lg"
                />
              </div>

              <div>
                <label className="block font-bold uppercase tracking-wider text-gray-700 mb-1">
                  Subcategories (Style filters)
                </label>
                <div className="flex gap-2 mb-2">
                  <input
                    type="text"
                    placeholder="e.g. Chokers, Bangles, Jhumkas"
                    value={subcatInput}
                    onChange={(e) => setSubcatInput(e.target.value)}
                    className="flex-1 px-3 py-1.5 border border-[#E8DCCF] rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={handleAddSubcatToCategory}
                    className="bg-[#FAF7F2] hover:bg-[#F4EBE1] text-[#3B1E22] px-3 py-1.5 rounded-lg font-bold border border-[#E8DCCF] cursor-pointer"
                  >
                    Add
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {editingCategory.subcategories.map((sc) => (
                    <span
                      key={sc}
                      className="bg-[#FAF7F2] text-[#802336] text-[11px] font-semibold px-2 py-0.5 rounded-full border border-[#E8DCCF] flex items-center gap-1"
                    >
                      <span>{sc}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSubcat(sc)}
                        className="hover:text-red-600 cursor-pointer"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="pt-3 border-t border-[#E8DCCF] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setEditingCategory(null)}
                  className="px-4 py-2 border border-gray-300 rounded-xl text-gray-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-[#3B1E22] hover:bg-[#802336] text-[#FAF7F2] px-5 py-2 rounded-xl font-bold uppercase tracking-wider cursor-pointer transition-colors shadow-sm"
                >
                  Save Category
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* PRINTABLE PACKING SLIP MODAL */}
      {/* ======================================================== */}
      {printOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-fadeIn">
          <div className="bg-white w-full max-w-xl rounded-2xl shadow-2xl p-8 space-y-6 text-xs text-gray-800 border border-gray-300">
            <div className="flex items-center justify-between border-b pb-4">
              <div>
                <h2 className="font-serif text-2xl font-bold text-[#3B1E22]">
                  VIDHYAA Jewellery Studio
                </h2>
                <p className="text-[10px] text-gray-500 uppercase tracking-widest">
                  Official Atelier Packing Slip • Roorkee, District Haridwar, Uttarakhand
                </p>
                <p className="text-[9px] text-gray-400 mt-0.5">
                  Vidhya Villa, 152/9, Solani Puram West, Near IIT Roorkee - 247667
                </p>
              </div>
              <div className="text-right">
                <span className="font-mono text-sm font-bold text-[#802336]">
                  #{printOrder.orderNumber}
                </span>
                <span className="text-[10px] text-gray-400 block">
                  {new Date(printOrder.createdAt).toLocaleDateString('en-IN')}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 p-4 bg-gray-50 rounded-xl">
              <div>
                <span className="text-[10px] font-bold text-gray-500 uppercase block">Ship To:</span>
                <p className="font-bold">{printOrder.customerName}</p>
                <p>{formatFullAddress(printOrder.shippingAddress)}</p>
                <p className="font-mono mt-1">{formatIndianPhone(printOrder.customerPhone)}</p>
              </div>
              <div>
                <span className="text-[10px] font-bold text-gray-500 uppercase block">Logistics & Payment:</span>
                <p className="font-semibold text-emerald-800">{printOrder.courierName || 'Atelier Express Dispatch'}</p>
                <p className="font-mono">AWB: {printOrder.trackingNumber || 'Pending Generation'}</p>
                <p className="mt-1">
                  Method: <strong>{printOrder.paymentMethod || 'Online Payment'}</strong>
                </p>
                <p>
                  Tx/UTR: <strong className="font-mono">{printOrder.paymentId || printOrder.upiReference || 'Pending'}</strong> ({isOrderPaid(printOrder) ? 'PAID' : 'PENDING'})
                </p>
              </div>
            </div>

            <table className="w-full text-left text-xs border border-gray-200">
              <thead className="bg-gray-100">
                <tr>
                  <th className="p-2">Item</th>
                  <th className="p-2">Finish</th>
                  <th className="p-2 text-center">Qty</th>
                  <th className="p-2 text-right">Price</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {(printOrder.items || []).map((it, idx) => (
                  <tr key={idx}>
                    <td className="p-2 font-medium">{it.productName}</td>
                    <td className="p-2 text-gray-600">{it.variationName}</td>
                    <td className="p-2 text-center font-bold">{it.quantity}</td>
                    <td className="p-2 text-right">₹{(Number(it.price || 0) * Number(it.quantity || 1)).toLocaleString('en-IN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="border-t pt-3 flex justify-between font-bold text-sm">
              <span>{isOrderPaid(printOrder) ? 'Total Paid Amount:' : 'Order Total Amount:'}</span>
              <span className="text-[#802336]">₹{Number(printOrder.totalAmount || 0).toLocaleString('en-IN')}</span>
            </div>

            <div className="flex items-center justify-between pt-4 border-t">
              <button
                onClick={() => window.print()}
                className="bg-[#3B1E22] text-white px-5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print Invoice / Slip</span>
              </button>
              <button
                onClick={() => setPrintOrder(null)}
                className="px-5 py-2 border rounded-xl text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Session Inactivity Warning Modal */}
      {inactivityWarning && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-fadeIn">
          <div className="bg-[#1C1215] border border-[#DFB982]/50 rounded-3xl p-6 sm:p-8 max-w-md w-full space-y-5 text-center shadow-2xl">
            <div className="w-14 h-14 rounded-2xl bg-amber-500/20 border border-amber-500/40 text-amber-400 flex items-center justify-center mx-auto">
              <Clock className="w-7 h-7 animate-pulse" />
            </div>
            <div>
              <h3 className="font-serif text-xl font-bold text-white">
                Session Inactivity Timeout
              </h3>
              <p className="text-xs text-gray-400 mt-1">
                To protect customer records and payment transactions, this administrator workstation will auto-lock in:
              </p>
              <div className="mt-3 font-mono text-3xl font-extrabold text-[#DFB982]">
                {countdownSeconds}s
              </div>
            </div>
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => handleAdminLogout('SESSION_INACTIVITY_AUTOLOCK')}
                className="flex-1 py-3 border border-red-800 text-red-300 hover:bg-red-950/60 rounded-xl text-xs font-semibold cursor-pointer"
              >
                Lock Session Now
              </button>
              <button
                type="button"
                onClick={() => {
                  setInactivityWarning(false);
                  setCountdownSeconds(60);
                }}
                className="flex-1 bg-[#0F4C4A] hover:bg-[#0A3635] text-white py-3 rounded-xl text-xs font-bold uppercase tracking-wider cursor-pointer shadow-md"
              >
                Keep Active
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sensitive Action Authorization Modal */}
      <AdminSensitiveActionModal
        isOpen={sensitiveModal.isOpen}
        title={sensitiveModal.title}
        description={sensitiveModal.description}
        actionLabel={sensitiveModal.actionLabel}
        isDestructive={sensitiveModal.isDestructive}
        onConfirm={sensitiveModal.onConfirm}
        onCancel={() => setSensitiveModal((prev) => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
