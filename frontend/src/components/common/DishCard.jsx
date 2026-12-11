import React from 'react';
import GlassDishShowcaseCard from './GlassDishShowcaseCard';

// Giữ nguyên props (dish, onAddToCart, onOrderNow) và hiển thị dạng Tủ Kính 3D Lấp Lánh cho trang Thực đơn
export default function DishCard({ dish, onAddToCart, onOrderNow }) {
  return (
    <GlassDishShowcaseCard
      dish={dish}
      onAddToCart={onAddToCart}
      onOrderNow={onOrderNow}
      showMeta
      showStatusBadge
    />
  );
}
