import { useEffect, useRef } from 'react';
import * as THREE from 'three';

export default function ThreeScene() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let animId = 0;
    let renderer;

    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 100);
      camera.position.set(0, 0.2, 9.5);

      const rig = new THREE.Group();
      scene.add(rig);

      // Luxury Materials: Obsidian Titanium & Brushed Champagne Gold
      const obsidianMat = new THREE.MeshStandardMaterial({
        color: 0x171a26,
        metalness: 0.72,
        roughness: 0.28,
      });
      const darkChassisMat = new THREE.MeshStandardMaterial({
        color: 0x0d0f18,
        metalness: 0.85,
        roughness: 0.22,
      });
      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xd4af37,
        metalness: 0.9,
        roughness: 0.2,
      });
      const glassNodeMat = new THREE.MeshStandardMaterial({
        color: 0x22293d,
        metalness: 0.45,
        roughness: 0.18,
        transparent: true,
        opacity: 0.88,
      });

      const makeScreenMaterial = (w, h, mode) => {
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        ctx.fillStyle = '#090b12';
        ctx.fillRect(0, 0, w, h);

        // Subtle header bar
        ctx.fillStyle = '#121624';
        ctx.fillRect(0, 0, w, 34);
        ctx.fillStyle = '#d4af37';
        ctx.beginPath();
        ctx.arc(20, 17, 4, 0, Math.PI * 2);
        ctx.fill();

        if (mode === 'laptop') {
          // Architectural code & analytics blocks
          ctx.fillStyle = 'rgba(212, 175, 55, 0.14)';
          ctx.fillRect(22, 52, w * 0.42, h * 0.42);
          ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
          ctx.lineWidth = 2;
          ctx.strokeRect(22, 52, w * 0.42, h * 0.42);

          for (let i = 0; i < 8; i++) {
            const y = 58 + i * 26;
            const len = 40 + ((i * 53) % 140);
            ctx.fillStyle = i % 3 === 0 ? '#d4af37' : i % 2 === 0 ? '#c4c8d4' : '#3a4258';
            ctx.fillRect(w * 0.48, y, Math.min(len, w * 0.46), 8);
          }

          // Bottom telemetry bars
          for (let b = 0; b < 6; b++) {
            const bh = 28 + ((b * 31) % 68);
            ctx.fillStyle = b === 4 ? '#d4af37' : '#262d42';
            ctx.fillRect(26 + b * 36, h - 22 - bh, 22, bh);
          }
        } else {
          // Mobile app interface preview
          ctx.fillStyle = '#161b2b';
          ctx.fillRect(16, 50, w - 32, 74);
          ctx.fillStyle = '#d4af37';
          ctx.fillRect(26, 64, 70, 10);
          ctx.fillStyle = '#c4c8d4';
          ctx.fillRect(26, 86, w - 60, 7);

          for (let r = 0; r < 4; r++) {
            ctx.fillStyle = '#121624';
            ctx.fillRect(16, 140 + r * 48, w - 32, 36);
            ctx.fillStyle = r === 0 ? '#d4af37' : '#4a536b';
            ctx.fillRect(28, 154 + r * 48, 84, 8);
          }
        }

        const tex = new THREE.CanvasTexture(c);
        tex.anisotropy = 4;
        return new THREE.MeshBasicMaterial({ map: tex });
      };

      const parts = [];
      const addPart = (geo, mat, toPos, fromPos, toRot = [0, 0, 0]) => {
        const mesh = new THREE.Mesh(geo, mat);
        mesh.userData = {
          to: new THREE.Vector3(...toPos),
          from: new THREE.Vector3(...fromPos),
          toRot: new THREE.Euler(...toRot),
        };
        rig.add(mesh);
        parts.push(mesh);
        return mesh;
      };

      // Flagship Laptop Assembly
      addPart(new THREE.BoxGeometry(3.6, 2.25, 0.1), darkChassisMat, [0, 0.45, 0], [0, 3.8, -3]);
      addPart(new THREE.BoxGeometry(3.64, 2.29, 0.04), goldMat, [0, 0.45, -0.04], [-2.5, 2.6, -2]);
      addPart(new THREE.BoxGeometry(3.32, 1.98, 0.02), makeScreenMaterial(512, 320, 'laptop'), [0, 0.45, 0.06], [-3.5, 1.2, 2.5]);
      addPart(new THREE.BoxGeometry(3.85, 0.12, 2.15), obsidianMat, [0, -0.78, 1.02], [0, -3.4, 2], [0.06, 0, 0]);
      addPart(new THREE.BoxGeometry(3.1, 0.03, 1.1), goldMat, [0, -0.7, 0.85], [3.5, -2.5, 2]);

      // Flagship Smartphone Assembly
      addPart(new THREE.BoxGeometry(0.92, 1.78, 0.09), darkChassisMat, [2.15, -0.1, 1.55], [5.2, 0.4, 3.2], [0, -0.25, 0]);
      addPart(new THREE.BoxGeometry(0.95, 1.81, 0.03), goldMat, [2.15, -0.1, 1.51], [5.5, -1.2, 3], [0, -0.25, 0]);
      addPart(new THREE.BoxGeometry(0.82, 1.64, 0.02), makeScreenMaterial(200, 400, 'phone'), [2.14, -0.1, 1.61], [4.4, 3.4, 4.2], [0, -0.25, 0]);

      // Modular Cloud / SQL Server Nodes
      [0, 1, 2].forEach((i) => {
        addPart(
          new THREE.BoxGeometry(0.86, 0.3, 0.86),
          i === 1 ? goldMat : glassNodeMat,
          [-2.35, -0.65 + i * 0.46, 0.35],
          [-5.2, i * 2.1 - 2, 2.2]
        );
      });

      // Orbital Precision Ring
      const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.018, 16, 120), goldMat);
      orbitRing.rotation.x = Math.PI * 0.42;
      orbitRing.userData = {
        to: new THREE.Vector3(0, 0.1, 0.4),
        from: new THREE.Vector3(0, -4, -3),
        toRot: new THREE.Euler(Math.PI * 0.42, 0.2, 0),
      };
      rig.add(orbitRing);
      parts.push(orbitRing);

      // Subtle Luxury Dust / Starfield
      const starCount = 320;
      const starPositions = new Float32Array(starCount * 3);
      for (let i = 0; i < starCount * 3; i++) {
        starPositions[i] = (Math.random() - 0.5) * 24;
      }
      const starGeo = new THREE.BufferGeometry();
      starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
      const stars = new THREE.Points(
        starGeo,
        new THREE.PointsMaterial({ color: 0xe8cd78, size: 0.038, transparent: true, opacity: 0.55 })
      );
      scene.add(stars);

      // Studio Lighting
      scene.add(new THREE.AmbientLight(0xd0d6e8, 0.75));
      const keyLight = new THREE.DirectionalLight(0xfff5e0, 1.8);
      keyLight.position.set(4, 5, 6);
      scene.add(keyLight);

      const rimLight = new THREE.PointLight(0xd4af37, 2.6, 28);
      rimLight.position.set(-5, -1, 4);
      scene.add(rimLight);

      let isWide = window.innerWidth > 860;
      let mx = 0;
      let my = 0;
      let smoothScroll = 0;

      const onResize = () => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        isWide = w > 860;
      };
      onResize();

      const onPointerMove = (e) => {
        mx = e.clientX / window.innerWidth - 0.5;
        my = e.clientY / window.innerHeight - 0.5;
      };

      window.addEventListener('resize', onResize);
      window.addEventListener('pointermove', onPointerMove, { passive: true });

      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      const renderLoop = (now) => {
        const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        const targetScroll = Math.min(1, Math.max(0, window.scrollY / maxScroll));
        smoothScroll += (targetScroll - smoothScroll) * 0.065;

        const t = reduceMotion ? 0 : (now || 0) * 0.001;
        // Assemble hardware swiftly in the first 35% of scroll, then orbit gracefully
        const assembleProgress = reduceMotion ? 1 : Math.min(1, 0.42 + smoothScroll * 2.6);
        const eased = assembleProgress * assembleProgress * (3 - 2 * assembleProgress);

        for (let i = 0; i < parts.length; i++) {
          const p = parts[i];
          p.position.lerpVectors(p.userData.from, p.userData.to, eased);
          p.rotation.set(
            p.userData.toRot.x + (1 - eased) * (i % 3) * 0.6,
            p.userData.toRot.y + (1 - eased) * 1.4,
            p.userData.toRot.z
          );
        }

        // Scroll choreography across page sections
        const xOffset = isWide ? 2.15 * Math.cos(smoothScroll * Math.PI * 1.8) : 0;
        const yOffset = isWide ? 0.15 - smoothScroll * 0.4 : 1.55 - smoothScroll * 1.2;
        rig.position.set(xOffset, yOffset, -smoothScroll * 1.8);

        const baseScale = isWide ? 0.92 : Math.min(0.58, (window.innerWidth / window.innerHeight) * 1.15);
        rig.scale.setScalar(baseScale);

        rig.rotation.set(
          0.16 + my * 0.24,
          -0.32 + Math.sin(t * 0.45) * 0.1 + smoothScroll * 2.3 + mx * 0.42,
          0
        );

        orbitRing.rotation.z = t * 0.25 + smoothScroll * 1.5;
        stars.rotation.y = t * 0.015 + smoothScroll * 1.1;

        // Keep subtle visibility throughout the page without obscuring forms
        canvas.style.opacity = String(Math.max(0.24, 1 - smoothScroll * 0.72));

        renderer.render(scene, camera);
        animId = requestAnimationFrame(renderLoop);
      };

      animId = requestAnimationFrame(renderLoop);

      return () => {
        cancelAnimationFrame(animId);
        window.removeEventListener('resize', onResize);
        window.removeEventListener('pointermove', onPointerMove);
        renderer.dispose();
      };
    } catch {
      canvas.style.display = 'none';
    }
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 1,
      }}
    />
  );
}
