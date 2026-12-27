import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { soundEngine } from '../../utils/soundEngine';

export function HospitalLoader({ onDone }: { onDone: () => void }) {
  const [pct, setPct] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const start = performance.now();
    const duration = 1100;
    let raf = 0;

    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      setPct(Math.round(p * 100));
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setDone(true);
        window.setTimeout(onDone, 400);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [onDone]);

  const handleSkip = () => {
    if (soundEngine.isEnabled()) soundEngine.playHeartbeat();
    setPct(100);
    setDone(true);
    onDone();
  };

  return (
    <AnimatePresence>
      {!done && (
        <motion.div
          initial={{ clipPath: 'circle(140% at 50% 50%)', opacity: 1 }}
          exit={{ clipPath: 'circle(0% at 50% 50%)', opacity: 0 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#030A18] text-white"
        >
          {/* Floating CSS Depth Particles */}
          <div className="pointer-events-none absolute inset-0 opacity-40">
            {[
              ['18%', '24%'], ['76%', '19%'], ['29%', '72%'], ['82%', '68%'],
              ['48%', '14%'], ['62%', '82%'], ['12%', '52%'], ['88%', '41%'],
            ].map(([left, top], i) => (
              <motion.span
                key={i}
                animate={{ y: [0, -14, 0], opacity: [0.3, 0.9, 0.3] }}
                transition={{ repeat: Infinity, duration: 2.6 + (i % 3) * 0.6 }}
                className="absolute h-1.5 w-1.5 rounded-full bg-cyan-300 shadow-[0_0_12px_#22D3EE]"
                style={{ left, top }}
              />
            ))}
          </div>

          <div className="relative flex h-44 w-44 items-center justify-center">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ repeat: Infinity, duration: 8, ease: 'linear' }}
              className="absolute inset-0 rounded-full border border-dashed border-cyan-400/35"
            />
            <motion.div
              animate={{ rotate: -360 }}
              transition={{ repeat: Infinity, duration: 5.5, ease: 'linear' }}
              className="absolute inset-4 rounded-full border border-sky-400/45 border-t-transparent"
            />
            <motion.div
              animate={{ scale: [1, 1.07, 1] }}
              transition={{ repeat: Infinity, duration: 1.5 }}
              className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-cyan-300/40 bg-gradient-to-br from-sky-500/30 to-violet-600/30 shadow-[0_0_32px_rgba(6,182,212,0.3)]"
            >
              <div className="h-8 w-2.5 rounded-full bg-cyan-300" />
              <div className="absolute h-2.5 w-8 rounded-full bg-white" />
            </motion.div>
          </div>

          <p className="mt-6 font-editorial text-4xl font-semibold tracking-tight text-white">MICRO360</p>
          <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.34em] text-cyan-300/85">
            Hospital Architecture & Ecosystem
          </p>

          <div className="mt-6 w-60">
            <div className="mb-1.5 flex items-center justify-between font-mono text-xs text-cyan-200">
              <span>BOOT // STAGE</span>
              <span>{String(pct).padStart(3, '0')}%</span>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-gradient-to-r from-sky-500 via-cyan-400 to-violet-500 transition-all duration-75"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handleSkip}
            className="mt-6 rounded-full border border-white/20 px-4 py-1.5 font-mono text-[10px] uppercase tracking-widest text-slate-300 hover:border-cyan-300 hover:text-white"
          >
            Enter Immediately →
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
