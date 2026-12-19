"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ChevronLeft, ChevronRight, Maximize, Minimize } from "lucide-react";
import Deck from "@/components/Deck";
import s from "@/components/Deck.module.css";

function Presentation() {
  const query = useSearchParams();
  const [index, setIndex] = useState(() =>
    Math.max(0, Math.min(5, (parseInt(query.get("page") || "1", 10) || 1) - 1)),
  );
  const [visible, setVisible] = useState(true);
  const [full, setFull] = useState(false);

  useEffect(() => {
    let timer = window.setTimeout(() => setVisible(false), 2500);
    function reveal() {
      setVisible(true);
      clearTimeout(timer);
      timer = window.setTimeout(() => setVisible(false), 1800);
    }
    function navigate(e: KeyboardEvent) {
      if (e.key === "ArrowRight") setIndex((i) => Math.min(5, i + 1));
      if (e.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1));
    }
    function sync() {
      setFull(!!document.fullscreenElement);
    }
    document.addEventListener("keydown", navigate);
    document.addEventListener("pointermove", reveal);
    document.addEventListener("pointerdown", reveal);
    document.addEventListener("fullscreenchange", sync);
    return () => {
      document.removeEventListener("keydown", navigate);
      document.removeEventListener("pointermove", reveal);
      document.removeEventListener("pointerdown", reveal);
      document.removeEventListener("fullscreenchange", sync);
      clearTimeout(timer);
    };
  }, []);
  return (
    <main className={s.stage}>
      <div className={s.frame}>
        <Deck index={index} />
      </div>
      <nav
        className={s.controls}
        aria-label="スライド操作"
        data-visible={visible}
      >
        <button
          disabled={!index}
          aria-label="前のスライド"
          onClick={() => setIndex(index - 1)}
        >
          <ChevronLeft />
        </button>
        <span aria-live="polite">{index + 1} / 6</span>
        <button
          disabled={index === 5}
          aria-label="次のスライド"
          onClick={() => setIndex(index + 1)}
        >
          <ChevronRight />
        </button>
        <button
          aria-label={full ? "全画面表示を解除" : "全画面表示"}
          onClick={() =>
            full
              ? document.exitFullscreen()
              : document.documentElement.requestFullscreen()
          }
        >
          {full ? <Minimize /> : <Maximize />}
        </button>
      </nav>
    </main>
  );
}

export default function Slides() {
  return (
    <Suspense>
      <Presentation />
    </Suspense>
  );
}
