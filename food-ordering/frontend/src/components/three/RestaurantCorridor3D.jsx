import React, { useRef, useState, Component } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { Sparkles, Environment } from "@react-three/drei";
import * as THREE from "three";
import { MoveUp, MoveDown, Pause, Play, Compass } from "lucide-react";
import FoodBooth3D from "./FoodBooth3D";

// Fallback khi trình duyệt không hỗ trợ WebGL
class WebGLFallbackBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-[520px] w-full flex-col items-center justify-center rounded-3xl bg-gradient-to-br from-orange-100 via-white to-orange-50 p-8 text-center border border-orange-200">
          <p className="text-xl font-extrabold text-stone-800">
            Không gian nhà hàng 3D đang ở chế độ tiết kiệm
          </p>
          <p className="mt-2 text-sm text-stone-500">
            Trình duyệt hiện tại không bật WebGL. Bạn vẫn có thể chọn món ở thực đơn bên dưới.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

// Điều khiển Camera đi thẳng vào bên trong hành lang khi di chuột
function WalkthroughCamera({ maxDepth, isPaused, isHoveringCard, manualTargetZ, onProgress }) {
  const targetZ = useRef(2.5);

  useFrame((state, delta) => {
    if (!isPaused && !isHoveringCard) {
      const py = state.pointer.y;
      if (py > 0.12) {
        targetZ.current -= (py - 0.12) * delta * 6.5;
      } else if (py < -0.22) {
        targetZ.current += (-py - 0.22) * delta * 5.5;
      }
    }

    if (manualTargetZ.current !== null) {
      targetZ.current = THREE.MathUtils.lerp(targetZ.current, manualTargetZ.current, 0.08);
      if (Math.abs(targetZ.current - manualTargetZ.current) < 0.08) {
        manualTargetZ.current = null;
      }
    }

    targetZ.current = THREE.MathUtils.clamp(targetZ.current, -maxDepth + 2.5, 2.8);

    state.camera.position.z = THREE.MathUtils.lerp(state.camera.position.z, targetZ.current, 0.07);
    const targetX = THREE.MathUtils.clamp(state.pointer.x * 0.65, -0.7, 0.7);
    state.camera.position.x = THREE.MathUtils.lerp(state.camera.position.x, targetX, 0.05);
    state.camera.position.y = THREE.MathUtils.lerp(
      state.camera.position.y,
      1.68 + state.pointer.y * 0.12,
      0.05
    );

    state.camera.lookAt(
      state.pointer.x * 1.4,
      1.45 + state.pointer.y * 0.25,
      state.camera.position.z - 6.5
    );

    if (onProgress) {
      const pct = Math.round(((2.8 - state.camera.position.z) / Math.max(maxDepth, 1)) * 100);
      onProgress(THREE.MathUtils.clamp(pct, 0, 100));
    }
  });

  return null;
}

// Kiến trúc hành lang nhà hàng (Sàn, trần LED, tường, tiểu cảnh lối vào)
function CorridorArchitecture({ length }) {
  const numStripes = Math.ceil(length / 2.2);

  return (
    <group>
      {/* Sàn terrazzo tối hiện đại */}
      <mesh position={[0, 0, -length / 2 + 2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[9, length + 8]} />
        <meshStandardMaterial color="#292524" roughness={0.65} metalness={0.1} />
      </mesh>

      {/* Các dải gạch cam-trắng chỉ dẫn dọc lối đi trung tâm */}
      {Array.from({ length: numStripes }).map((_, i) => (
        <mesh
          key={i}
          position={[0, 0.01, 1.5 - i * 2.2]}
          rotation={[-Math.PI / 2, 0, 0]}
        >
          <planeGeometry args={[1.55, 0.42]} />
          <meshStandardMaterial
            color={i % 2 === 0 ? "#f97316" : "#fff7ed"}
            emissive={i % 2 === 0 ? "#ea580c" : "#fed7aa"}
            emissiveIntensity={0.35}
          />
        </mesh>
      ))}

      {/* Trần nhà màu kem sáng */}
      <mesh position={[0, 3.8, -length / 2 + 2]} rotation={[Math.PI / 2, 0, 0]}>
        <planeGeometry args={[9, length + 8]} />
        <meshStandardMaterial color="#fafaf9" roughness={0.6} />
      </mesh>

      {/* 2 Dải đèn LED viền chạy dọc trần dẫn mắt vào sâu bên trong */}
      {[-1.25, 1.25].map((xLed, idx) => (
        <mesh key={idx} position={[xLed, 3.74, -length / 2 + 2]}>
          <boxGeometry args={[0.08, 0.05, length + 6]} />
          <meshStandardMaterial
            color="#fff7ed"
            emissive="#fb923c"
            emissiveIntensity={2.2}
          />
        </mesh>
      ))}

      {/* Mảng trần nhấn màu cam thương hiệu phía trên */}
      {Array.from({ length: Math.ceil(length / 7) }).map((_, i) => (
        <mesh key={i} position={[2.2, 3.76, -2 - i * 7]}>
          <boxGeometry args={[2.6, 0.04, 4.2]} />
          <meshStandardMaterial color="#ea580c" emissive="#f97316" emissiveIntensity={0.45} />
        </mesh>
      ))}

      {/* Tường bao 2 bên trái & phải */}
      <mesh position={[-4.2, 1.9, -length / 2 + 2]}>
        <boxGeometry args={[0.2, 3.8, length + 8]} />
        <meshStandardMaterial color="#44403c" roughness={0.8} />
      </mesh>
      <mesh position={[4.2, 1.9, -length / 2 + 2]}>
        <boxGeometry args={[0.2, 3.8, length + 8]} />
        <meshStandardMaterial color="#44403c" roughness={0.8} />
      </mesh>

      {/* Bức tường kính LED phát sáng ở lối vào bên trái */}
      <mesh position={[-3.95, 1.9, 1.8]}>
        <boxGeometry args={[0.08, 3.6, 3.2]} />
        <meshStandardMaterial
          color="#fb923c"
          emissive="#f97316"
          emissiveIntensity={1.4}
        />
      </mesh>

      {/* Bồn tiểu cảnh đá & đèn cầu mặt trăng ấm ở lối vào bên trái */}
      <group position={[-2.9, 0.22, 1.8]}>
        <mesh castShadow receiveShadow>
          <boxGeometry args={[1.6, 0.44, 2.4]} />
          <meshStandardMaterial color="#57534e" roughness={0.9} />
        </mesh>
        <mesh position={[0.25, 0.4, 0.55]}>
          <sphereGeometry args={[0.22, 20, 20]} />
          <meshStandardMaterial color="#fef08a" emissive="#f59e0b" emissiveIntensity={2.5} />
        </mesh>
        <mesh position={[-0.2, 1.0, -0.3]} castShadow>
          <coneGeometry args={[0.45, 1.4, 7]} />
          <meshStandardMaterial color="#15803d" roughness={0.8} />
        </mesh>
        <mesh position={[0.15, 0.85, -0.7]} castShadow>
          <coneGeometry args={[0.35, 1.1, 7]} />
          <meshStandardMaterial color="#166534" roughness={0.8} />
        </mesh>
      </group>

      {/* Tường cuối hành lang với logo phát sáng */}
      <mesh position={[0, 1.9, -length - 1]}>
        <boxGeometry args={[8.6, 3.8, 0.25]} />
        <meshStandardMaterial color="#1c1917" roughness={0.7} />
      </mesh>
      <mesh position={[0, 2.1, -length - 0.85]}>
        <circleGeometry args={[0.85, 32]} />
        <meshStandardMaterial color="#fff7ed" emissive="#f97316" emissiveIntensity={1.5} />
      </mesh>
    </group>
  );
}

export default function RestaurantCorridor3D({
  dishes = [],
  onAddToCart,
  onSelectDish,
}) {
  const [isPaused, setIsPaused] = useState(false);
  const [isHoveringCard, setIsHoveringCard] = useState(false);
  const [progress, setProgress] = useState(0);
  const manualTargetZ = useRef(null);

  const rows = Math.max(Math.ceil(dishes.length / 2), 3);
  const corridorLength = rows * 3.6 + 4;

  const stepForward = () => {
    const currentApprox = 2.8 - (progress / 100) * corridorLength;
    manualTargetZ.current = Math.max(currentApprox - 3.6, -corridorLength + 2.5);
  };

  const stepBackward = () => {
    const currentApprox = 2.8 - (progress / 100) * corridorLength;
    manualTargetZ.current = Math.min(currentApprox + 3.6, 2.8);
  };

  return (
    <WebGLFallbackBoundary>
      <div className="relative h-[560px] sm:h-[640px] w-full overflow-hidden rounded-3xl border border-orange-200/80 bg-stone-900 shadow-2xl shadow-orange-500/15">
        <Canvas shadows dpr={[1, 1.75]} camera={{ position: [0, 1.68, 2.8], fov: 56 }}>
          <fog attach="fog" args={["#1c1917", 10, corridorLength + 6]} />
          <ambientLight intensity={0.65} />
          <directionalLight position={[2, 6, 4]} intensity={1.1} castShadow />
          <pointLight position={[0, 2.8, 0]} intensity={3} distance={14} color="#ffedd5" />
          <pointLight
            position={[0, 2.8, -corridorLength / 2]}
            intensity={3.5}
            distance={18}
            color="#fed7aa"
          />

          <CorridorArchitecture length={corridorLength} />

          {dishes.map((dish, index) => {
            const side = index % 2 === 0 ? "right" : "left";
            const rowIndex = Math.floor(index / 2);
            const zPos = -1.6 - rowIndex * 3.6;
            return (
              <FoodBooth3D
                key={dish.id || index}
                dish={dish}
                side={side}
                zPosition={zPos}
                onAddToCart={onAddToCart}
                onSelectDish={onSelectDish}
                onHoverCard={setIsHoveringCard}
              />
            );
          })}

          <Sparkles
            count={45}
            scale={[6, 3, corridorLength]}
            position={[0, 2, -corridorLength / 2]}
            size={1.8}
            speed={0.3}
            color="#fdba74"
          />

          <Environment preset="sunset" />

          <WalkthroughCamera
            maxDepth={corridorLength}
            isPaused={isPaused}
            isHoveringCard={isHoveringCard}
            manualTargetZ={manualTargetZ}
            onProgress={setProgress}
          />
        </Canvas>

        {/* Thanh HUD hướng dẫn phía trên */}
        <div className="pointer-events-none absolute top-4 left-4 right-4 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 rounded-full bg-stone-900/75 px-4 py-1.5 text-xs font-semibold text-orange-200 backdrop-blur-md border border-orange-500/30">
            <Compass className="h-4 w-4 text-orange-400" />
            <span>
              Đưa chuột lên trên để đi thẳng vào trong • Rê vào món để dừng & đặt ngay
            </span>
          </div>

          <div className="rounded-full bg-white/90 px-3.5 py-1 text-xs font-bold text-orange-600 shadow-sm">
            Độ sâu hành lang: {progress}%
          </div>
        </div>

        {/* Bộ điều khiển nhanh dưới đáy */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-2 rounded-full bg-stone-900/80 p-1.5 backdrop-blur-md border border-white/15 shadow-xl">
          <button
            type="button"
            onClick={stepForward}
            className="flex items-center gap-1 rounded-full bg-orange-500 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-orange-600 transition"
          >
            <MoveUp className="h-3.5 w-3.5" />
            Đi sâu vào
          </button>
          <button
            type="button"
            onClick={() => setIsPaused((p) => !p)}
            className="flex items-center gap-1 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/25 transition"
          >
            {isPaused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            {isPaused ? "Tiếp tục di chuyển" : "Đứng yên chọn món"}
          </button>
          <button
            type="button"
            onClick={stepBackward}
            className="flex items-center gap-1 rounded-full bg-white/15 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-white/25 transition"
          >
            <MoveDown className="h-3.5 w-3.5" />
            Lùi lại
          </button>
        </div>
      </div>
    </WebGLFallbackBoundary>
  );
}
