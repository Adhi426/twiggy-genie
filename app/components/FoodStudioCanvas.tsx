"use client";

import Image from "next/image";
import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import {
    ContactShadows,
    Environment,
    Float,
    Lightformer,
    OrbitControls,
    useGLTF,
} from "@react-three/drei";
import * as THREE from "three";

export type PlateStyle = "brass" | "ceramic" | "slate" | "wood" | "leaf";

interface FoodStudioCanvasProps {
    imageUrl: string;
    modelUrl?: string;
    plateStyle?: PlateStyle;
    accentColor?: string;
    steam?: boolean;
    compact?: boolean;
}

function GltfDishMesh({ modelUrl }: { modelUrl: string }) {
    const { scene } = useGLTF(modelUrl);
    const cloned = useMemo(() => scene.clone(), [scene]);
    const ref = useRef<THREE.Group>(null);

    useFrame((_, delta) => {
        if (ref.current) {
            ref.current.rotation.y += delta * 0.25;
        }
    });

    return (
        <Float speed={1.4} rotationIntensity={0.1} floatIntensity={0.2}>
            <group ref={ref}>
                <primitive object={cloned} scale={1.4} position={[0, -0.25, 0]} />
            </group>
        </Float>
    );
}

const PLATE_PALETTES: Record<
    PlateStyle,
    { base: string; rim: string; metalness: number; roughness: number }
> = {
    brass: {
        base: "#c89b3c",
        rim: "#e2bf65",
        metalness: 0.78,
        roughness: 0.28,
    },
    ceramic: {
        base: "#f8f4ed",
        rim: "#e6dcd0",
        metalness: 0.05,
        roughness: 0.18,
    },
    slate: {
        base: "#2d3035",
        rim: "#434850",
        metalness: 0.15,
        roughness: 0.65,
    },
    wood: {
        base: "#8d623e",
        rim: "#6e492c",
        metalness: 0.04,
        roughness: 0.62,
    },
    leaf: {
        base: "#2f6b3c",
        rim: "#3f874d",
        metalness: 0.08,
        roughness: 0.36,
    },
};

function createPlateNoiseTexture(style: PlateStyle): THREE.CanvasTexture | null {
    if (typeof document === "undefined") return null;
    const canvas = document.createElement("canvas");
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, 256, 256);

    if (style === "wood") {
        for (let y = 0; y < 256; y += 3) {
            const shade = 110 + Math.sin(y * 0.14) * 24 + (Math.random() - 0.5) * 18;
            ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
            ctx.fillRect(0, y, 256, 3);
        }
    } else if (style === "brass") {
        for (let r = 128; r > 0; r -= 2) {
            const shade = 122 + Math.sin(r * 0.45) * 14;
            ctx.strokeStyle = `rgb(${shade},${shade},${shade})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(128, 128, r, 0, Math.PI * 2);
            ctx.stroke();
        }
    } else if (style === "leaf") {
        ctx.strokeStyle = "rgba(180,180,180,0.45)";
        ctx.lineWidth = 2;
        for (let i = 0; i < 256; i += 14) {
            ctx.beginPath();
            ctx.moveTo(0, i);
            ctx.lineTo(256, i + 18);
            ctx.stroke();
        }
    } else {
        for (let i = 0; i < 650; i++) {
            const x = Math.random() * 256;
            const y = Math.random() * 256;
            const shade = 115 + Math.random() * 28;
            ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
            ctx.fillRect(x, y, 2, 2);
        }
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    return texture;
}

function SteamWisps() {
    const groupRef = useRef<THREE.Group>(null);
    const wisps = useMemo(
        () =>
            Array.from({ length: 12 }, (_, idx) => ({
                x: Math.cos(idx * 1.9) * (0.28 + (idx % 3) * 0.22),
                z: Math.sin(idx * 2.1) * (0.28 + (idx % 3) * 0.22),
                speed: 0.28 + (idx % 4) * 0.08,
                phase: idx * 0.55,
                size: 0.16 + (idx % 3) * 0.06,
            })),
        []
    );

    useFrame((state) => {
        if (!groupRef.current) return;
        const t = state.clock.elapsedTime;
        groupRef.current.children.forEach((child, idx) => {
            const wisp = wisps[idx];
            if (!wisp) return;
            const cycle = ((t * wisp.speed + wisp.phase) % 2.2) / 2.2;
            child.position.set(
                wisp.x + Math.sin(t * 1.2 + wisp.phase) * 0.08,
                0.28 + cycle * 1.15,
                wisp.z + Math.cos(t * 0.9 + wisp.phase) * 0.08
            );
            const scale = wisp.size * (0.6 + cycle * 1.25);
            child.scale.set(scale, scale, scale);
            const mat = (child as THREE.Mesh).material as THREE.MeshStandardMaterial;
            if (mat) {
                mat.opacity = Math.sin(cycle * Math.PI) * 0.17;
            }
        });
    });

    return (
        <group ref={groupRef}>
            {wisps.map((_, idx) => (
                <mesh key={idx}>
                    <sphereGeometry args={[1, 10, 10]} />
                    <meshStandardMaterial
                        color="#fff7ee"
                        transparent
                        opacity={0.12}
                        depthWrite={false}
                        roughness={1}
                    />
                </mesh>
            ))}
        </group>
    );
}

function DishTurntable({
    imageUrl,
    plateStyle = "ceramic",
    accentColor = "#ff7043",
    steam = true,
}: {
    imageUrl: string;
    plateStyle: PlateStyle;
    accentColor: string;
    steam: boolean;
}) {
    const [photoTexture, setPhotoTexture] = useState<THREE.Texture | null>(null);
    const groupRef = useRef<THREE.Group>(null);
    const palette = PLATE_PALETTES[plateStyle];

    const bumpTexture = useMemo(() => createPlateNoiseTexture(plateStyle), [plateStyle]);

    useEffect(() => {
        let active = true;
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin("anonymous");
        loader.load(
            imageUrl,
            (tex) => {
                if (!active) {
                    tex.dispose();
                    return;
                }
                tex.colorSpace = THREE.SRGBColorSpace;
                tex.anisotropy = 4;
                setPhotoTexture(tex);
            },
            undefined,
            () => {
                if (active) setPhotoTexture(null);
            }
        );
        return () => {
            active = false;
        };
    }, [imageUrl]);

    useEffect(() => {
        return () => {
            bumpTexture?.dispose();
        };
    }, [bumpTexture]);

    useEffect(() => {
        return () => {
            photoTexture?.dispose();
        };
    }, [photoTexture]);

    useFrame((state, delta) => {
        if (groupRef.current) {
            groupRef.current.rotation.y += delta * 0.22;
            groupRef.current.rotation.x =
                0.08 + Math.sin(state.clock.elapsedTime * 0.7) * 0.03;
        }
    });

    return (
        <Float speed={1.5} rotationIntensity={0.15} floatIntensity={0.28}>
            <group ref={groupRef} position={[0, -0.05, 0]}>
                {/* Pedestal base ring */}
                <mesh position={[0, -0.26, 0]} castShadow receiveShadow>
                    <cylinderGeometry args={[1.18, 1.32, 0.14, 64]} />
                    <meshStandardMaterial
                        color={palette.rim}
                        metalness={palette.metalness * 0.85}
                        roughness={palette.roughness + 0.08}
                        bumpMap={bumpTexture ?? undefined}
                        bumpScale={0.015}
                    />
                </mesh>

                {/* Accent LED-like thin under-rim */}
                <mesh position={[0, -0.17, 0]} rotation={[Math.PI / 2, 0, 0]}>
                    <torusGeometry args={[1.38, 0.022, 16, 80]} />
                    <meshStandardMaterial
                        color={accentColor}
                        emissive={accentColor}
                        emissiveIntensity={0.35}
                        roughness={0.35}
                        metalness={0.2}
                    />
                </mesh>

                {/* Outer contoured platter */}
                <mesh position={[0, -0.08, 0]} castShadow receiveShadow>
                    <cylinderGeometry args={[1.92, 1.54, 0.2, 64]} />
                    <meshStandardMaterial
                        color={palette.base}
                        metalness={palette.metalness}
                        roughness={palette.roughness}
                        bumpMap={bumpTexture ?? undefined}
                        bumpScale={0.02}
                    />
                </mesh>

                {/* Sculpted raised rim */}
                <mesh
                    position={[0, 0.04, 0]}
                    rotation={[Math.PI / 2, 0, 0]}
                    castShadow
                    receiveShadow
                >
                    <torusGeometry args={[1.82, 0.11, 24, 96]} />
                    <meshStandardMaterial
                        color={palette.rim}
                        metalness={palette.metalness}
                        roughness={Math.max(0.14, palette.roughness - 0.06)}
                        bumpMap={bumpTexture ?? undefined}
                        bumpScale={0.012}
                    />
                </mesh>

                {/* Inner recessed well dish photography disc */}
                <mesh
                    position={[0, 0.045, 0]}
                    rotation={[-Math.PI / 2, 0, 0]}
                    receiveShadow
                >
                    <circleGeometry args={[1.69, 72]} />
                    {photoTexture ? (
                        <meshStandardMaterial
                            map={photoTexture}
                            roughness={0.38}
                            metalness={0.04}
                        />
                    ) : (
                        <meshStandardMaterial
                            color="#e7d9c6"
                            roughness={0.5}
                        />
                    )}
                </mesh>

                {/* Subtle glossy food dome glaze highlight */}
                <mesh position={[0, 0.052, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[1.56, 1.71, 64]} />
                    <meshStandardMaterial
                        color={palette.rim}
                        transparent
                        opacity={0.35}
                        roughness={0.18}
                        metalness={palette.metalness}
                    />
                </mesh>

                {/* Decorative floating spice/herb garnish ring (subtle ceramic bowls) */}
                {[0, 1, 2].map((i) => {
                    const angle = (i / 3) * Math.PI * 2 + 0.5;
                    return (
                        <group
                            key={i}
                            position={[
                                Math.cos(angle) * 2.18,
                                -0.14 + Math.sin(i * 1.7) * 0.06,
                                Math.sin(angle) * 2.18,
                            ]}
                        >
                            <mesh castShadow>
                                <sphereGeometry args={[0.075, 16, 16]} />
                                <meshStandardMaterial
                                    color={i === 0 ? accentColor : i === 1 ? "#65a765" : "#e8b44c"}
                                    roughness={0.32}
                                    metalness={0.18}
                                />
                            </mesh>
                        </group>
                    );
                })}

                {steam && <SteamWisps />}
            </group>
        </Float>
    );
}

class CanvasErrorBoundary extends Component<
    { fallback: React.ReactNode; children: React.ReactNode },
    { hasError: boolean }
> {
    constructor(props: { fallback: React.ReactNode; children: React.ReactNode }) {
        super(props);
        this.state = { hasError: false };
    }

    static getDerivedStateFromError() {
        return { hasError: true };
    }

    componentDidCatch() {
        // Gracefully degrade to high-resolution photo.
    }

    render() {
        if (this.state.hasError) return this.props.fallback;
        return this.props.children;
    }
}

export default function FoodStudioCanvas({
    imageUrl,
    modelUrl,
    plateStyle = "ceramic",
    accentColor = "#ff7043",
    steam = true,
    compact = false,
}: FoodStudioCanvasProps) {
    const [contextLost, setContextLost] = useState(false);

    const photoFallback = (
        <div className="studio-photo-fallback" style={{ position: "relative" }}>
            <Image
                src={imageUrl}
                alt="Dish showcase"
                fill
                sizes="(max-width: 960px) 100vw, 720px"
                className="object-cover"
            />
        </div>
    );

    if (contextLost) {
        return photoFallback;
    }

    return (
        <CanvasErrorBoundary fallback={photoFallback}>
            <div className={`studio-canvas-shell ${compact ? "is-compact" : ""}`}>
                <Canvas
                    shadows
                    dpr={[1, 2]}
                    camera={{ position: [0, 3.3, 4.1], fov: compact ? 38 : 35 }}
                    onCreated={({ gl }) => {
                        gl.domElement.addEventListener("webglcontextlost", (e) => {
                            e.preventDefault();
                            setContextLost(true);
                        });
                    }}
                >
                    <ambientLight intensity={0.45} />
                    <directionalLight
                        position={[4, 7, 4]}
                        intensity={1.55}
                        castShadow
                        shadow-mapSize={[1024, 1024]}
                        color="#fff8ef"
                    />
                    <directionalLight
                        position={[-4, 3, -3]}
                        intensity={0.55}
                        color="#ffd8b4"
                    />

                    {/* Zero-CDN procedural Studio HDRI Lightformers */}
                    <Environment resolution={256} frames={1}>
                        <Lightformer
                            form="ring"
                            intensity={1.8}
                            position={[0, 6, 0]}
                            rotation={[Math.PI / 2, 0, 0]}
                            scale={8}
                            color="#fff4e6"
                        />
                        <Lightformer
                            form="rect"
                            intensity={1.4}
                            position={[5, 3, 2]}
                            rotation={[0, -Math.PI / 3, 0]}
                            scale={[4, 2, 1]}
                            color="#ffffff"
                        />
                        <Lightformer
                            form="circle"
                            intensity={1.2}
                            position={[-4, 2, -3]}
                            scale={4}
                            color="#ffcab0"
                        />
                    </Environment>

                    <Suspense fallback={null}>
                        {modelUrl ? (
                            <GltfDishMesh modelUrl={modelUrl} />
                        ) : (
                            <DishTurntable
                                imageUrl={imageUrl}
                                plateStyle={plateStyle}
                                accentColor={accentColor}
                                steam={steam}
                            />
                        )}
                    </Suspense>

                    <ContactShadows
                        position={[0, -0.58, 0]}
                        opacity={0.34}
                        scale={7}
                        blur={2.4}
                        far={3}
                        color="#3b2615"
                    />

                    <OrbitControls
                        enablePan={false}
                        enableZoom={!compact}
                        minDistance={3.2}
                        maxDistance={6.8}
                        minPolarAngle={0.35}
                        maxPolarAngle={Math.PI / 2.25}
                    />
                </Canvas>
            </div>
        </CanvasErrorBoundary>
    );
}
