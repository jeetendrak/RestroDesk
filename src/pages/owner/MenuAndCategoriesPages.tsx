import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  FolderKanban,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react';
import {
  FoodTypeBadge,
  FoodTypeDot,
  resolveExplicitFoodType,
} from '../../components/common/FoodTypeBadge';
import { DashboardLayout } from '../../components/layout/DashboardLayout';
import {
  Button,
  Card,
  ConfirmDialog,
  DishImage,
  EmptyState,
  Input,
  Modal,
  Select,
  SkeletonRows,
} from '../../components/common/UiPrimitives';
import { useRestaurant } from '../../contexts/RestaurantContext';
import { useToast } from '../../contexts/ToastContext';
import { formatCurrency } from '../../lib/utils/currency';
import { formatReadableFirebaseError } from '../../lib/firebase/errors';
import { generateRandomToken } from '../../lib/validation/schemas';
import {
  classifyMenuItemFoodType,
  deleteCategory,
  deleteMenuItem,
  listCategories,
  listMenuItems,
  saveCategory,
  saveMenuItem,
  toggleMenuItemAvailability,
} from '../../services/menuService';
import { SAMPLE_FOOD_IMAGES, seedSampleMenuForRestaurant } from '../../services/seedService';
import type { FoodType, MenuAddon, MenuCategory, MenuItem, MenuVariant } from '../../types';

export function CategoriesPage() {
  const { activeRestaurant } = useRestaurant();
  const { showToast } = useToast();
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MenuCategory | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MenuCategory | null>(null);

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sortOrder, setSortOrder] = useState(1);
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (!activeRestaurant) return;
    setLoading(true);
    try {
      setCategories(await listCategories(activeRestaurant.id));
    } catch (err) {
      showToast('Failed to load categories', 'error', formatReadableFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [activeRestaurant?.id]);

  const openNew = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setSortOrder(categories.length + 1);
    setIsActive(true);
    setModalOpen(true);
  };

  const openEdit = (cat: MenuCategory) => {
    setEditing(cat);
    setName(cat.name);
    setDescription(cat.description || '');
    setSortOrder(cat.sortOrder);
    setIsActive(cat.isActive);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRestaurant || !name.trim()) return;
    setSaving(true);
    try {
      await saveCategory(
        activeRestaurant.id,
        {
          name: name.trim(),
          description: description.trim(),
          sortOrder: Number(sortOrder) || 0,
          isActive,
        },
        editing?.id,
      );
      showToast(editing ? 'Category updated' : 'Category created', 'success');
      setModalOpen(false);
      await load();
    } catch (err) {
      showToast('Failed to save category', 'error', formatReadableFirebaseError(err));
    } finally {
      setSaving(false);
    }
  };

  const moveCategory = async (index: number, dir: -1 | 1) => {
    if (!activeRestaurant) return;
    const swapIdx = index + dir;
    if (swapIdx < 0 || swapIdx >= categories.length) return;
    const a = categories[index];
    const b = categories[swapIdx];
    try {
      await Promise.all([
        saveCategory(
          activeRestaurant.id,
          { name: a.name, description: a.description, sortOrder: b.sortOrder, isActive: a.isActive },
          a.id,
        ),
        saveCategory(
          activeRestaurant.id,
          { name: b.name, description: b.description, sortOrder: a.sortOrder, isActive: b.isActive },
          b.id,
        ),
      ]);
      await load();
    } catch (err) {
      showToast('Reorder failed', 'error', formatReadableFirebaseError(err));
    }
  };

  const toggleActive = async (cat: MenuCategory) => {
    if (!activeRestaurant) return;
    try {
      await saveCategory(
        activeRestaurant.id,
        { name: cat.name, description: cat.description, sortOrder: cat.sortOrder, isActive: !cat.isActive },
        cat.id,
      );
      await load();
    } catch (err) {
      showToast('Update failed', 'error', formatReadableFirebaseError(err));
    }
  };

  const handleDelete = async () => {
    if (!activeRestaurant || !deleteTarget) return;
    try {
      await deleteCategory(activeRestaurant.id, deleteTarget.id);
      showToast('Category deleted', 'success');
      setDeleteTarget(null);
      await load();
    } catch (err) {
      showToast('Delete failed', 'error', formatReadableFirebaseError(err));
    }
  };

  return (
    <DashboardLayout
      title="Categories"
      actions={
        <Button onClick={openNew} size="sm">
          <Plus className="h-4 w-4" />
          Add Category
        </Button>
      }
    >
      {loading ? (
        <SkeletonRows count={4} />
      ) : categories.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="h-6 w-6" />}
          title="No menu categories yet"
          description="Group dishes into Starters, Main Course, Breads, Desserts, and Beverages so guests navigate easily."
          action={<Button onClick={openNew}>Create First Category</Button>}
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="divide-y divide-stone-100">
            {categories.map((cat, idx) => (
              <div
                key={cat.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 py-4 hover:bg-stone-50/70"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-xs text-stone-400">#{cat.sortOrder}</span>
                    <p className="font-medium text-stone-900">{cat.name}</p>
                    <span
                      className={`text-xs font-medium ${
                        cat.isActive ? 'text-emerald-700' : 'text-stone-400'
                      }`}
                    >
                      {cat.isActive ? 'Active' : 'Hidden'}
                    </span>
                  </div>
                  {cat.description && (
                    <p className="mt-1 text-xs text-stone-500">{cat.description}</p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void moveCategory(idx, -1)}
                    disabled={idx === 0}
                    aria-label="Move up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void moveCategory(idx, 1)}
                    disabled={idx === categories.length - 1}
                    aria-label="Move down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => void toggleActive(cat)}>
                    {cat.isActive ? 'Disable' : 'Enable'}
                  </Button>
                  <Button type="button" variant="ghost" size="sm" onClick={() => openEdit(cat)}>
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setDeleteTarget(cat)}
                    className="text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Category' : 'Add Menu Category'}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <Input
            label="Category name"
            required
            placeholder="e.g. Starters"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Input
            label="Description (optional)"
            placeholder="Small plates and appetizers"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
          <Input
            label="Display Order"
            type="number"
            min={0}
            value={sortOrder}
            onChange={(e) => setSortOrder(Number(e.target.value))}
          />
          <label className="flex items-center gap-2.5 text-sm text-stone-700 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="h-4 w-4 accent-[#131D18]"
            />
            Visible on customer QR menu
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Category'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title="Delete category?"
        message={`Are you sure you want to delete "${deleteTarget?.name}"? Dishes assigned to this category will need reassignment.`}
        confirmLabel="Delete"
      />
    </DashboardLayout>
  );
}

export function MenuPage() {
  const { activeRestaurant } = useRestaurant();
  const { showToast } = useToast();
  const [categories, setCategories] = useState<MenuCategory[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [foodTypeFilter, setFoodTypeFilter] = useState<'all' | FoodType | 'unclassified'>('all');
  const [seeding, setSeeding] = useState(false);
  const [classifyingId, setClassifyingId] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MenuItem | null>(null);

  // Form states
  const [categoryId, setCategoryId] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState(250);
  const [imageUrl, setImageUrl] = useState('');
  const [foodType, setFoodType] = useState<FoodType | ''>('');
  const [foodTypeError, setFoodTypeError] = useState('');
  const [isAvailable, setIsAvailable] = useState(true);
  const [isBestseller, setIsBestseller] = useState(false);
  const [isRecommended, setIsRecommended] = useState(false);
  const [prepTimeMins, setPrepTimeMins] = useState(15);
  const [variants, setVariants] = useState<MenuVariant[]>([]);
  const [addons, setAddons] = useState<MenuAddon[]>([]);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    if (!activeRestaurant) return;
    setLoading(true);
    try {
      const [cats, menuList] = await Promise.all([
        listCategories(activeRestaurant.id),
        listMenuItems(activeRestaurant.id),
      ]);
      setCategories(cats);
      setItems(menuList);
    } catch (err) {
      showToast('Failed to load menu', 'error', formatReadableFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, [activeRestaurant?.id]);

  const openNew = () => {
    setEditing(null);
    setCategoryId(categories[0]?.id || '');
    setName('');
    setDescription('');
    setPrice(250);
    setImageUrl(SAMPLE_FOOD_IMAGES.tikka);
    setFoodType('');
    setFoodTypeError('');
    setIsAvailable(true);
    setIsBestseller(false);
    setIsRecommended(false);
    setPrepTimeMins(15);
    setVariants([]);
    setAddons([]);
    setModalOpen(true);
  };

  const openEdit = (item: MenuItem) => {
    setEditing(item);
    setCategoryId(item.categoryId);
    setName(item.name);
    setDescription(item.description);
    setPrice(item.price);
    setImageUrl(item.imageUrl);
    setFoodType(resolveExplicitFoodType(item.foodType) ?? '');
    setFoodTypeError('');
    setIsAvailable(item.isAvailable);
    setIsBestseller(item.isBestseller);
    setIsRecommended(item.isRecommended);
    setPrepTimeMins(item.prepTimeMins);
    setVariants(item.variants || []);
    setAddons(item.addons || []);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRestaurant || !categoryId || !name.trim()) return;
    if (foodType !== 'veg' && foodType !== 'nonVeg') {
      setFoodTypeError('Please select Vegetarian or Non-Vegetarian before saving.');
      return;
    }
    setFoodTypeError('');
    setSaving(true);
    try {
      await saveMenuItem(
        activeRestaurant.id,
        {
          categoryId,
          name: name.trim(),
          description: description.trim(),
          price: Number(price) || 0,
          imageUrl: imageUrl.trim(),
          foodType,
          isVeg: foodType === 'veg',
          isAvailable,
          isBestseller,
          isRecommended,
          prepTimeMins: Number(prepTimeMins) || 15,
          variants: variants.filter((v) => v.name.trim()),
          addons: addons.filter((a) => a.name.trim()),
        },
        editing?.id,
      );
      showToast(editing ? 'Dish updated' : 'Dish added to menu', 'success');
      setModalOpen(false);
      await load();
    } catch (err) {
      showToast('Failed to save item', 'error', formatReadableFirebaseError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleAvailable = async (item: MenuItem) => {
    if (!activeRestaurant) return;
    try {
      await toggleMenuItemAvailability(activeRestaurant.id, item.id, !item.isAvailable);
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, isAvailable: !item.isAvailable } : i)),
      );
    } catch (err) {
      showToast('Update failed', 'error', formatReadableFirebaseError(err));
    }
  };

  const handleDelete = async () => {
    if (!activeRestaurant || !deleteTarget) return;
    try {
      await deleteMenuItem(activeRestaurant.id, deleteTarget.id);
      showToast('Dish deleted', 'success');
      setDeleteTarget(null);
      await load();
    } catch (err) {
      showToast('Delete failed', 'error', formatReadableFirebaseError(err));
    }
  };

  const handleSeed = async () => {
    if (!activeRestaurant) return;
    setSeeding(true);
    try {
      await seedSampleMenuForRestaurant(activeRestaurant.id);
      await load();
      showToast('Sample menu loaded', 'success');
    } catch (err) {
      showToast('Seeding failed', 'error', formatReadableFirebaseError(err));
    } finally {
      setSeeding(false);
    }
  };

  const handleQuickClassify = async (item: MenuItem, nextFoodType: FoodType) => {
    if (!activeRestaurant) return;
    setClassifyingId(item.id);
    try {
      await classifyMenuItemFoodType(activeRestaurant.id, item.id, nextFoodType);
      setItems((prev) =>
        prev.map((i) =>
          i.id === item.id
            ? { ...i, foodType: nextFoodType, isVeg: nextFoodType === 'veg' }
            : i,
        ),
      );
      showToast(
        `${item.name} classified as ${nextFoodType === 'veg' ? 'Vegetarian' : 'Non-Vegetarian'}`,
        'success',
      );
    } catch (err) {
      showToast('Classification failed', 'error', formatReadableFirebaseError(err));
    } finally {
      setClassifyingId(null);
    }
  };

  const categoryMap = useMemo(
    () => new Map(categories.map((c) => [c.id, c.name])),
    [categories],
  );

  const foodTypeCounts = useMemo(() => {
    let veg = 0;
    let nonVeg = 0;
    let unclassified = 0;
    for (const item of items) {
      const explicit = resolveExplicitFoodType(item.foodType);
      if (explicit === 'veg') veg += 1;
      else if (explicit === 'nonVeg') nonVeg += 1;
      else unclassified += 1;
    }
    return { veg, nonVeg, unclassified };
  }, [items]);

  const unclassifiedItems = useMemo(
    () => items.filter((i) => resolveExplicitFoodType(i.foodType) === null),
    [items],
  );

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (catFilter !== 'all' && item.categoryId !== catFilter) return false;
      const explicit = resolveExplicitFoodType(item.foodType);
      if (foodTypeFilter === 'veg' && explicit !== 'veg') return false;
      if (foodTypeFilter === 'nonVeg' && explicit !== 'nonVeg') return false;
      if (foodTypeFilter === 'unclassified' && explicit !== null) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [items, catFilter, foodTypeFilter, search]);

  const currency = activeRestaurant?.currency || 'INR';

  return (
    <DashboardLayout
      title="Menu Management"
      actions={
        <div className="flex items-center gap-2">
          {items.length === 0 && (
            <Button variant="outline" size="sm" onClick={() => void handleSeed()} disabled={seeding}>
              <Sparkles className="h-3.5 w-3.5" />
              {seeding ? 'Seeding...' : 'Load Sample Menu'}
            </Button>
          )}
          <Button size="sm" onClick={openNew} disabled={categories.length === 0}>
            <Plus className="h-4 w-4" />
            Add Dish
          </Button>
        </div>
      }
    >
      {/* Controlled Legacy Classification Banner */}
      {!loading && unclassifiedItems.length > 0 && (
        <Card className="mb-5 border-amber-300 bg-amber-50/75 p-4">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div>
                  <h2 className="text-sm font-semibold text-amber-950">
                    {unclassifiedItems.length} existing menu{' '}
                    {unclassifiedItems.length === 1 ? 'item needs' : 'items need'} Veg / Non-Veg classification
                  </h2>
                  <p className="mt-0.5 text-xs text-amber-900/90 leading-relaxed">
                    Existing items without an explicit food type are never guessed automatically and remain hidden from Veg / Non-Veg filters until classified below.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setFoodTypeFilter('unclassified')}
              >
                Show Unclassified ({unclassifiedItems.length})
              </Button>
            </div>

            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {unclassifiedItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-amber-200 bg-white px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-stone-900">{item.name}</p>
                    <p className="truncate text-[11px] text-stone-500">
                      {categoryMap.get(item.categoryId) || 'Menu'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={classifyingId === item.id}
                      onClick={() => void handleQuickClassify(item, 'veg')}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50"
                    >
                      <FoodTypeDot foodType="veg" size="sm" />
                      Veg
                    </button>
                    <button
                      type="button"
                      disabled={classifyingId === item.id}
                      onClick={() => void handleQuickClassify(item, 'nonVeg')}
                      className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-2 py-1 text-[11px] font-semibold text-red-800 hover:bg-red-100 disabled:opacity-50"
                    >
                      <FoodTypeDot foodType="nonVeg" size="sm" />
                      Non-Veg
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Card>
      )}

      {/* Filters */}
      <div className="mb-5 space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-stone-400" />
            <input
              type="text"
              placeholder="Search dishes by name or ingredient..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-stone-300 bg-white py-2.5 pl-10 pr-4 text-sm focus:border-[#A87C28] focus:outline-none"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="rounded-xl border border-stone-300 bg-white px-3.5 py-2.5 text-sm focus:border-[#A87C28] focus:outline-none"
          >
            <option value="all">All Categories ({items.length})</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setFoodTypeFilter('all')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              foodTypeFilter === 'all'
                ? 'border-[#131D18] bg-[#131D18] text-white'
                : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
            }`}
          >
            All Items ({items.length})
          </button>
          <button
            type="button"
            onClick={() => setFoodTypeFilter('veg')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              foodTypeFilter === 'veg'
                ? 'border-emerald-700 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-600/30'
                : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
            }`}
          >
            <FoodTypeDot foodType="veg" size="sm" />
            Vegetarian ({foodTypeCounts.veg})
          </button>
          <button
            type="button"
            onClick={() => setFoodTypeFilter('nonVeg')}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              foodTypeFilter === 'nonVeg'
                ? 'border-red-700 bg-red-50 text-red-900 ring-1 ring-red-600/30'
                : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
            }`}
          >
            <FoodTypeDot foodType="nonVeg" size="sm" />
            Non-Vegetarian ({foodTypeCounts.nonVeg})
          </button>
          {foodTypeCounts.unclassified > 0 && (
            <button
              type="button"
              onClick={() => setFoodTypeFilter('unclassified')}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                foodTypeFilter === 'unclassified'
                  ? 'border-amber-700 bg-amber-50 text-amber-900 ring-1 ring-amber-600/30'
                  : 'border-amber-300 bg-amber-50/50 text-amber-900 hover:bg-amber-50'
              }`}
            >
              <FoodTypeDot foodType={null} size="sm" />
              Unclassified ({foodTypeCounts.unclassified})
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <SkeletonRows count={5} />
      ) : categories.length === 0 ? (
        <EmptyState
          icon={<UtensilsCrossed className="h-6 w-6" />}
          title="Add a category or load sample menu first"
          description="Every dish belongs to a category. Create categories or load our curated sample menu to start editing."
          action={
            <Button variant="gold" onClick={() => void handleSeed()} disabled={seeding}>
              <Sparkles className="h-4 w-4" />
              Load Sample Categories & Dishes
            </Button>
          }
        />
      ) : filteredItems.length === 0 ? (
        <EmptyState
          icon={<UtensilsCrossed className="h-6 w-6" />}
          title="No dishes match your filter"
          description="Add a new food item or clear your search filter."
          action={<Button onClick={openNew}>Add Food Item</Button>}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredItems.map((item) => (
            <Card key={item.id} className="overflow-hidden flex flex-col">
              <div className="relative h-44 bg-stone-100">
                <DishImage src={item.imageUrl} alt={item.name} className="h-full w-full" />
                {!item.isAvailable && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/55">
                    <span className="rounded-lg bg-white px-3 py-1 text-xs font-semibold text-stone-900">
                      Unavailable
                    </span>
                  </div>
                )}
              </div>
              <div className="flex flex-1 flex-col p-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                      <FoodTypeBadge foodType={item.foodType} size="sm" />
                      <span>{categoryMap.get(item.categoryId) || 'Menu'}</span>
                      {item.isBestseller && (
                        <>
                          <span>·</span>
                          <span className="font-semibold text-[#8E671F]">Bestseller</span>
                        </>
                      )}
                    </div>
                    <h3 className="mt-1.5 font-display text-base font-semibold text-stone-900">
                      {item.name}
                    </h3>
                  </div>
                  <span className="font-mono text-sm font-semibold text-stone-900 tabular-nums shrink-0">
                    {formatCurrency(item.price, currency)}
                  </span>
                </div>

                <p className="mt-1.5 line-clamp-2 text-xs text-stone-600 leading-relaxed">
                  {item.description || 'Freshly prepared to order.'}
                </p>

                <div className="mt-auto pt-4 flex items-center justify-between border-t border-stone-100 text-xs">
                  <button
                    type="button"
                    onClick={() => void handleToggleAvailable(item)}
                    className={`font-semibold ${
                      item.isAvailable ? 'text-emerald-700 hover:text-emerald-900' : 'text-amber-700 hover:text-amber-900'
                    }`}
                  >
                    {item.isAvailable ? 'In Stock (Mark Sold Out)' : 'Sold Out (Enable)'}
                  </button>
                  <div className="flex items-center gap-1">
                    <Button type="button" variant="ghost" size="sm" onClick={() => openEdit(item)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => setDeleteTarget(item)}
                      className="text-red-600 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Food Item' : 'Add Food Item'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Item name"
              required
              placeholder="Paneer Tikka"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <Select
              label="Category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              required
            >
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>

          <Input
            label="Description"
            placeholder="Describe ingredients, flavor profile, and garnish"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label={`Base Price (${currency})`}
              type="number"
              min={0}
              step="0.5"
              required
              value={price}
              onChange={(e) => setPrice(Number(e.target.value))}
            />
            <Input
              label="Prep Time (minutes)"
              type="number"
              min={1}
              max={180}
              value={prepTimeMins}
              onChange={(e) => setPrepTimeMins(Number(e.target.value))}
            />
          </div>

          <div>
            <Input
              label="Image URL (or select a built-in culinary photo below)"
              placeholder="https://..."
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
            />
            <div className="mt-2 flex flex-wrap gap-2">
              {Object.entries(SAMPLE_FOOD_IMAGES).map(([key, url]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setImageUrl(url)}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium capitalize ${
                    imageUrl === url ? 'border-[#A87C28] bg-[#FAF7F0] text-[#8E671F]' : 'border-stone-200 text-stone-600'
                  }`}
                >
                  Use {key} photo
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-stone-200 bg-stone-50/70 p-3.5">
            <label className="block text-xs font-semibold text-stone-800 mb-2">
              Food Type <span className="text-red-600">*</span>
              <span className="ml-1.5 font-normal text-stone-500">
                (Required — select classification)
              </span>
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                aria-pressed={foodType === 'veg'}
                onClick={() => {
                  setFoodType('veg');
                  setFoodTypeError('');
                }}
                className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                  foodType === 'veg'
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-600/25'
                    : 'border-stone-300 bg-white text-stone-700 hover:border-emerald-400 hover:bg-emerald-50/40'
                }`}
              >
                <FoodTypeDot foodType="veg" size="md" />
                <span>Vegetarian</span>
              </button>
              <button
                type="button"
                aria-pressed={foodType === 'nonVeg'}
                onClick={() => {
                  setFoodType('nonVeg');
                  setFoodTypeError('');
                }}
                className={`flex min-h-[44px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                  foodType === 'nonVeg'
                    ? 'border-red-600 bg-red-50 text-red-900 ring-2 ring-red-600/25'
                    : 'border-stone-300 bg-white text-stone-700 hover:border-red-400 hover:bg-red-50/40'
                }`}
              >
                <FoodTypeDot foodType="nonVeg" size="md" />
                <span>Non-Vegetarian</span>
              </button>
            </div>
            {foodTypeError && (
              <p className="mt-2 text-xs font-medium text-red-600" role="alert">
                {foodTypeError}
              </p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3 pt-1">
            <label className="flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
              <input type="checkbox" checked={isAvailable} onChange={(e) => setIsAvailable(e.target.checked)} className="accent-[#131D18]" />
              Available
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
              <input type="checkbox" checked={isBestseller} onChange={(e) => setIsBestseller(e.target.checked)} className="accent-[#A87C28]" />
              Bestseller
            </label>
            <label className="flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
              <input type="checkbox" checked={isRecommended} onChange={(e) => setIsRecommended(e.target.checked)} className="accent-[#A87C28]" />
              Recommended
            </label>
          </div>

          {/* Variants */}
          <div className="rounded-xl border border-stone-200 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-stone-800">Optional Variants (e.g. Half / Full)</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setVariants((prev) => [
                    ...prev,
                    { id: `var_${generateRandomToken(6)}`, name: '', priceDelta: 0 },
                  ])
                }
              >
                + Variant
              </Button>
            </div>
            {variants.map((v, idx) => (
              <div key={v.id} className="grid grid-cols-12 gap-2 items-center">
                <input
                  placeholder="Variant name"
                  value={v.name}
                  onChange={(e) =>
                    setVariants((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                    )
                  }
                  className="col-span-6 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  placeholder="+ Price"
                  value={v.priceDelta}
                  onChange={(e) =>
                    setVariants((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, priceDelta: Number(e.target.value) } : x)),
                    )
                  }
                  className="col-span-4 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-2 text-xs text-red-600 hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          {/* Add-ons */}
          <div className="rounded-xl border border-stone-200 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-stone-800">Optional Add-ons (Extra Toppings / Sides)</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setAddons((prev) => [
                    ...prev,
                    { id: `add_${generateRandomToken(6)}`, name: '', price: 40 },
                  ])
                }
              >
                + Add-on
              </Button>
            </div>
            {addons.map((a, idx) => (
              <div key={a.id} className="grid grid-cols-12 gap-2 items-center">
                <input
                  placeholder="Add-on name"
                  value={a.name}
                  onChange={(e) =>
                    setAddons((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, name: e.target.value } : x)),
                    )
                  }
                  className="col-span-6 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="number"
                  placeholder="Extra price"
                  value={a.price}
                  onChange={(e) =>
                    setAddons((prev) =>
                      prev.map((x, i) => (i === idx ? { ...x, price: Number(e.target.value) } : x)),
                    )
                  }
                  className="col-span-4 rounded-lg border border-stone-300 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setAddons((prev) => prev.filter((_, i) => i !== idx))}
                  className="col-span-2 text-xs text-red-600 hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Item'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
        title="Delete food item?"
        message={`Remove "${deleteTarget?.name}" from your menu? Past orders keep their historical price snapshot.`}
        confirmLabel="Delete Item"
      />
    </DashboardLayout>
  );
}
