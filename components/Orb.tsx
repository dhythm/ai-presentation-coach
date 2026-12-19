import { motion } from "motion/react";
export default function Orb({
  power = 0,
  thinking = false,
}: {
  power?: number;
  thinking?: boolean;
}) {
  return (
    <motion.div
      aria-hidden
      className="sphere"
      animate={{
        scale: 1 + power * 0.17,
        filter: thinking ? "hue-rotate(48deg)" : "hue-rotate(0deg)",
      }}
      transition={{ duration: 0.14 }}
    >
      <div className="glass" />
      <svg viewBox="0 0 100 100">
        {Array.from({ length: 44 }, (_, i) => (
          <path
            key={i}
            d={`M-5 ${35 + i * 0.6} C 25 ${84 - i * 1.7} 55 ${5 + i * 2.35} 105 ${42 - i * 0.3}`}
            fill="none"
            stroke="white"
            opacity={0.22 + Math.sin(i / 8) * 0.12}
            strokeWidth=".52"
          />
        ))}
      </svg>
    </motion.div>
  );
}
