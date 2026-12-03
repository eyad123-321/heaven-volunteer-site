---
name: 3d-liquid-ui
description: Build interactive websites featuring real-time 3D scenes, WebGL shaders, glassmorphism, and fluid liquid UI animations. Use when designing modern landing pages, spatial interfaces, or creative web experiences.
---

# 3D & Liquid UI Design System

When asked to build or style a website with 3D elements and liquid UI, follow this stack and design workflow:

## 1. Core Tech Stack
- **Framework**: React (Next.js or Vite) with TypeScript and Tailwind CSS.
- **3D Engine**: Three.js with `@react-three/fiber` and `@react-three/drei`.
- **Motion & Scroll**: `framer-motion` for UI transitions and `gsap` (`ScrollTrigger`) for scroll-linked 3D camera/object animations.
- **Shaders & Liquid Effects**: Custom GLSL fragment shaders or SVG `feTurbulence` + `feDisplacementMap` filters for liquid distortion.

## 2. Liquid UI & Glassmorphism Rules
- **Frosted Liquid Glass**: Layer semi-transparent backgrounds (`bg-white/10` or `bg-black/20`), heavy backdrop blur (`backdrop-blur-xl`), subtle specular inner borders (`border border-white/20`), and soft outer drop shadows.
- **Fluid Shapes & Metaballs**: Use organic border-radius morphing (`border-radius: 60% 40% 30% 70% / 60% 30% 70% 40%`), SVG gooey filters (`feColorMatrix` alpha contrast), or WebGL fluid/mesh gradients for backgrounds and interactive buttons.
- **Tactile Micro-interactions**: Give buttons and cards spring-based physics (`stiffness: 300, damping: 20`) and cursor-tracking radial glow highlights.

## 3. 3D Scene Best Practices
- **Lighting & Materials**: Always include an `<Environment>` preset (e.g., `city`, `studio`, or `sunset`) alongside `MeshPhysicalMaterial` (`transmission`, `ior`, `thickness`, `roughness: 0.1`) to achieve realistic liquid-glass or chrome refractions.
- **Performance**: Wrap 3D canvases in `<Suspense>`, clamp device pixel ratio (`dpr={[1, 2]}`), and dispose of geometries/materials on unmount.
- **Interactivity**: Bind subtle mouse parallax or scroll progress to the 3D mesh rotation/position so the scene feels alive without blocking DOM readability.

## 4. Layout & Contrast
- Ensure all text layered over 3D canvases or liquid shaders maintains high contrast (WCAG AA+) using subtle text shadows or dark/light frosted containers.
- Keep the DOM cleanly separated from the `<Canvas>` (use `pointer-events-none` on decorative background canvases).
