import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Award, Trophy, Star, Sparkles, X, ChevronRight } from "lucide-react";

interface CelebrationProps {
  isOpen: boolean;
  onClose: () => void;
  type: "badge" | "milestone";
  title: string;
  subtitle: string;
  description: string;
}

// Generate randomized confetti particles inside pure CSS/Motion
interface Particle {
  id: number;
  x: number;
  y: number;
  size: number;
  color: string;
  delay: number;
  duration: number;
  rotate: number;
}

const COLORS = ["#6366f1", "#a855f7", "#ec4899", "#f59e0b", "#10b981", "#3b82f6"];

export default function Celebration({
  isOpen,
  onClose,
  type,
  title,
  subtitle,
  description
}: CelebrationProps) {
  const [particles, setParticles] = useState<Particle[]>([]);

  // Generate confetti particles when opened
  useEffect(() => {
    if (isOpen) {
      const newParticles: Particle[] = Array.from({ length: 45 }).map((_, idx) => ({
        id: idx,
        x: Math.random() * 360 - 180, // Horizontal scatter
        y: Math.random() * -250 - 100, // Move upwards first
        size: Math.random() * 8 + 6,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
        delay: Math.random() * 0.2,
        duration: Math.random() * 1.5 + 1.2,
        rotate: Math.random() * 360
      }));
      setParticles(newParticles);

      // Play achievement audio if possible (mild synth bloop or beep)
      try {
        const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
        const now = ctx.currentTime;
        
        // Simple elegant 2-tone melodic beep
        const osc1 = ctx.createOscillator();
        const gain = ctx.createGain();
        osc1.type = "sine";
        osc1.frequency.setValueAtTime(523.25, now); // C5
        osc1.frequency.setValueAtTime(659.25, now + 0.12, 0.1); // E5
        osc1.frequency.setValueAtTime(783.99, now + 0.24, 0.15); // G5
        
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
        
        osc1.connect(gain);
        gain.connect(ctx.destination);
        osc1.start(now);
        osc1.stop(now + 0.8);
      } catch (e) {
        console.log("Audio celebration not supported or blocked by user gesture:", e);
      }
    }
  }, [isOpen]);

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[10000] flex items-center justify-center p-4">
          {/* Ambient Darkened Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/85 backdrop-blur-md cursor-pointer"
          />

          {/* Confetti Particle Emitters */}
          <div className="absolute pointer-events-none inset-0 flex items-center justify-center">
            {particles.map((p) => (
              <motion.div
                key={p.id}
                className="absolute rounded-sm"
                style={{
                  width: p.size,
                  height: p.size * (Math.random() > 0.5 ? 1.5 : 1), // some rectangular confetti
                  backgroundColor: p.color,
                }}
                initial={{ 
                  x: 0, 
                  y: 100, 
                  opacity: 1, 
                  scale: 0,
                  rotate: 0 
                }}
                animate={{
                  x: p.x,
                  y: p.y,
                  opacity: [1, 1, 0.8, 0],
                  scale: [0, 1.2, 1, 0.4],
                  rotate: p.rotate + 720
                }}
                transition={{
                  duration: p.duration,
                  delay: p.delay,
                  ease: "easeOut"
                }}
              />
            ))}
          </div>

          {/* Main Celebration Card Panel */}
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: 30 }}
            animate={{ 
              scale: 1, 
              opacity: 1, 
              y: 0,
              transition: { 
                type: "spring", 
                damping: 20, 
                stiffness: 300 
              }
            }}
            exit={{ scale: 0.92, opacity: 0, y: 15 }}
            className="relative max-w-md w-full bg-[#0c0c0e] border border-slate-800 rounded-3xl p-8 text-center shadow-[0_0_50px_rgba(99,102,241,0.15)] overflow-hidden"
          >
            {/* Top Close Button */}
            <button
              onClick={onClose}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-full transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Glowing Background Radial */}
            <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-48 h-48 bg-indigo-500/15 rounded-full blur-3xl pointer-events-none" />

            {/* Animated Header Badge or Trophy Graphic */}
            <div className="relative flex justify-center mb-6">
              <motion.div
                initial={{ rotate: -15, scale: 0.5 }}
                animate={{ 
                  rotate: [0, -10, 10, -5, 5, 0],
                  scale: 1,
                  transition: { delay: 0.15, duration: 0.8 }
                }}
                className={`w-20 h-20 rounded-2xl flex items-center justify-center relative ${
                  type === "badge" 
                    ? "bg-indigo-500/10 border border-indigo-500/30 text-indigo-400" 
                    : "bg-amber-500/10 border border-amber-500/30 text-amber-400"
                }`}
              >
                {type === "badge" ? (
                  <Award className="w-10 h-10 stroke-[2]" />
                ) : (
                  <Trophy className="w-10 h-10 stroke-[2]" />
                )}

                {/* Sparkling mini stars */}
                <motion.div
                  animate={{ scale: [1, 1.3, 1], opacity: [0.7, 1, 0.7] }}
                  transition={{ repeat: Infinity, duration: 1.5 }}
                  className="absolute -top-2 -right-2 text-amber-400"
                >
                  <Sparkles className="w-5 h-5 fill-amber-400/20" />
                </motion.div>
                <motion.div
                  animate={{ scale: [1.3, 1, 1.3], opacity: [1, 0.7, 1] }}
                  transition={{ repeat: Infinity, duration: 1.8, delay: 0.3 }}
                  className="absolute -bottom-1 -left-2 text-indigo-400"
                >
                  <Star className="w-4 h-4 fill-indigo-400/20" />
                </motion.div>
              </motion.div>
            </div>

            {/* Typography Content */}
            <motion.span
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0, transition: { delay: 0.25 } }}
              className={`text-[11px] font-black uppercase tracking-[0.2em] px-3.5 py-1.5 rounded-full border ${
                type === "badge"
                  ? "bg-indigo-500/10 text-indigo-300 border-indigo-500/20"
                  : "bg-amber-500/10 text-amber-300 border-amber-500/20"
              }`}
            >
              {title}
            </motion.span>

            <motion.h3
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0, transition: { delay: 0.35 } }}
              className="text-xl font-extrabold text-white mt-5 tracking-tight"
            >
              {subtitle}
            </motion.h3>

            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1, transition: { delay: 0.45 } }}
              className="text-slate-400 text-xs leading-relaxed mt-3 max-w-sm mx-auto"
            >
              {description}
            </motion.p>

            {/* CTA action button */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0, transition: { delay: 0.55 } }}
              className="mt-8"
            >
              <button
                type="button"
                onClick={onClose}
                className="w-full py-3 px-6 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-indigo-600/20 hover:shadow-indigo-600/35 hover:-translate-y-0.5 transition duration-200 cursor-pointer flex items-center justify-center gap-1"
              >
                <span>Continue Shielding</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </motion.div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
