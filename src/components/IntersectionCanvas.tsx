import { useEffect, useRef } from 'react';
import { CANVAS_SIZE } from '../simulation/constants';
import { renderIntersectionScene } from '../simulation/canvasRenderer';
import { TrafficEngine, type AmbulancePassedEvent } from '../simulation/trafficEngine';
import type { IntersectionState } from '../types/v2i';

interface IntersectionCanvasProps {
  intersectionState: IntersectionState;
  onStatsUpdate: (stats: { activeVehicles: number; averageWaitSec: number }) => void;
  onAmbulancePassed: (event: AmbulancePassedEvent) => void;
}

export function IntersectionCanvas({
  intersectionState,
  onStatsUpdate,
  onAmbulancePassed,
}: IntersectionCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TrafficEngine | null>(null);

  const stateRef = useRef(intersectionState);
  stateRef.current = intersectionState;

  const statsCbRef = useRef(onStatsUpdate);
  statsCbRef.current = onStatsUpdate;

  const ambCbRef = useRef(onAmbulancePassed);
  ambCbRef.current = onAmbulancePassed;

  useEffect(() => {
    if (!engineRef.current) {
      engineRef.current = new TrafficEngine();
    }
    const engine = engineRef.current;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animationFrameId = 0;
    let lastTimestamp = performance.now();
    let statsAccumulator = 0;
    let pixelSize = 720;
    let dpr = 1;

    const updateCanvasResolution = () => {
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const squareSize = Math.max(280, Math.floor(Math.min(rect.width, rect.height)));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      pixelSize = squareSize;
      canvas.width = Math.floor(squareSize * dpr);
      canvas.height = Math.floor(squareSize * dpr);
      canvas.style.width = `${squareSize}px`;
      canvas.style.height = `${squareSize}px`;
    };

    updateCanvasResolution();

    const observer = new ResizeObserver(() => {
      updateCanvasResolution();
    });
    if (containerRef.current) {
      observer.observe(containerRef.current);
    }

    const loop = (now: number) => {
      const dt = Math.max(0.001, (now - lastTimestamp) / 1000);
      lastTimestamp = now;

      const tickResult = engine.tick(dt, stateRef.current);

      if (tickResult.ambulancePassed) {
        ambCbRef.current(tickResult.ambulancePassed);
      }

      statsAccumulator += dt;
      if (statsAccumulator >= 0.25) {
        statsAccumulator = 0;
        statsCbRef.current({
          activeVehicles: tickResult.activeVehicles,
          averageWaitSec: tickResult.averageWaitSec,
        });
      }

      const scale = (pixelSize * dpr) / CANVAS_SIZE;
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      renderIntersectionScene(ctx, engine, stateRef.current, now / 1000);

      animationFrameId = window.requestAnimationFrame(loop);
    };

    animationFrameId = window.requestAnimationFrame(loop);

    return () => {
      window.cancelAnimationFrame(animationFrameId);
      observer.disconnect();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative flex h-full w-full items-center justify-center overflow-hidden rounded-2xl border border-slate-800/80 bg-[#0b0f17] p-2 shadow-[0_0_60px_rgba(0,0,0,0.6)]"
    >
      {/* Top-Left Canvas HUD Badge */}
      <div className="pointer-events-none absolute top-3.5 left-3.5 z-10 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 rounded-lg border border-slate-700/60 bg-[#0d131f]/85 px-2.5 py-1.5 backdrop-blur-md">
          <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
          <span className="font-mono-tech text-[11px] font-semibold tracking-wider text-slate-200">
            V2I DİJİTAL İKİZ • 60 FPS
          </span>
        </div>
        <div className="hidden items-center gap-2 rounded-lg border border-slate-800/80 bg-[#0d131f]/80 px-2.5 py-1.5 text-[11px] text-slate-400 backdrop-blur-md sm:flex">
          <span className="font-mono-tech text-slate-200">ŞERİT A:</span> Dikey (K-G)
          <span className="text-slate-600">|</span>
          <span className="font-mono-tech text-slate-200">ŞERİT B:</span> Yatay (D-B)
        </div>
      </div>

      {/* Bottom-Left Compact Legend */}
      <div className="pointer-events-none absolute bottom-3.5 left-3.5 z-10 hidden items-center gap-3 rounded-lg border border-slate-800/80 bg-[#0d131f]/85 px-3 py-1.5 text-[11px] text-slate-400 backdrop-blur-md md:flex">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-3.5 rounded-sm bg-slate-400" /> Sedan / SUV
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm bg-sky-500" /> Otobüs
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm border border-red-500 bg-white shadow-[0_0_8px_rgba(239,68,68,0.6)]" />
          <span className="font-medium text-slate-200">Ambulans</span>
        </span>
      </div>

      <canvas
        ref={canvasRef}
        className="block rounded-xl"
        aria-label="Akıllı kavşak 2D simülasyon sahnesi"
      />
    </div>
  );
}
