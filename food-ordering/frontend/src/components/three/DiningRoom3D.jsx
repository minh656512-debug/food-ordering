import React, { useRef, useMemo, useState, Component } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, ContactShadows, Float, Environment } from "@react-three/drei";
import * as THREE from "three";

// ErrorBoundary dự phòng khi thiết bị không hỗ trợ WebGL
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
        <div className="flex h-full w-full flex-col items-center justify-center rounded-3xl bg-gradient-to-br from-orange-100 to-white p-8 text-center border border-orange-200">
          <div className="text-5xl mb-3">🍜</div>
          <p className="font-bold text-stone-800">Không gian ẩm thực 3D</p>
          <p className="text-sm text-stone-500 mt-1">
            Trình duyệt hiện tại không hỗ trợ WebGL. Đang hiển thị chế độ tiết kiệm.
          </p>
        </div>
      );
    }
    return this.props.children;
  }
}

// Hiệu ứng hạt hơi nước bay lên từ bát đồ ăn
function SteamParticles() {
  const count = 18;
  const meshRef = useRef();
  const particles = useMemo(() => {
    return Array.from({ length: count }, () => ({
      x: (Math.random() - 0.5) * 0.35,
      y: Math.random() * 0.9,
      z: (Math.random() - 0.5) * 0.35,
      speed: 0.25 + Math.random() * 0.35,
      scale: 0.03 + Math.random() * 0.04,
    }));
  }, []);

  const dummy = useMemo(() => new THREE.Object3D(), []);

  useFrame((state, delta) => {
    if (!meshRef.current) return;
    particles.forEach((p, i) => {
      p.y += delta * p.speed;
      if (p.y > 1.1) p.y = 0;
      const sway = Math.sin(state.clock.elapsedTime * 2 + i) * 0.04;
      dummy.position.set(p.x + sway, 1.05 + p.y, p.z);
      const fadeScale = p.scale * (1 - p.y / 1.15);
      dummy.scale.setScalar(Math.max(fadeScale, 0.005));
      dummy.updateMatrix();
      meshRef.current.setMatrixAt(i, dummy.matrix);
    });
    meshRef.current.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[null, null, count]}>
      <sphereGeometry args={[1, 8, 8]} />
      <meshStandardMaterial color="#ffffff" transparent opacity={0.55} roughness={1} />
    </instancedMesh>
  );
}

// Ghế ăn hiện đại tông trắng - đệm cam
function DiningChair({ position, rotation }) {
  return (
    <group position={position} rotation={rotation}>
      {/* Đệm ngồi màu cam */}
      <mesh position={[0, 0.48, 0]} castShadow receiveShadow>
        <boxGeometry args={[0.52, 0.08, 0.52]} />
        <meshStandardMaterial color="#f97316" roughness={0.45} />
      </mesh>
      {/* Tựa lưng trắng bo gọn */}
      <mesh position={[0, 0.82, -0.22]} castShadow receiveShadow>
        <boxGeometry args={[0.52, 0.62, 0.07]} />
        <meshStandardMaterial color="#ffffff" roughness={0.3} />
      </mesh>
      {/* 4 chân ghế */}
      {[
        [-0.2, 0.24, -0.2],
        [0.2, 0.24, -0.2],
        [-0.2, 0.24, 0.2],
        [0.2, 0.24, 0.2],
      ].map((pos, idx) => (
        <mesh key={idx} position={pos} castShadow>
          <cylinderGeometry args={[0.025, 0.02, 0.48, 12]} />
          <meshStandardMaterial color="#e7e5e4" metalness={0.2} roughness={0.5} />
        </mesh>
      ))}
    </group>
  );
}

// Toàn bộ mô hình gian phòng ăn + Mouse Parallax
function RoomModel() {
  const groupRef = useRef();

  useFrame((state) => {
    if (!groupRef.current) return;
    // Mouse Parallax mượt mà
    const targetRotY = state.pointer.x * 0.18 - 0.55;
    const targetRotX = -state.pointer.y * 0.06 + 0.08;
    groupRef.current.rotation.y = THREE.MathUtils.lerp(
      groupRef.current.rotation.y,
      targetRotY,
      0.05
    );
    groupRef.current.rotation.x = THREE.MathUtils.lerp(
      groupRef.current.rotation.x,
      targetRotX,
      0.05
    );
  });

  return (
    <group ref={groupRef} position={[0, -0.85, 0]}>
      {/* Sàn phòng trắng kem */}
      <mesh position={[0, 0, 0]} receiveShadow>
        <boxGeometry args={[4.4, 0.16, 4.4]} />
        <meshStandardMaterial color="#fff7ed" roughness={0.7} />
      </mesh>

      {/* Tường sau (trắng tinh) */}
      <mesh position={[0, 1.5, -2.12]} receiveShadow castShadow>
        <boxGeometry args={[4.4, 3.16, 0.16]} />
        <meshStandardMaterial color="#ffffff" roughness={0.5} />
      </mesh>

      {/* Tường trái (điểm nhấn cam hiện đại) */}
      <mesh position={[-2.12, 1.5, 0]} receiveShadow castShadow>
        <boxGeometry args={[0.16, 3.16, 4.4]} />
        <meshStandardMaterial color="#fb923c" roughness={0.55} />
      </mesh>

      {/* Tranh trang trí tối giản trên tường sau */}
      <mesh position={[0.4, 1.9, -2.01]} castShadow>
        <boxGeometry args={[1.2, 0.85, 0.05]} />
        <meshStandardMaterial color="#f97316" roughness={0.4} />
      </mesh>
      <mesh position={[0.4, 1.9, -1.98]}>
        <circleGeometry args={[0.25, 32]} />
        <meshStandardMaterial color="#fff7ed" />
      </mesh>

      {/* Thảm tròn màu cam nhạt dưới bàn */}
      <mesh position={[0, 0.09, 0]} receiveShadow>
        <cylinderGeometry args={[1.65, 1.65, 0.02, 48]} />
        <meshStandardMaterial color="#fed7aa" roughness={0.9} />
      </mesh>

      {/* Bàn ăn mặt trắng bóng */}
      <group position={[0, 0.08, 0]}>
        <mesh position={[0, 0.78, 0]} castShadow receiveShadow>
          <boxGeometry args={[2.1, 0.09, 1.35]} />
          <meshStandardMaterial color="#ffffff" roughness={0.2} metalness={0.05} />
        </mesh>
        {/* 4 chân bàn */}
        {[
          [-0.9, 0.38, -0.52],
          [0.9, 0.38, -0.52],
          [-0.9, 0.38, 0.52],
          [0.9, 0.38, 0.52],
        ].map((pos, idx) => (
          <mesh key={idx} position={pos} castShadow>
            <cylinderGeometry args={[0.04, 0.03, 0.76, 16]} />
            <meshStandardMaterial color="#ea580c" roughness={0.4} />
          </mesh>
        ))}

        {/* Bát đồ ăn trung tâm lơ lửng nhẹ */}
        <Float speed={2} rotationIntensity={0.15} floatIntensity={0.12}>
          <group position={[0, 0.94, 0]}>
            {/* Thân bát trắng */}
            <mesh castShadow>
              <cylinderGeometry args={[0.28, 0.16, 0.18, 32]} />
              <meshStandardMaterial color="#ffffff" roughness={0.15} />
            </mesh>
            {/* Nước dùng / món ăn cam ấm */}
            <mesh position={[0, 0.07, 0]}>
              <cylinderGeometry args={[0.25, 0.25, 0.03, 32]} />
              <meshStandardMaterial color="#f97316" roughness={0.2} />
            </mesh>
          </group>
        </Float>

        {/* Đĩa phụ 2 bên */}
        <mesh position={[-0.62, 0.85, 0.15]} castShadow>
          <cylinderGeometry args={[0.18, 0.14, 0.04, 24]} />
          <meshStandardMaterial color="#ffedd5" roughness={0.2} />
        </mesh>
        <mesh position={[0.62, 0.85, -0.12]} castShadow>
          <cylinderGeometry args={[0.18, 0.14, 0.04, 24]} />
          <meshStandardMaterial color="#ffedd5" roughness={0.2} />
        </mesh>

        {/* Hơi nước bốc lên */}
        <SteamParticles />
      </group>

      {/* 4 Ghế ăn xếp quanh bàn */}
      <DiningChair position={[-0.5, 0.08, -0.92]} rotation={[0, 0, 0]} />
      <DiningChair position={[0.5, 0.08, -0.92]} rotation={[0, 0, 0]} />
      <DiningChair position={[-0.5, 0.08, 0.92]} rotation={[0, Math.PI, 0]} />
      <DiningChair position={[0.5, 0.08, 0.92]} rotation={[0, Math.PI, 0]} />

      {/* Đèn thả trần phát sáng ấm */}
      <group position={[0, 2.55, 0]}>
        <mesh position={[0, 0.35, 0]}>
          <cylinderGeometry args={[0.015, 0.015, 0.7, 8]} />
          <meshStandardMaterial color="#44403c" />
        </mesh>
        <mesh castShadow>
          <coneGeometry args={[0.42, 0.32, 32, 1, true]} />
          <meshStandardMaterial color="#f97316" side={THREE.DoubleSide} roughness={0.3} />
        </mesh>
        <mesh position={[0, -0.05, 0]}>
          <sphereGeometry args={[0.12, 16, 16]} />
          <meshStandardMaterial
            color="#fff7ed"
            emissive="#fb923c"
            emissiveIntensity={2.2}
          />
        </mesh>
        <pointLight position={[0, -0.25, 0]} intensity={3.5} distance={6} color="#ffedd5" />
      </group>
    </group>
  );
}

export default function DiningRoom3D() {
  const [isInteracting, setIsInteracting] = useState(false);

  return (
    <WebGLFallbackBoundary>
      <div
        className="relative h-[420px] sm:h-[520px] w-full rounded-3xl overflow-hidden bg-gradient-to-br from-orange-50 via-white to-orange-100/70 border border-orange-200/70 shadow-2xl shadow-orange-500/10"
        onPointerDown={() => setIsInteracting(true)}
        onPointerUp={() => setIsInteracting(false)}
      >
        <Canvas shadows dpr={[1, 2]} camera={{ position: [4.8, 3.6, 5.2], fov: 38 }}>
          <ambientLight intensity={0.7} />
          <directionalLight
            position={[5, 8, 5]}
            intensity={1.3}
            castShadow
            shadow-mapSize={[1024, 1024]}
          />
          <RoomModel />
          <ContactShadows
            position={[0, -0.78, 0]}
            opacity={0.35}
            scale={8}
            blur={2.4}
            far={3}
          />
          <Environment preset="apartment" />
          <OrbitControls
            enableZoom={false}
            enablePan={false}
            minPolarAngle={Math.PI / 4}
            maxPolarAngle={Math.PI / 2.2}
            minAzimuthAngle={-Math.PI / 3}
            maxAzimuthAngle={Math.PI / 3}
          />
        </Canvas>

        {/* Nhãn hướng dẫn tương tác */}
        <div className="pointer-events-none absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-white/80 backdrop-blur-md px-4 py-1.5 text-xs font-medium text-stone-700 shadow-sm border border-orange-100">
          {isInteracting ? "Đang xoay không gian 3D..." : "Kéo để xoay gian phòng 3D"}
        </div>
      </div>
    </WebGLFallbackBoundary>
  );
}
