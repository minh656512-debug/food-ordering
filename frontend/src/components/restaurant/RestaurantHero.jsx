import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Heart,
  MessageSquare,
  Share2,
  Star,
  Store,
} from 'lucide-react';
import { resolveAssetUrl } from '../../utils/apiUrl';

export default function RestaurantHero({
  restaurant,
  isFollowed,
  onToggleFollow,
  onJumpToReviews,
  onShare,
}) {
  const [coverFailed, setCoverFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);

  useEffect(() => {
    setCoverFailed(false);
    setLogoFailed(false);
  }, [restaurant?.id, restaurant?.coverImage, restaurant?.logoImage]);

  const isOpen = restaurant?.status === 'OPEN';
  const coverImg = !coverFailed
    ? resolveAssetUrl(restaurant?.coverImage || restaurant?.cover || '')
    : null;
  const logoImg = !logoFailed
    ? resolveAssetUrl(restaurant?.logoImage || restaurant?.avatar || '')
    : null;

  return (
    <section className="bg-white rounded-3xl border border-sky-100 shadow-[0_12px_36px_rgba(14,165,233,0.1)] overflow-hidden">
      {/* Cover photo */}
      <div className="relative h-52 sm:h-72 lg:h-80 w-full bg-gradient-to-r from-[#0B74E5] via-[#0EA5E9] to-[#38BDF8] overflow-hidden">
        {coverImg ? (
          <img
            src={coverImg}
            alt={restaurant.name}
            onError={() => setCoverFailed(true)}
            className="w-full h-full object-cover object-center"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center opacity-25">
            <Store className="w-24 h-24 text-white" strokeWidth={1.2} />
          </div>
        )}

        <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-slate-900/25 to-slate-950/15" />

        {/* Back button */}
        <div className="absolute top-4 left-4 sm:top-5 sm:left-6 z-10">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/95 hover:bg-white text-slate-800 hover:text-[#0B74E5] text-xs font-semibold shadow-sm transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Trang chủ</span>
          </Link>
        </div>

        {/* Status badge top right */}
        <div className="absolute top-4 right-4 sm:top-5 sm:right-6 z-10">
          <span
            className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold backdrop-blur-sm shadow-sm ${
              isOpen
                ? 'bg-emerald-500/95 text-white'
                : 'bg-slate-800/90 text-slate-100'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                isOpen ? 'bg-white animate-pulse' : 'bg-rose-400'
              }`}
            />
            {isOpen ? 'Đang mở cửa' : 'Đã đóng cửa'}
          </span>
        </div>

        {/* Title & rating overlay on bottom of cover */}
        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-7 flex flex-col sm:flex-row sm:items-end justify-between gap-4 z-10">
          <div className="flex items-end gap-4 min-w-0">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-2 border-white bg-white shadow-lg overflow-hidden shrink-0 flex items-center justify-center">
              {logoImg ? (
                <img
                  src={logoImg}
                  alt={restaurant.name}
                  onError={() => setLogoFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <Store className="w-8 h-8 text-[#0B74E5]" strokeWidth={1.75} />
              )}
            </div>

            <div className="min-w-0 text-white space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {restaurant.reviewCount > 0 ? (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md border border-white/25 text-xs font-semibold text-white">
                    <Star className="w-3.5 h-3.5 text-[#FB923C] fill-[#FB923C]" />
                    <span className="tabular-nums">{restaurant.averageRating}</span>
                    <span className="text-white/80 tabular-nums">({restaurant.reviewCount} đánh giá)</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-md border border-white/25 text-xs font-medium text-white">
                    Nhà hàng mới
                  </span>
                )}
              </div>

              <h1 className="text-xl sm:text-3xl font-extrabold tracking-tight text-white drop-shadow-sm truncate">
                {restaurant.name}
              </h1>

              {restaurant.description && (
                <p className="text-xs sm:text-sm text-white/90 line-clamp-2 max-w-2xl">
                  {restaurant.description}
                </p>
              )}
            </div>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleFollow}
              className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer shadow-sm ${
                isFollowed
                  ? 'bg-[#F97316] text-white hover:bg-orange-600'
                  : 'bg-white/95 hover:bg-white text-slate-800 hover:text-[#0B74E5]'
              }`}
            >
              <Heart className="w-3.5 h-3.5" fill={isFollowed ? 'currentColor' : 'none'} />
              <span>{isFollowed ? 'Đang theo dõi' : 'Theo dõi'}</span>
            </button>

            <button
              type="button"
              onClick={onJumpToReviews}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/95 hover:bg-white text-slate-800 hover:text-[#0B74E5] text-xs font-semibold transition-colors cursor-pointer shadow-sm"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Xem đánh giá</span>
            </button>

            <button
              type="button"
              onClick={onShare}
              aria-label="Chia sẻ nhà hàng"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-white/95 hover:bg-white text-slate-800 hover:text-[#0B74E5] text-xs font-semibold transition-colors cursor-pointer shadow-sm"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Chia sẻ</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
