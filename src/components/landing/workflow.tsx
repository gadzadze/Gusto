"use client";

import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";

export type WorkflowStep = { title: string; body: string; screen: ReactNode };

const STEP_MS = 5000;
const ARROWS: Record<string, number> = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 };

/**
 * Steps on one side, the screen of the open step on the other. While it is on screen it moves on by itself;
 * it waits under the pointer or keyboard focus, stops for good once a step is chosen, and never starts under
 * reduced motion.
 */
export function Workflow({ id, title, body, steps, kind }: { id: string; title: string; body: string; steps: WorkflowStep[]; kind: "supplier" | "buyer" }) {
  const uid = useId();
  const root = useRef<HTMLElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const [current, setCurrent] = useState(0);
  const [visible, setVisible] = useState(false);
  const [paused, setPaused] = useState(false);
  const [chosen, setChosen] = useState(false);

  useEffect(() => {
    if (!root.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.5 });
    observer.observe(root.current);
    return () => observer.disconnect();
  }, []);

  const playing = visible && !paused && !chosen;
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => setCurrent((i) => (i + 1) % steps.length), STEP_MS);
    return () => clearInterval(timer);
  }, [playing, steps.length]);

  const choose = (index: number) => {
    setChosen(true);
    setCurrent(index);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const move = ARROWS[event.key];
    if (!move) return;
    event.preventDefault();
    const next = (current + move + steps.length) % steps.length;
    choose(next);
    tabs.current[next]?.focus();
  };

  return (
    <section
      ref={root}
      id={id}
      className={`flow ${kind}`}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="head">
        <h2>{title}</h2>
        <p>{body}</p>
      </div>
      <div className="steps" role="tablist" aria-orientation="vertical" aria-label={title} onKeyDown={onKeyDown}>
        {steps.map((step, i) => (
          <button
            key={i}
            ref={(el) => {
              tabs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={`${uid}-tab-${i}`}
            aria-controls={`${uid}-panel-${i}`}
            aria-selected={i === current}
            tabIndex={i === current ? 0 : -1}
            onClick={() => choose(i)}
          >
            <i aria-hidden>{i + 1}</i>
            <span>
              <b>{step.title}</b>
              <em>{step.body}</em>
            </span>
          </button>
        ))}
      </div>
      <div className="view">
        {steps.map((step, i) => (
          <div key={i} role="tabpanel" id={`${uid}-panel-${i}`} aria-labelledby={`${uid}-tab-${i}`} className={i === current ? "open" : undefined}>
            {step.screen}
          </div>
        ))}
      </div>
    </section>
  );
}
