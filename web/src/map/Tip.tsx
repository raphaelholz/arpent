import { useLayoutEffect, useRef, type ReactNode } from "react";

const GAP = 14, EDGE = 8;

/** Infobulle près du pointeur, toujours entière dans la carte. */
export function Tip({ x, y, children }: { x: number; y: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const tip = box.current!, room = tip.offsetParent!;
    const left = Math.max(EDGE, Math.min(x + GAP, room.clientWidth - tip.offsetWidth - EDGE));
    const below = y + GAP + tip.offsetHeight + EDGE <= room.clientHeight;
    tip.style.transform = `translate(${left}px, ${below ? y + GAP : Math.max(EDGE, y - GAP - tip.offsetHeight)}px)`;
  });
  return <div ref={box} className="tip num">{children}</div>;
}
