import React from 'react';
import { Link } from 'react-router-dom';
import { Flame, Heart, SearchX, UtensilsCrossed } from 'lucide-react';
import RestaurantDishCard from './RestaurantDishCard';

function DishSkeletonGrid() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
      {[1, 2, 3, 4, 5, 6].map((i) => (
        <div
          key={i}
          className="bg-white rounded-2xl border border-sky-100 p-3 space-y-3 animate-pulse"
        >
          <div className="aspect-[4/3] rounded-xl bg-sky-50" />
          <div className="h-3 w-1/3 rounded bg-sky-50" />
          <div className="h-4 w-3/4 rounded bg-sky-100" />
          <div className="h-3 w-full rounded bg-sky-50" />
          <div className="flex justify-between pt-2">
            <div className="h-5 w-20 rounded bg-sky-100" />
            <div className="h-8 w-20 rounded-full bg-sky-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function RestaurantDishGrid({
  dishes = [],
  favoriteDishes = [],
  popularDishes = [],
  categories = [],
  loading = false,
  restaurantOpen = true,
  isFiltering = false,
  activeCategory = 'ALL',
  onSelectDish,
  onQuickAdd,
  onResetFilters,
}) {
  if (loading) {
    return <DishSkeletonGrid />;
  }

  if (dishes.length === 0) {
    if (!isFiltering) {
      return (
        <div className="bg-white rounded-3xl border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.06)] py-14 px-6 text-center space-y-3">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-50 border border-sky-100 text-[#0B74E5] flex items-center justify-center">
            <UtensilsCrossed className="w-7 h-7" strokeWidth={1.75} />
          </div>
          <h3 className="text-base font-bold text-slate-900">Nhà hàng hiện chưa cập nhật món ăn</h3>
          <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto">
            Cửa hàng này mới khai trương hoặc chưa đăng món lên thực đơn. Bạn có thể quay lại sau hoặc khám phá các nhà hàng khác.
          </p>
          <Link
            to="/restaurants"
            className="inline-flex items-center px-4 py-2 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] text-white text-xs font-semibold transition-colors"
          >
            Khám phá nhà hàng khác
          </Link>
        </div>
      );
    }

    return (
      <div className="bg-white rounded-3xl border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.06)] py-14 px-6 text-center space-y-3">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-50 border border-sky-100 text-[#0B74E5] flex items-center justify-center">
          {activeCategory === 'FAVORITES' ? (
            <Heart className="w-7 h-7 text-rose-500" strokeWidth={1.75} />
          ) : (
            <SearchX className="w-7 h-7" strokeWidth={1.75} />
          )}
        </div>
        <h3 className="text-base font-bold text-slate-900">
          {activeCategory === 'FAVORITES'
            ? 'Bạn chưa yêu thích món nào tại nhà hàng này'
            : 'Không tìm thấy món ăn phù hợp'}
        </h3>
        <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto">
          {activeCategory === 'FAVORITES'
            ? 'Hãy nhấn vào biểu tượng trái tim trên món ăn để lưu vào danh sách yêu thích của riêng bạn.'
            : 'Thử thay đổi từ khóa tìm kiếm hoặc xóa bớt bộ lọc để xem toàn bộ thực đơn của nhà hàng.'}
        </p>
        {onResetFilters && (
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center px-4 py-2 rounded-full bg-[#0B74E5] hover:bg-[#0284C7] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            Xem tất cả món ăn
          </button>
        )}
      </div>
    );
  }

  // Khi đang tìm kiếm, lọc hoặc sắp xếp tùy chỉnh -> hiển thị lưới phẳng trực tiếp
  if (isFiltering) {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            Danh sách món ăn{' '}
            <span className="text-sm font-medium text-slate-400 tabular-nums">
              ({dishes.length})
            </span>
          </h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {dishes.map((dish) => (
            <RestaurantDishCard
              key={dish.id}
              dish={dish}
              restaurantOpen={restaurantOpen}
              onSelectDish={onSelectDish}
              onQuickAdd={onQuickAdd}
            />
          ))}
        </div>
      </div>
    );
  }

  // Chế độ mặc định: nhóm theo Món bán chạy + từng Danh mục với anchor ID
  const groupedCategories = categories
    .map((cat) => ({
      ...cat,
      items: dishes.filter((d) => Number(d.categoryId || d.category?.id) === Number(cat.id)),
    }))
    .filter((group) => group.items.length > 0);

  const groupedDishIds = new Set(
    groupedCategories.flatMap((group) => group.items.map((item) => item.id))
  );
  const uncategorizedDishes = dishes.filter((d) => !groupedDishIds.has(d.id));
  const extraSectionGroup =
    uncategorizedDishes.length > 0
      ? {
          id: groupedCategories.length === 0 ? 'all-dishes' : 'uncategorized',
          name: groupedCategories.length === 0 ? 'Thực đơn nhà hàng' : 'Món khác',
          description: null,
          items: uncategorizedDishes,
        }
      : null;

  const sectionsToRender = extraSectionGroup
    ? [...groupedCategories, extraSectionGroup]
    : groupedCategories;

  return (
    <div className="space-y-8">
      {favoriteDishes.length > 0 && (
        <section id="cat-favorites" className="space-y-4 scroll-mt-36">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-rose-50 border border-rose-100 text-rose-500 flex items-center justify-center">
              <Heart className="w-4 h-4 fill-current" strokeWidth={2} />
            </span>
            <h2 className="text-lg font-bold text-slate-900">
              Món yêu thích của bạn{' '}
              <span className="text-sm font-medium text-slate-400 tabular-nums">
                ({favoriteDishes.length})
              </span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {favoriteDishes.map((dish) => (
              <RestaurantDishCard
                key={`fav-${dish.id}`}
                dish={dish}
                restaurantOpen={restaurantOpen}
                onSelectDish={onSelectDish}
                onQuickAdd={onQuickAdd}
              />
            ))}
          </div>
        </section>
      )}

      {popularDishes.length > 0 && (
        <section id="cat-popular" className="space-y-4 scroll-mt-36">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-orange-50 border border-orange-100 text-[#F97316] flex items-center justify-center">
              <Flame className="w-4 h-4" strokeWidth={2} />
            </span>
            <h2 className="text-lg font-bold text-slate-900">
              Món bán chạy{' '}
              <span className="text-sm font-medium text-slate-400 tabular-nums">
                ({popularDishes.length})
              </span>
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {popularDishes.map((dish) => (
              <RestaurantDishCard
                key={`popular-${dish.id}`}
                dish={dish}
                restaurantOpen={restaurantOpen}
                onSelectDish={onSelectDish}
                onQuickAdd={onQuickAdd}
              />
            ))}
          </div>
        </section>
      )}

      {sectionsToRender.map((group) => (
        <section
          key={group.id}
          id={`cat-${group.id}`}
          className="space-y-4 scroll-mt-36"
        >
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-sky-50 border border-sky-100 text-[#0B74E5] flex items-center justify-center">
              <UtensilsCrossed className="w-4 h-4" strokeWidth={1.9} />
            </span>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {group.name}{' '}
                <span className="text-sm font-medium text-slate-400 tabular-nums">
                  ({group.items.length})
                </span>
              </h2>
              {group.description && (
                <p className="text-xs text-slate-500">{group.description}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {group.items.map((dish) => (
              <RestaurantDishCard
                key={dish.id}
                dish={dish}
                restaurantOpen={restaurantOpen}
                onSelectDish={onSelectDish}
                onQuickAdd={onQuickAdd}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
