import React, { useState } from "react";
import { Html } from "@react-three/drei";
import { ShoppingBag, Eye } from "lucide-react";

/**
 * Mỗi FoodBooth3D đại diện cho 1 ô bàn ăn bên trái hoặc bên phải hành lang.
 * side: "left" | "right"
 */
export default function FoodBooth3D({
  dish,
  zPosition,
  side = "right",
  onAddToCart,
  onSelectDish,
  onHoverCard,
}) {
  const [hovered, setHovered] = useState(false);
  const isLeft = side === "left";
  const xBase = isLeft ? -2.45 : 2.45;
  const cardRotationY = isLeft ? Math.PI / 5 : -Math.PI / 5;

  return (
    <group position={[xBase, 0, zPosition]}>
      {/* Vách ngăn gạch bông gió phía trước ô bàn */}
      <group position={[0, 0.72, 1.35]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[2.1, 1.35, 0.14]} />
          <meshStandardMaterial color="#a8a29e" roughness={0.85} />
        </mesh>
        {/* Các khe hở trang trí giống gạch bông gió */}
        {[-0.6, 0, 0.6].map((xSlot, i) => (
          <mesh key={i} position={[xSlot, 0.25, 0]}>
            <boxGeometry args={[0.38, 0.22, 0.16]} />
            <meshStandardMaterial
              color="#44403c"
              emissive="#fb923c"
              emissiveIntensity={hovered ? 0.8 : 0.25}
            />
          </mesh>
        ))}
        {/* Dải đèn LED viền trên vách ngăn */}
        <mesh position={[0, 0.7, 0]}>
          <boxGeometry args={[2.12, 0.05, 0.16]} />
          <meshStandardMaterial
            color="#fff7ed"
            emissive="#f97316"
            emissiveIntensity={hovered ? 2.4 : 1.1}
          />
        </mesh>
      </group>

      {/* Ghế sofa booth bọc đệm cam ấm */}
      <mesh position={[0, 0.35, -0.75]} castShadow receiveShadow>
        <boxGeometry args={[1.85, 0.52, 0.62]} />
        <meshStandardMaterial color="#78350f" roughness={0.7} />
      </mesh>
      <mesh position={[0, 0.85, -1.0]} castShadow>
        <boxGeometry args={[1.85, 0.65, 0.16]} />
        <meshStandardMaterial color="#c2410c" roughness={0.6} />
      </mesh>

      {/* Bàn ăn mặt trắng sáng */}
      <mesh position={[0, 0.76, 0.1]} castShadow receiveShadow>
        <boxGeometry args={[1.45, 0.08, 0.95]} />
        <meshStandardMaterial color="#ffffff" roughness={0.25} metalness={0.05} />
      </mesh>
      {/* Chân bàn trung tâm */}
      <mesh position={[0, 0.38, 0.1]} castShadow>
        <cylinderGeometry args={[0.09, 0.16, 0.74, 16]} />
        <meshStandardMaterial color="#292524" metalness={0.4} roughness={0.5} />
      </mesh>

      {/* Đĩa/Bát 3D đặt trên bàn */}
      <mesh position={[0, 0.84, 0.1]} castShadow>
        <cylinderGeometry args={[0.26, 0.16, 0.1, 24]} />
        <meshStandardMaterial color="#ffffff" roughness={0.15} />
      </mesh>
      <mesh position={[0, 0.89, 0.1]}>
        <cylinderGeometry args={[0.22, 0.22, 0.02, 24]} />
        <meshStandardMaterial color="#f97316" roughness={0.3} />
      </mesh>

      {/* Đèn thả trần riêng cho từng ô bàn */}
      <group position={[0, 2.75, 0.1]}>
        <mesh position={[0, 0.55, 0]}>
          <cylinderGeometry args={[0.012, 0.012, 1.1, 8]} />
          <meshStandardMaterial color="#1c1917" />
        </mesh>
        <mesh castShadow>
          <coneGeometry args={[0.34, 0.24, 24, 1, true]} />
          <meshStandardMaterial color="#292524" roughness={0.4} side={2} />
        </mesh>
        <mesh position={[0, -0.04, 0]}>
          <sphereGeometry args={[0.09, 12, 12]} />
          <meshStandardMaterial
            color="#fff7ed"
            emissive="#fb923c"
            emissiveIntensity={hovered ? 3 : 1.6}
          />
        </mesh>
      </group>

      {/* Thẻ hiển thị món ăn nổi 3D ngay trong ô */}
      <Html
        position={[isLeft ? 0.35 : -0.35, 1.65, 0.1]}
        rotation={[0, cardRotationY, 0]}
        transform
        distanceFactor={3.4}
        occlude={false}
      >
        <div
          onMouseEnter={() => {
            setHovered(true);
            onHoverCard?.(true);
          }}
          onMouseLeave={() => {
            setHovered(false);
            onHoverCard?.(false);
          }}
          className={`w-56 rounded-2xl border p-3 backdrop-blur-md transition-all duration-300 select-none ${
            hovered
              ? "scale-105 bg-white/95 border-orange-500 shadow-2xl shadow-orange-500/30"
              : "bg-white/85 border-orange-200/80 shadow-lg"
          }`}
        >
          <div className="relative h-28 w-full overflow-hidden rounded-xl bg-orange-50">
            <img
              src={dish.image || dish.imageUrl}
              alt={dish.name}
              className="h-full w-full object-cover"
            />
            {dish.category && (
              <span className="absolute top-2 left-2 rounded-full bg-orange-500/90 px-2 py-0.5 text-[10px] font-bold text-white">
                {typeof dish.category === "string" ? dish.category : dish.category.name}
              </span>
            )}
          </div>

          <h4 className="mt-2 truncate text-sm font-extrabold text-stone-900">
            {dish.name}
          </h4>
          <p className="text-sm font-extrabold text-orange-600">
            {Number(dish.price || 0).toLocaleString("vi-VN")}đ
          </p>

          <div className="mt-2.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onAddToCart?.(dish)}
              className="flex flex-1 items-center justify-center gap-1 rounded-xl bg-orange-500 py-1.5 text-xs font-bold text-white hover:bg-orange-600 active:scale-95 transition"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              Đặt món
            </button>
            <button
              type="button"
              onClick={() => onSelectDish?.(dish)}
              title="Xem chi tiết"
              className="flex items-center justify-center rounded-xl border border-orange-200 bg-orange-50 p-1.5 text-orange-600 hover:bg-orange-100 transition"
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </Html>
    </group>
  );
}
