import React, { useState, useEffect } from 'react';
import {
  Plus,
  Search,
  Filter,
  WashingMachine,
  Sparkles,
  Trash2,
  Tag,
  AlertTriangle,
  Upload,
  Layers,
  CheckCircle2,
  TrendingDown,
  DollarSign,
  Award,
  PieChart,
  Pencil,
  ZoomIn,
  ChevronDown
} from 'lucide-react';
import {
  type ClothingItem,
  type ClothingCategory,
  type CreateClothingItemInput,
  type UpdateClothingItemInput,
  type TemperatureUnit,
  type WardrobeEconomics,
  ClothingCategories,
  DEFAULT_MAX_WEARS,
  formatCategoryLabel
} from '@trousseau/shared';
import { ApiClient } from '../api/client.js';
import { ImageLightbox } from './ImageLightbox.js';

interface WardrobeCatalogProps {
  items: ClothingItem[];
  tempUnit?: TemperatureUnit;
  onAddItem: (input: CreateClothingItemInput, file?: File, removeBg?: boolean) => Promise<void>;
  onUpdateItem: (id: string, input: UpdateClothingItemInput, file?: File, removeBg?: boolean) => Promise<void>;
  onDeleteItem: (id: string) => Promise<void>;
  onWashItem: (id: string) => Promise<void>;
  onRefresh: () => Promise<void>;
}

export const WardrobeCatalog: React.FC<WardrobeCatalogProps> = ({
  items,
  tempUnit = 'F',
  onAddItem,
  onUpdateItem,
  onDeleteItem,
  onWashItem
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ClothingItem | null>(null);
  const [showAdvancedFields, setShowAdvancedFields] = useState(false);
  const [activeItemDetail, setActiveItemDetail] = useState<ClothingItem | null>(null);
  const [lightbox, setLightbox] = useState<{ src: string; alt: string } | null>(null);

  // Form states for adding item
  const [name, setName] = useState('');
  const [category, setCategory] = useState<ClothingCategory>('tops');
  const [brand, setBrand] = useState('');
  const [size, setSize] = useState('');
  const [price, setPrice] = useState('');
  const [purchaseDate, setPurchaseDate] = useState('');
  const [colorInput, setColorInput] = useState('#333333');
  const [colors, setColors] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [maxWears, setMaxWears] = useState(DEFAULT_MAX_WEARS['tops']);
  const [rainFriendly, setRainFriendly] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [removeBackground, setRemoveBackground] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionLoading, setActionLoading] = useState<'wash' | 'delete' | null>(null);
  const [feedback, setFeedback] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [itemToDelete, setItemToDelete] = useState<ClothingItem | null>(null);

  // Economics & Declutter state
  const [isEconomicsOpen, setIsEconomicsOpen] = useState(false);
  const [economics, setEconomics] = useState<WardrobeEconomics | null>(null);
  const [isEconomicsLoading, setIsEconomicsLoading] = useState(false);

  useEffect(() => {
    if (feedback) {
      const timer = setTimeout(() => setFeedback(null), 3500);
      return () => clearTimeout(timer);
    }
  }, [feedback]);

  const handleWash = async (item: ClothingItem) => {
    setActionLoading('wash');
    setFeedback(null);
    try {
      await onWashItem(item.id);
      setFeedback({ type: 'success', message: `"${item.name}" marked clean and washed!` });
      setActiveItemDetail(null);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to mark item as washed' });
    } finally {
      setActionLoading(null);
    }
  };

  const confirmDelete = async () => {
    if (!itemToDelete) return;
    setActionLoading('delete');
    setFeedback(null);
    try {
      await onDeleteItem(itemToDelete.id);
      setFeedback({ type: 'success', message: `"${itemToDelete.name}" deleted from wardrobe.` });
      setItemToDelete(null);
      setActiveItemDetail(null);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to delete item' });
    } finally {
      setActionLoading(null);
    }
  };

  const openEconomicsModal = async () => {
    setIsEconomicsOpen(true);
    setIsEconomicsLoading(true);
    try {
      const res = await ApiClient.getWardrobeEconomics();
      setEconomics(res.economics);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err.message || 'Failed to load economics data' });
    } finally {
      setIsEconomicsLoading(false);
    }
  };

  const handleCategoryChange = (cat: ClothingCategory) => {
    setCategory(cat);
    setMaxWears(DEFAULT_MAX_WEARS[cat]);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setSelectedFile(file);
      setPreviewUrl(URL.createObjectURL(file));
    }
  };

  const handleAddTag = () => {
    if (tagInput.trim() && !tags.includes(tagInput.trim())) {
      setTags([...tags, tagInput.trim()]);
      setTagInput('');
    }
  };

  const resetForm = () => {
    setEditingItem(null);
    setName('');
    setCategory('tops');
    setBrand('');
    setSize('');
    setPrice('');
    setPurchaseDate('');
    setColors([]);
    setTags([]);
    setTagInput('');
    setMaxWears(DEFAULT_MAX_WEARS['tops']);
    setRainFriendly(false);
    setSelectedFile(null);
    setPreviewUrl(null);
    setRemoveBackground(false);
  };

  const openAddModal = () => {
    resetForm();
    setShowAdvancedFields(false);
    setIsAddModalOpen(true);
  };

  const openEditModal = (item: ClothingItem) => {
    setEditingItem(item);
    setShowAdvancedFields(true);
    setName(item.name);
    setCategory(item.category);
    setBrand(item.brand || '');
    setSize(item.size || '');
    setPrice(item.price !== null && item.price !== undefined ? String(item.price) : '');
    setPurchaseDate(item.purchaseDate || '');
    setColors(item.colors || []);
    setTags(item.tags || []);
    setTagInput('');
    setMaxWears(item.maxWearsBeforeWash);
    setRainFriendly(Boolean(item.rainFriendly));
    setSelectedFile(null);
    setPreviewUrl(item.imageUrl || item.thumbnailUrl || null);
    setRemoveBackground(false);
    setActiveItemDetail(null);
    setIsAddModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    setIsSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        category,
        brand: brand.trim() || undefined,
        size: size.trim() || undefined,
        colors,
        tags,
        maxWearsBeforeWash: maxWears,
        rainFriendly,
        price: price ? parseFloat(price) : undefined,
        purchaseDate: purchaseDate.trim() || undefined
      };

      if (editingItem) {
        await onUpdateItem(editingItem.id, payload, selectedFile || undefined, removeBackground);
        setFeedback({ type: 'success', message: `"${payload.name}" updated!` });
      } else {
        await onAddItem(payload, selectedFile || undefined, removeBackground);
        setFeedback({ type: 'success', message: `"${payload.name}" added to wardrobe!` });
      }

      resetForm();
      setIsAddModalOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filter items
  const filteredItems = items.filter((item) => {
    if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
    if (selectedStatus === 'clean' && item.status !== 'clean') return false;
    if (selectedStatus === 'needs_wash' && item.status !== 'needs_wash') return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchName = item.name.toLowerCase().includes(q);
      const matchBrand = item.brand?.toLowerCase().includes(q);
      const matchTags = item.tags?.some(t => t.toLowerCase().includes(q));
      if (!matchName && !matchBrand && !matchTags) return false;
    }
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 py-8 space-y-6 relative">
      {/* Toast Feedback Notification */}
      {feedback && (
        <div
          className={`fixed top-20 right-6 z-50 px-4 py-3 rounded-2xl shadow-xl border text-sm flex items-center space-x-2 transition-all ${
            feedback.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950 border-emerald-300 dark:border-emerald-700 text-emerald-800 dark:text-emerald-200'
              : 'bg-red-50 dark:bg-red-950 border-red-300 dark:border-red-700 text-red-800 dark:text-red-200'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 flex-shrink-0" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0" />
          )}
          <span className="font-medium">{feedback.message}</span>
        </div>
      )}

      {/* Top Controls */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold font-serif text-stone-900 dark:text-stone-100">Wardrobe Inventory</h2>
          <p className="text-stone-500 dark:text-stone-400 text-sm mt-0.5">
            {items.length} clothing items cataloged with wear and wash tracking.
          </p>
        </div>

        <div className="flex items-center space-x-3">
          <button
            type="button"
            onClick={openEconomicsModal}
            className="flex items-center justify-center space-x-2 px-4 py-2.5 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-xl text-sm font-medium border border-stone-200 dark:border-stone-700 shadow-sm transition-all"
          >
            <TrendingDown className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Economics & Insights</span>
          </button>

          <button
            onClick={openAddModal}
            className="flex items-center justify-center space-x-2 px-5 py-2.5 bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-950 rounded-xl text-sm font-medium shadow-sm transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Add Clothing Item</span>
          </button>
        </div>
      </div>

      {/* Compact 3-Stat Economics & Closet Health Strip */}
      {items.length > 0 && (() => {
        const totalValue = items.reduce((sum, i) => sum + (i.price ?? 0), 0);
        const pricedWithWears = items.filter((i) => i.costPerWear !== null && i.costPerWear !== undefined);
        const avgCpw =
          pricedWithWears.length > 0
            ? pricedWithWears.reduce((s, i) => s + (i.costPerWear ?? 0), 0) / pricedWithWears.length
            : null;
        const dirtyTotal = items.filter(
          (i) => i.status === 'needs_wash' || i.wearsSinceWash >= i.maxWearsBeforeWash
        ).length;

        return (
          <div
            onClick={openEconomicsModal}
            className="bg-white dark:bg-stone-900 rounded-2xl p-4 border border-stone-200 dark:border-stone-800 hover:border-amber-400 dark:hover:border-amber-600 shadow-xs cursor-pointer transition-all grid grid-cols-3 gap-3 items-center"
          >
            <div>
              <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">Closet Value</span>
              <div className="text-base sm:text-lg font-bold font-mono text-stone-900 dark:text-stone-100">
                {totalValue > 0 ? `$${totalValue.toFixed(0)}` : 'Add prices'}
              </div>
            </div>
            <div>
              <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">Avg Cost / Wear</span>
              <div className="text-base sm:text-lg font-bold font-mono text-emerald-600 dark:text-emerald-400">
                {avgCpw !== null ? `$${avgCpw.toFixed(2)}` : '--'}
              </div>
            </div>
            <div className="text-right">
              <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                {dirtyTotal > 0 ? `${dirtyTotal} Need Wash` : 'All Clean'}
              </span>
              <div className="text-xs font-bold text-amber-700 dark:text-amber-400 mt-0.5">
                View Insights →
              </div>
            </div>
          </div>
        );
      })()}

      {/* Filter Toolbar */}
      <div className="bg-white dark:bg-stone-900 rounded-2xl p-4 border border-stone-200 dark:border-stone-800 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Search bar */}
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3.5 top-3 text-stone-400" />
            <input
              type="text"
              placeholder="Search by item name, brand, or tag..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-900"
            />
          </div>

          {/* Cleanliness Status filter */}
          <div className="flex items-center space-x-2">
            <button
              onClick={() => setSelectedStatus('all')}
              className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                selectedStatus === 'all'
                  ? 'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950'
                  : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
              }`}
            >
              All Status
            </button>
            <button
              onClick={() => setSelectedStatus('clean')}
              className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                selectedStatus === 'clean'
                  ? 'bg-emerald-600 text-white'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100'
              }`}
            >
              Clean Only
            </button>
            <button
              onClick={() => setSelectedStatus('needs_wash')}
              className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                selectedStatus === 'needs_wash'
                  ? 'bg-red-600 text-white'
                  : 'bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300 hover:bg-red-100'
              }`}
            >
              Needs Wash
            </button>
          </div>
        </div>

        {/* Categories Bar */}
        <div className="flex items-center space-x-2 overflow-x-auto pb-1 scrollbar-none">
          <button
            onClick={() => setSelectedCategory('all')}
            className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
              selectedCategory === 'all'
                ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-700 font-bold'
                : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
            }`}
          >
            All Items ({items.length})
          </button>
          {ClothingCategories.map((cat) => {
            const count = items.filter(i => i.category === cat).length;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors ${
                  selectedCategory === cat
                    ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-300 dark:border-amber-700 font-bold'
                    : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 hover:bg-stone-200 dark:hover:bg-stone-700'
                }`}
              >
                {formatCategoryLabel(cat)} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {/* Grid of Items */}
      {filteredItems.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
          {filteredItems.map((item) => {
            const isDirty = item.status === 'needs_wash' || item.wearsSinceWash >= item.maxWearsBeforeWash;
            return (
              <div
                key={item.id}
                onClick={() => setActiveItemDetail(item)}
                className="bg-white dark:bg-stone-900 rounded-2xl p-3 border border-stone-200 dark:border-stone-800 hover:border-amber-400 hover:shadow-md cursor-pointer transition-all flex flex-col justify-between group"
              >
                {/* Photo container */}
                <div
                  onClick={(e) => {
                    const src = item.imageUrl || item.thumbnailUrl;
                    if (src) {
                      e.stopPropagation();
                      setLightbox({ src, alt: item.name });
                    }
                  }}
                  className={`relative w-full aspect-square rounded-xl bg-stone-50 dark:bg-stone-800 border border-stone-100 dark:border-stone-800 overflow-hidden flex items-center justify-center mb-3 ${
                    item.imageUrl || item.thumbnailUrl ? 'cursor-zoom-in' : ''
                  }`}
                >
                  {item.thumbnailUrl || item.imageUrl ? (
                    <img
                      src={item.thumbnailUrl || item.imageUrl || ''}
                      alt={item.name}
                      className="w-full h-full object-contain p-2 group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <div className="text-stone-300 dark:text-stone-600 text-xs font-medium">No Image</div>
                  )}

                  {/* Status Badge overlay */}
                  <div className="absolute top-2 left-2">
                    {isDirty ? (
                      <span className="flex items-center space-x-1 text-[10px] font-bold bg-red-600 text-white px-2 py-0.5 rounded-full shadow-sm">
                        <AlertTriangle className="w-2.5 h-2.5" />
                        <span>Needs Wash</span>
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold bg-emerald-600 text-white px-2 py-0.5 rounded-full shadow-sm">
                        Clean
                      </span>
                    )}
                  </div>

                  {item.hasTransparentBg && (
                    <span className="absolute bottom-2 right-2 text-[9px] bg-stone-900/70 text-white px-1.5 py-0.5 rounded backdrop-blur-sm">
                      Transparent
                    </span>
                  )}
                </div>

                {/* Details */}
                <div>
                  <span className="text-[10px] uppercase font-bold text-stone-400 dark:text-stone-500 tracking-wider">
                    {formatCategoryLabel(item.category)}
                  </span>
                  <h4 className="font-semibold text-stone-900 dark:text-stone-100 text-sm truncate">{item.name}</h4>
                  <div className="flex items-center justify-between text-xs">
                    {item.brand ? (
                      <p className="text-xs text-stone-500 dark:text-stone-400 truncate">{item.brand}</p>
                    ) : <span />}
                    {item.costPerWear !== null && item.costPerWear !== undefined && (
                      <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                        item.costPerWear <= 2
                          ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400'
                          : 'bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-400'
                      }`} title="Cost Per Wear">
                        ${item.costPerWear.toFixed(2)}/w
                      </span>
                    )}
                  </div>

                  {/* Wears counter meter & Quick Actions */}
                  <div className="mt-2 pt-2 border-t border-stone-100 dark:border-stone-800 flex items-center justify-between text-xs">
                    <div>
                      <span className="text-stone-500 dark:text-stone-400 text-[11px]">Wears: </span>
                      <span className={`font-mono font-bold text-xs ${isDirty ? 'text-red-600 dark:text-red-400' : 'text-stone-800 dark:text-stone-200'}`}>
                        {item.wearsSinceWash} / {item.maxWearsBeforeWash}
                      </span>
                    </div>

                    <div className="flex items-center space-x-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => openEditModal(item)}
                        title="Edit Item"
                        className="p-1 text-stone-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/60 rounded-md transition-colors"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      {isDirty && (
                        <button
                          type="button"
                          onClick={() => handleWash(item)}
                          disabled={actionLoading === 'wash'}
                          title="Mark Washed & Clean"
                          className="p-1 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/60 rounded-md transition-colors"
                        >
                          <WashingMachine className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setItemToDelete(item)}
                        title="Delete Item"
                        className="p-1 text-stone-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/60 rounded-md transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white dark:bg-stone-900 rounded-3xl p-12 text-center border border-stone-200 dark:border-stone-800">
          <Layers className="w-10 h-10 text-stone-300 dark:text-stone-600 mx-auto mb-3" />
          <h3 className="font-bold text-stone-800 dark:text-stone-200 font-serif">No clothes match your criteria</h3>
          <p className="text-stone-500 dark:text-stone-400 text-xs mt-1">Try resetting the filters or add a new piece to your wardrobe.</p>
        </div>
      )}

      {/* Item Detail Modal */}
      {activeItemDetail && (
        <div
          onClick={() => setActiveItemDetail(null)}
          className="fixed inset-0 !mt-0 z-50 bg-stone-900/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-stone-900 rounded-3xl max-w-md w-full max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl border border-stone-200 dark:border-stone-800"
          >
            <div className="flex justify-between items-start border-b border-stone-100 dark:border-stone-800 pb-3">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                  {formatCategoryLabel(activeItemDetail.category)}
                </span>
                <h3 className="text-xl font-bold font-serif text-stone-900 dark:text-stone-100">{activeItemDetail.name}</h3>
                {activeItemDetail.brand && <p className="text-xs text-stone-500 dark:text-stone-400">{activeItemDetail.brand}</p>}
              </div>
              <button
                onClick={() => setActiveItemDetail(null)}
                className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 font-bold"
              >
                ✕
              </button>
            </div>

            {/* Image Preview (click to enlarge) */}
            <div
              onClick={() => {
                const src = activeItemDetail.imageUrl || activeItemDetail.thumbnailUrl;
                if (src) setLightbox({ src, alt: activeItemDetail.name });
              }}
              className={`relative w-full h-56 rounded-2xl bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 overflow-hidden flex items-center justify-center ${
                activeItemDetail.imageUrl || activeItemDetail.thumbnailUrl ? 'cursor-zoom-in group' : ''
              }`}
            >
              {activeItemDetail.imageUrl || activeItemDetail.thumbnailUrl ? (
                <>
                  <img
                    src={activeItemDetail.imageUrl || activeItemDetail.thumbnailUrl || ''}
                    alt={activeItemDetail.name}
                    className="w-full h-full object-contain p-2 group-hover:scale-105 transition-transform"
                  />
                  <span className="absolute bottom-2 right-2 flex items-center space-x-1 text-[10px] font-medium bg-stone-900/75 text-white px-2 py-1 rounded-full backdrop-blur-xs">
                    <ZoomIn className="w-3 h-3" />
                    <span>Click to enlarge</span>
                  </span>
                </>
              ) : (
                <div className="text-stone-300 dark:text-stone-500 text-sm">No photo available</div>
              )}
            </div>

            {/* Stats */}
            <div className="grid grid-cols-2 gap-3 text-xs bg-stone-50 dark:bg-stone-800/60 p-4 rounded-2xl border border-stone-200 dark:border-stone-700">
              <div>
                <span className="text-stone-500 dark:text-stone-400">Wears Since Wash:</span>
                <div className="font-mono font-bold text-sm text-stone-900 dark:text-stone-100">
                  {activeItemDetail.wearsSinceWash} / {activeItemDetail.maxWearsBeforeWash}
                </div>
              </div>
              <div>
                <span className="text-stone-500 dark:text-stone-400">Lifetime Wears:</span>
                <div className="font-mono font-bold text-sm text-stone-900 dark:text-stone-100">
                  {activeItemDetail.totalLifetimeWears}
                </div>
              </div>
              <div>
                <span className="text-stone-500 dark:text-stone-400">Total Washes:</span>
                <div className="font-mono font-bold text-sm text-stone-900 dark:text-stone-100">
                  {activeItemDetail.totalWashes}
                </div>
              </div>
              <div>
                <span className="text-stone-500 dark:text-stone-400">Rain Friendly:</span>
                <div className="font-semibold text-stone-900 dark:text-stone-100">
                  {activeItemDetail.rainFriendly ? 'Yes ☔' : 'No'}
                </div>
              </div>
              {activeItemDetail.price !== null && activeItemDetail.price !== undefined && (
                <div>
                  <span className="text-stone-500 dark:text-stone-400">Purchase Price:</span>
                  <div className="font-mono font-bold text-sm text-stone-900 dark:text-stone-100">
                    ${activeItemDetail.price.toFixed(2)}
                  </div>
                </div>
              )}
              {activeItemDetail.costPerWear !== null && activeItemDetail.costPerWear !== undefined && (
                <div>
                  <span className="text-stone-500 dark:text-stone-400">Cost Per Wear:</span>
                  <div className="font-mono font-bold text-sm text-emerald-600 dark:text-emerald-400">
                    ${activeItemDetail.costPerWear.toFixed(2)} / wear
                  </div>
                </div>
              )}
            </div>

            {/* Actions */}
            <div className="flex space-x-2 pt-2">
              <button
                type="button"
                onClick={() => openEditModal(activeItemDetail)}
                disabled={actionLoading !== null}
                className="px-4 py-2.5 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-800 dark:text-stone-200 rounded-xl text-xs font-semibold flex items-center justify-center space-x-1.5 border border-stone-200 dark:border-stone-700 transition-colors"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>

              <button
                type="button"
                onClick={() => handleWash(activeItemDetail)}
                disabled={actionLoading !== null}
                className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-semibold flex items-center justify-center space-x-1 shadow-sm transition-colors"
              >
                <WashingMachine className="w-4 h-4" />
                <span>{actionLoading === 'wash' ? 'Updating...' : 'Mark Clean / Washed'}</span>
              </button>

              <button
                type="button"
                onClick={() => setItemToDelete(activeItemDetail)}
                disabled={actionLoading !== null}
                className="p-2.5 text-stone-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 border border-stone-200 dark:border-stone-700 rounded-xl transition-colors disabled:opacity-50"
                title="Delete Item"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {itemToDelete && (
        <div
          onClick={() => setItemToDelete(null)}
          className="fixed inset-0 !mt-0 z-50 bg-stone-900/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-stone-900 rounded-3xl max-w-sm w-full p-6 space-y-4 shadow-2xl border border-stone-200 dark:border-stone-800 text-center"
          >
            <div className="w-12 h-12 rounded-full bg-red-100 dark:bg-red-950/60 text-red-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-stone-900 dark:text-stone-100">Delete Item?</h3>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-1">
                Are you sure you want to delete <span className="font-semibold text-stone-800 dark:text-stone-200">"{itemToDelete.name}"</span>? This action cannot be undone.
              </p>
            </div>
            <div className="flex space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setItemToDelete(null)}
                disabled={actionLoading === 'delete'}
                className="flex-1 py-2.5 bg-stone-100 hover:bg-stone-200 dark:bg-stone-800 dark:hover:bg-stone-700 text-stone-700 dark:text-stone-300 rounded-xl text-xs font-semibold transition-colors disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                disabled={actionLoading === 'delete'}
                className="flex-1 py-2.5 bg-red-600 hover:bg-red-700 text-white rounded-xl text-xs font-semibold transition-colors shadow-sm disabled:opacity-50 flex items-center justify-center space-x-1"
              >
                {actionLoading === 'delete' ? (
                  <span>Deleting...</span>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>Delete</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Item Modal */}
      {isAddModalOpen && (
        <div
          onClick={() => {
            setIsAddModalOpen(false);
            resetForm();
          }}
          className="fixed inset-0 !mt-0 z-50 bg-stone-900/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-stone-900 rounded-3xl max-w-lg w-full p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto border border-stone-200 dark:border-stone-800"
          >
            <div className="flex justify-between items-center border-b border-stone-100 dark:border-stone-800 pb-3">
              <h3 className="text-xl font-bold font-serif text-stone-900 dark:text-stone-100">
                {editingItem ? 'Edit Clothing Item' : 'Add Clothing Item'}
              </h3>
              <button
                onClick={() => {
                  setIsAddModalOpen(false);
                  resetForm();
                }}
                className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Photo Upload with Local Background Removal Option */}
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Item Photo
                </label>
                <div className="border-2 border-dashed border-stone-300 dark:border-stone-700 hover:border-amber-500 rounded-2xl p-4 text-center cursor-pointer transition-colors relative">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileChange}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                  />
                  {previewUrl ? (
                    <div className="h-32 flex items-center justify-center">
                      <img src={previewUrl} alt="Preview" className="h-full object-contain" />
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <Upload className="w-7 h-7 text-stone-400 mx-auto" />
                      <div className="text-xs font-medium text-stone-700 dark:text-stone-300">Click or drag photo here</div>
                      <div className="text-[10px] text-stone-400">JPG, PNG, WebP</div>
                    </div>
                  )}
                </div>

                {/* Local Background Removal Toggle */}
                <div className="mt-2.5 flex items-center justify-between p-2.5 bg-amber-50/70 dark:bg-amber-950/30 rounded-xl border border-amber-200 dark:border-amber-800">
                  <div className="flex items-center space-x-2">
                    <Sparkles className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <div>
                      <div className="text-xs font-bold text-amber-950 dark:text-amber-200">Remove Background (Local AI)</div>
                      <div className="text-[10px] text-amber-800 dark:text-amber-300">100% private, processed directly on your host</div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={removeBackground}
                    onChange={(e) => setRemoveBackground(e.target.checked)}
                    className="w-4 h-4 rounded text-amber-600 focus:ring-amber-500"
                  />
                </div>
              </div>

              {/* Name & Category */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">Item Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Oxford Cotton Shirt"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">Category *</label>
                  <select
                    value={category}
                    onChange={(e) => handleCategoryChange(e.target.value as ClothingCategory)}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-stone-900/10 focus:border-stone-900"
                  >
                    {ClothingCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {formatCategoryLabel(cat)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Progressive Disclosure Toggle for Optional Details */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowAdvancedFields((prev) => !prev)}
                  className="w-full flex items-center justify-between px-3.5 py-2.5 bg-stone-50 dark:bg-stone-800/70 hover:bg-stone-100 dark:hover:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-xs font-semibold text-stone-700 dark:text-stone-300 transition-colors"
                >
                  <span>
                    {showAdvancedFields
                      ? 'Hide Optional Details'
                      : 'More Details (Optional: Brand, Size, Price / CPW, Wash Limit, Tags)'}
                  </span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${showAdvancedFields ? 'rotate-180' : ''}`} />
                </button>
              </div>

              {showAdvancedFields && (
                <div className="space-y-4 pt-1">
              {/* Brand & Size */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">Brand</label>
                  <input
                    type="text"
                    placeholder="e.g. Uniqlo, Levi's"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm text-stone-900 dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">Size</label>
                  <input
                    type="text"
                    placeholder="e.g. M, 32/30, 10.5"
                    value={size}
                    onChange={(e) => setSize(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm text-stone-900 dark:text-stone-100"
                  />
                </div>
              </div>

              {/* Purchase Details & Cost-Per-Wear Tracking */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Purchase Price ($) <span className="text-stone-400 font-normal">(optional)</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="e.g. 65.00"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm font-mono text-stone-900 dark:text-stone-100"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                    Purchase Date <span className="text-stone-400 font-normal">(optional)</span>
                  </label>
                  <input
                    type="date"
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    className="w-full px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm text-stone-900 dark:text-stone-100"
                  />
                </div>
              </div>

              {/* Wash Limit Threshold */}
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">
                  Wears Before Wash (Automatic laundry trigger)
                </label>
                <div className="flex items-center space-x-3">
                  <input
                    type="number"
                    min="1"
                    max="50"
                    value={maxWears}
                    onChange={(e) => setMaxWears(Number(e.target.value))}
                    className="w-24 px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm font-mono text-stone-900 dark:text-stone-100"
                  />
                  <span className="text-xs text-stone-500 dark:text-stone-400">
                    Category default for {formatCategoryLabel(category)}: {DEFAULT_MAX_WEARS[category]} wears
                  </span>
                </div>
              </div>

              {/* Rain Friendly */}
              <div className="flex items-center space-x-2">
                <input
                  type="checkbox"
                  id="rainFriendly"
                  checked={rainFriendly}
                  onChange={(e) => setRainFriendly(e.target.checked)}
                  className="w-4 h-4 rounded text-stone-900 focus:ring-stone-900"
                />
                <label htmlFor="rainFriendly" className="text-xs font-medium text-stone-700 dark:text-stone-300">
                  Rain Friendly (water-resistant footwear/jacket)
                </label>
              </div>

              {/* Tags */}
              <div>
                <label className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1">Custom Tags</label>
                <div className="flex space-x-2">
                  <input
                    type="text"
                    placeholder="e.g. linen, casual, office"
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleAddTag(); }}}
                    className="flex-1 px-3 py-2 bg-stone-50 dark:bg-stone-800 border border-stone-200 dark:border-stone-700 rounded-xl text-sm text-stone-900 dark:text-stone-100"
                  />
                  <button
                    type="button"
                    onClick={handleAddTag}
                    className="px-3 py-2 bg-stone-200 dark:bg-stone-700 hover:bg-stone-300 text-stone-800 dark:text-stone-200 rounded-xl text-xs font-semibold"
                  >
                    Add
                  </button>
                </div>
                {tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {tags.map((t) => (
                      <span key={t} className="text-xs bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 px-2 py-0.5 rounded-full flex items-center space-x-1 border border-stone-200 dark:border-stone-700">
                        <span>#{t}</span>
                        <button type="button" onClick={() => setTags(tags.filter(x => x !== t))} className="text-stone-400 hover:text-stone-700">✕</button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
                </div>
              )}

              {/* Buttons */}
              <div className="flex justify-end space-x-3 pt-4 border-t border-stone-100 dark:border-stone-800">
                <button
                  type="button"
                  onClick={() => {
                    setIsAddModalOpen(false);
                    resetForm();
                  }}
                  className="px-4 py-2 text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 rounded-xl text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-6 py-2 bg-stone-900 dark:bg-stone-100 hover:bg-stone-800 dark:hover:bg-white text-white dark:text-stone-950 rounded-xl text-sm font-medium disabled:opacity-50"
                >
                  {isSubmitting
                    ? 'Saving...'
                    : editingItem
                    ? 'Save Changes'
                    : 'Save Clothing Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Wardrobe Economics & Declutter Radar Modal */}
      {isEconomicsOpen && (
        <div
          onClick={() => setIsEconomicsOpen(false)}
          className="fixed inset-0 !mt-0 z-50 bg-stone-900/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-stone-900 rounded-3xl max-w-2xl w-full p-6 space-y-6 shadow-2xl max-h-[90vh] overflow-y-auto border border-stone-200 dark:border-stone-800 animate-in fade-in duration-200"
          >
            <div className="flex justify-between items-center border-b border-stone-100 dark:border-stone-800 pb-3">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
                  <TrendingDown className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-xl font-bold font-serif text-stone-900 dark:text-stone-100">Wardrobe Economics & Insights</h3>
                  <p className="text-xs text-stone-500 dark:text-stone-400">Cost-per-wear value metrics, declutter radar, and closet palette</p>
                </div>
              </div>
              <button
                onClick={() => setIsEconomicsOpen(false)}
                className="text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 font-bold p-1"
              >
                ✕
              </button>
            </div>

            {isEconomicsLoading ? (
              <div className="py-12 flex flex-col items-center justify-center space-y-3">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-stone-900 dark:border-stone-100" />
                <span className="text-xs text-stone-500">Calculating wardrobe value metrics...</span>
              </div>
            ) : economics ? (
              <div className="space-y-6">
                {/* 1. Top KPI Summary */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="p-4 bg-stone-50 dark:bg-stone-800/60 rounded-2xl border border-stone-200 dark:border-stone-700">
                    <span className="text-xs font-semibold text-stone-500 dark:text-stone-400">Total Closet Value</span>
                    <div className="text-2xl font-bold font-mono text-stone-900 dark:text-stone-100 mt-1">
                      ${economics.totalInvestment.toFixed(2)}
                    </div>
                    <span className="text-[10px] text-stone-400">{economics.totalItemsWithPrice} priced items cataloged</span>
                  </div>

                  <div className="p-4 bg-emerald-50/60 dark:bg-emerald-950/30 rounded-2xl border border-emerald-200 dark:border-emerald-800">
                    <span className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">Avg Cost-Per-Wear</span>
                    <div className="text-2xl font-bold font-mono text-emerald-700 dark:text-emerald-400 mt-1">
                      {economics.averageCostPerWear !== null ? `$${economics.averageCostPerWear.toFixed(2)}` : '--'}
                    </div>
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400">Average cost per documented wear</span>
                  </div>

                  <div className="p-4 bg-amber-50/60 dark:bg-amber-950/30 rounded-2xl border border-amber-200 dark:border-amber-800">
                    <span className="text-xs font-semibold text-amber-800 dark:text-amber-300">Declutter Candidates</span>
                    <div className="text-2xl font-bold font-mono text-amber-700 dark:text-amber-400 mt-1">
                      {economics.declutterCandidates.length}
                    </div>
                    <span className="text-[10px] text-amber-700 dark:text-amber-400">Underutilized or unworn items</span>
                  </div>
                </div>

                {/* 2. Color Distribution Bar */}
                {economics.colorDistribution.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center space-x-1 text-xs font-bold text-stone-800 dark:text-stone-200">
                      <PieChart className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      <span>Closet Color Palette Distribution</span>
                    </div>
                    <div className="h-6 w-full rounded-xl overflow-hidden flex border border-stone-200 dark:border-stone-700">
                      {economics.colorDistribution.map((c, idx) => (
                        <div
                          key={idx}
                          style={{ width: `${Math.max(c.percentage, 5)}%`, backgroundColor: c.color }}
                          title={`${c.color}: ${c.percentage}% (${c.count} items)`}
                          className="h-full relative group cursor-pointer transition-all hover:opacity-80"
                        />
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      {economics.colorDistribution.map((c, idx) => (
                        <span key={idx} className="flex items-center space-x-1 text-[11px] text-stone-600 dark:text-stone-300 bg-stone-100 dark:bg-stone-800 px-2 py-0.5 rounded-full border border-stone-200 dark:border-stone-700">
                          <span className="w-2.5 h-2.5 rounded-full border border-black/10 inline-block" style={{ backgroundColor: c.color }} />
                          <span className="font-mono">{c.percentage}%</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* 3. Value Champions */}
                <div className="space-y-2">
                  <div className="flex items-center space-x-1.5 text-xs font-bold text-stone-800 dark:text-stone-200">
                    <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Value Champions (Lowest Cost-Per-Wear)</span>
                  </div>
                  {economics.valueChampions.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {economics.valueChampions.map((item) => (
                        <div key={item.id} className="p-3 bg-stone-50 dark:bg-stone-800/60 rounded-xl border border-stone-200 dark:border-stone-700 flex items-center justify-between">
                          <div className="flex items-center space-x-2 min-w-0">
                            {item.thumbnailUrl || item.imageUrl ? (
                              <img src={item.thumbnailUrl || item.imageUrl || ''} alt={item.name} className="w-9 h-9 object-contain rounded bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700" />
                            ) : (
                              <div className="w-9 h-9 rounded bg-stone-200 dark:bg-stone-700 text-[10px] flex items-center justify-center">👔</div>
                            )}
                            <div className="min-w-0">
                              <h5 className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">{item.name}</h5>
                              <span className="text-[10px] text-stone-500">{item.totalLifetimeWears} lifetime wears</span>
                            </div>
                          </div>
                          <div className="text-right flex-shrink-0 ml-2">
                            <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400">
                              ${item.costPerWear?.toFixed(2)}
                            </span>
                            <div className="text-[9px] text-stone-400">cost / wear</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-stone-400 italic">No priced items with recorded wears yet.</p>
                  )}
                </div>

                {/* 4. Declutter Radar */}
                <div className="space-y-2">
                  <div className="flex items-center space-x-1.5 text-xs font-bold text-amber-800 dark:text-amber-400">
                    <AlertTriangle className="w-4 h-4 text-amber-600" />
                    <span>Declutter & Underutilized Radar</span>
                  </div>
                  {economics.declutterCandidates.length > 0 ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {economics.declutterCandidates.map((item) => (
                        <div key={item.id} className="p-3 bg-stone-50 dark:bg-stone-800/60 rounded-xl border border-stone-200 dark:border-stone-700 flex items-center justify-between">
                          <div className="flex items-center space-x-2 min-w-0">
                            {item.thumbnailUrl || item.imageUrl ? (
                              <img src={item.thumbnailUrl || item.imageUrl || ''} alt={item.name} className="w-9 h-9 object-contain rounded bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-700" />
                            ) : (
                              <div className="w-9 h-9 rounded bg-stone-200 dark:bg-stone-700 text-[10px] flex items-center justify-center">👔</div>
                            )}
                            <div className="min-w-0">
                              <h5 className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">{item.name}</h5>
                              <span className="text-[10px] text-amber-700 dark:text-amber-400 font-medium">
                                {item.totalLifetimeWears === 0 ? 'Never worn' : `Last worn: ${item.lastWornAt ? item.lastWornAt.split('T')[0] : 'Long ago'}`}
                              </span>
                            </div>
                          </div>
                          <span className="text-[10px] uppercase font-bold text-stone-400 bg-stone-200/60 dark:bg-stone-700/60 px-1.5 py-0.5 rounded">
                            {formatCategoryLabel(item.category)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-stone-400 italic">Your entire wardrobe is actively rotated!</p>
                  )}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      )}

      <ImageLightbox
        src={lightbox?.src || null}
        alt={lightbox?.alt}
        onClose={() => setLightbox(null)}
      />
    </div>
  );
};
