import { useEffect, useRef } from 'react';

interface NodeParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  tone: 'cyan' | 'amber' | 'rose' | 'indigo' | 'emerald';
}

const NODE_COLORS: Record<NodeParticle['tone'], { fill: string; strokeRgb: string }> = {
  cyan: { fill: 'rgba(6, 182, 212, 0.52)', strokeRgb: '8, 145, 178' },
  indigo: { fill: 'rgba(99, 102, 241, 0.48)', strokeRgb: '79, 70, 229' },
  rose: { fill: 'rgba(244, 63, 94, 0.46)', strokeRgb: '225, 29, 72' },
  amber: { fill: 'rgba(245, 158, 11, 0.50)', strokeRgb: '217, 119, 6' },
  emerald: { fill: 'rgba(16, 185, 129, 0.46)', strokeRgb: '5, 150, 105' },
};

const TONE_CYCLE: NodeParticle['tone'][] = ['cyan', 'indigo', 'rose', 'amber', 'emerald'];

export function ScienceCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let animationId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let mouseX = -9999;
    let mouseY = -9999;
    let frame = 0;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const nodeCount = Math.min(54, Math.max(28, Math.floor((width * height) / 32000)));
    const nodes: NodeParticle[] = Array.from({ length: nodeCount }, (_, idx) => ({
      x: Math.random() * width,
      y: Math.random() * height,
      vx: (Math.random() - 0.5) * 0.28,
      vy: (Math.random() - 0.5) * 0.28,
      radius: idx % 5 === 0 ? 2.8 : idx % 2 === 0 ? 2.0 : 1.5,
      tone: TONE_CYCLE[idx % TONE_CYCLE.length],
    }));

    const onMouseMove = (e: MouseEvent) => {
      mouseX = e.clientX;
      mouseY = e.clientY;
    };

    const draw = () => {
      frame += 0.003;
      ctx.clearRect(0, 0, width, height);

      // Subtle architectural coordinate grid
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.035)';
      ctx.lineWidth = 1;
      const gridStep = 96;
      ctx.beginPath();
      for (let x = 0; x < width; x += gridStep) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
      }
      for (let y = 0; y < height; y += gridStep) {
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
      }
      ctx.stroke();

      // Slowly rotating multi-chromatic orbital arcs
      ctx.save();
      const rot = prefersReducedMotion ? 0 : frame;
      ctx.strokeStyle = 'rgba(8, 145, 178, 0.13)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.ellipse(width * 0.84, height * 0.22, 270, 112, -0.35 + rot * 0.4, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(225, 29, 72, 0.11)';
      ctx.beginPath();
      ctx.ellipse(width * 0.84, height * 0.22, 195, 78, 0.48 - rot * 0.55, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(79, 70, 229, 0.10)';
      ctx.beginPath();
      ctx.ellipse(width * 0.14, height * 0.78, 230, 96, 0.28 + rot * 0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Molecular synaptic links
      const maxDist = 152;
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        if (!prefersReducedMotion) {
          a.x += a.vx;
          a.y += a.vy;
          if (a.x < 0 || a.x > width) a.vx *= -1;
          if (a.y < 0 || a.y > height) a.vy *= -1;
        }

        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist < maxDist) {
            const alpha = (1 - dist / maxDist) * 0.18;
            ctx.strokeStyle = `rgba(${NODE_COLORS[a.tone].strokeRgb}, ${alpha})`;
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }

        // Gentle pointer attraction halo
        const md = Math.hypot(a.x - mouseX, a.y - mouseY);
        if (md < 165) {
          const alpha = (1 - md / 165) * 0.28;
          ctx.strokeStyle = `rgba(${NODE_COLORS[a.tone].strokeRgb}, ${alpha})`;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(mouseX, mouseY);
          ctx.stroke();
        }
      }

      // Nodes
      for (const n of nodes) {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
        ctx.fillStyle = NODE_COLORS[n.tone].fill;
        ctx.fill();
      }

      if (!prefersReducedMotion) {
        animationId = window.requestAnimationFrame(draw);
      }
    };

    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    draw();

    return () => {
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
      if (animationId) window.cancelAnimationFrame(animationId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="no-print fixed inset-0 z-0 pointer-events-none opacity-90"
    />
  );
}
