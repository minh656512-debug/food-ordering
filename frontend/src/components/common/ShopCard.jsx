import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Clock, MapPin, Store } from 'lucide-react';
import { USE_MOCK } from '../../api/axiosClient';
import { resolveAssetUrl } from '../../utils/apiUrl';
import { mergeShopWithMedia } from '../../utils/shopMediaStorage';

const STATUS_LABEL = { OPEN: 'Đang mở cửa', CLOSED: 'Đã đóng cửa' };

export default function ShopCard({ shop }) {
  const item = USE_MOCK ? mergeShopWithMedia(shop) : shop;
  const coverUrl = resolveAssetUrl(item?.cover || item?.coverImage || '');
  const avatarUrl = resolveAssetUrl(item?.avatar || item?.logoImage || '');
  const [coverFailed, setCoverFailed] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    setCoverFailed(false);
    setAvatarFailed(false);
  }, [item?.id, coverUrl, avatarUrl]);

  const isOpen = item?.status === 'OPEN';
  const showCover = Boolean(coverUrl && !coverFailed);
  const showAvatar = Boolean(avatarUrl && !avatarFailed);

  return (
    <Link
      to={`/restaurants/${item.id}`}
      state={{ shop: item }}
      className="group flex flex-col justify-between bg-white rounded-2xl border border-sky-100 shadow-[0_8px_24px_rgba(14,165,233,0.08)] p-5 hover:border-sky-300 hover:shadow-[0_14px_30px_rgba(14,165,233,0.14)] transition-[border-color,box-shadow]"
    >
      <div>
        {showCover && (
          <div className="h-28 -mx-1 -mt-1 mb-3.5 rounded-xl overflow-hidden bg-sky-50 border border-sky-100">
            <img
              src={coverUrl}
              alt={`Ảnh bìa ${item.name}`}
              onError={() => setCoverFailed(true)}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <span className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-100 text-[#0B74E5] flex items-center justify-center shrink-0 overflow-hidden">
            {showAvatar ? (
              <img
                src={avatarUrl}
                alt={`Ảnh đại diện ${item.name}`}
                onError={() => setAvatarFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <Store className="w-4 h-4" strokeWidth={1.85} />
            )}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
              isOpen
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${isOpen ? 'bg-emerald-500' : 'bg-slate-400'}`} />
            {STATUS_LABEL[item.status] || item.status}
          </span>
        </div>

        <h3 className="font-semibold text-base text-slate-900 group-hover:text-[#0B74E5] transition-colors mt-3">
          {item.name}
        </h3>

        <div className="mt-2 space-y-1 text-xs text-slate-500">
          <p className="flex items-start gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-[#0284C7] shrink-0 mt-0.5" strokeWidth={1.75} />
            <span className="line-clamp-1">{item.address}</span>
          </p>
          {item.openingHours && (
            <p className="flex items-center gap-1.5 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-[#0284C7] shrink-0" strokeWidth={1.75} />
              <span>{item.openingHours}</span>
            </p>
          )}
        </div>

        {item.description && (
          <p className="text-xs text-slate-500 mt-2.5 line-clamp-2 leading-relaxed">{item.description}</p>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-sky-50 flex items-center justify-between text-xs font-semibold text-[#0B74E5]">
        <span>Xem thực đơn nhà hàng</span>
        <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
      </div>
    </Link>
  );
}
