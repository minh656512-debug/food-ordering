import React, { useRef } from "react";
import { motion, useMotionValue, useSpring, useTransform } from "framer-motion";
import { ShoppingBag, Star } from "lucide-react";

export default function TiltProductCard({ dish, onAddToCart, onSelectDish }) {
  const cardRef = useRef(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);

  const rotateX = useSpring(useTransform(y, [-0.5, 0.5], [9, -9]), {
    stiffness: 220,
    damping: 20,
  });
  const rotateY = useSpring(useTransform(x, [-0.5, 0.5], [-9, 9]), {
    stiffness: 220,
    damping: 20,
  });

  const handleMouseMove = (e) => {
    const rect = cardRef.current.getBoundingClientRect();
    x.set((e.clientX - rect.left) / rect.width - 0.5);
    y.set((e.clientY - rect.top) / rect.height - 0.5);
  };

  return (
    <motion.div
      ref={cardRef}
      onMouseMove={handleMouseMove}
      onMouseLeave={() => {
        x.set(0);
        y.set(0);
      }}
      style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
      whileHover={{ scale: 1.02 }}
      className="group relative rounded-3xl bg-white/95 p-5 border border-orange-100 shadow-lg shadow-orange-500/5 hover:shadow-2xl hover:shadow-orange-500/15 transition-shadow"
    >
      <div
        style={{ transform: "translateZ(30px)" }}
        className="absolute top-4 right-4 z-10 flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-bold text-orange-600 shadow-sm"
      >
        <Star className="h-3.5 w-3.5 fill-orange-500 text-orange-500" />
        {dish.rating || "4.9"}
      </div>

      <div
        onClick={() => onSelectDish?.(dish)}
        style={{ transform: "translateZ(18px)" }}
        className="h-44 w-full cursor-pointer overflow-hidden rounded-2xl bg-orange-50 mb-4"
      >
        <img
          src={dish.image || dish.imageUrl}
          alt={dish.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
        />
      </div>

      <div style={{ transform: "translateZ(24px)" }}>
        <span className="text-xs font-bold uppercase tracking-wider text-orange-500">
          {typeof dish.category === "string" ? dish.category : dish.category?.name || "Đặc sản"}
        </span>
        <h3
          onClick={() => onSelectDish?.(dish)}
          className="mt-1 cursor-pointer text-lg font-extrabold text-stone-900 hover:text-orange-600 transition"
        >
          {dish.name}
        </h3>
        <p className="mt-1 text-sm text-stone-500 line-clamp-2">{dish.description}</p>

        <div className="mt-4 flex items-center justify-between">
          <span className="text-xl font-extrabold text-orange-600">
            {Number(dish.price || 0).toLocaleString("vi-VN")}đ
          </span>
          <button
            type="button"
            onClick={() => onAddToCart?.(dish)}
            className="flex items-center gap-1.5 rounded-xl bg-orange-500 px-3.5 py-2 text-sm font-bold text-white hover:bg-orange-600 active:scale-95 transition"
          >
            <ShoppingBag className="h-4 w-4" />
            Đặt ngay
          </button>
        </div>
      </div>
    </motion.div>
  );
}
