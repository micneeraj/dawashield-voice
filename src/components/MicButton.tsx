import { useRef, type CSSProperties } from "react";
import { motion } from "framer-motion";
import { Mic, Square } from "lucide-react";
import { cx } from "./ui";
import { createPressGesture, type PressHandlers } from "../lib/voiceFlow";

// Stops the iPhone long-press menu and text selection on the mic.
export const NO_MENU: CSSProperties = {
  WebkitTouchCallout: "none",
  WebkitUserSelect: "none",
  userSelect: "none",
  touchAction: "none",
};

/** Tap (press under 400 ms) or press-and-hold (400 ms or more) on the mic.
 *  The handlers decide what happens; this component only reads the pointer. */
export function MicButton({
  listening,
  holding = false,
  label,
  size = 168,
  onTap,
  onHoldStart,
  onHoldEnd,
}: {
  listening: boolean;
  holding?: boolean;
  label: string;
  size?: number;
  onTap: () => void;
  onHoldStart: () => void;
  onHoldEnd: () => void;
}) {
  // Latest handlers, so the gesture (created once) always calls the current ones.
  const handlers = useRef<PressHandlers>({ onTap, onHoldStart, onHoldEnd });
  handlers.current = { onTap, onHoldStart, onHoldEnd };
  const gesture = useRef<ReturnType<typeof createPressGesture> | null>(null);
  if (!gesture.current) {
    gesture.current = createPressGesture({
      onTap: () => handlers.current.onTap(),
      onHoldStart: () => handlers.current.onHoldStart(),
      onHoldEnd: () => handlers.current.onHoldEnd(),
    });
  }
  const g = gesture.current;
  return (
    <div className="relative grid place-items-center select-none" style={{ width: size + 100, height: size + 100, ...NO_MENU }}>
      {(listening || holding) ? (
        <>
          <span className="ring-pulse absolute rounded-full border-2 border-cta" style={{ width: size, height: size }} aria-hidden />
          <span className="ring-pulse delay absolute rounded-full border-2 border-cta" style={{ width: size, height: size }} aria-hidden />
        </>
      ) : (
        <>
          <span className="breathe delay absolute rounded-full bg-sand/70" style={{ width: size + 84, height: size + 84 }} aria-hidden />
          <span className="breathe absolute rounded-full bg-sand" style={{ width: size + 42, height: size + 42 }} aria-hidden />
        </>
      )}
      {holding && <span className="absolute rounded-full ring-4 ring-ink" style={{ width: size + 24, height: size + 24 }} aria-hidden />}
      <motion.button
        type="button"
        whileTap={{ scale: 0.96 }}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          g.down(listening);
        }}
        onPointerUp={() => g.up()}
        onPointerLeave={() => g.leave()}
        onPointerCancel={() => g.cancel()}
        // Pointer presses are handled above. A click with no pointer (keyboard Enter / Space) is a tap.
        onClick={(e) => { if (e.detail === 0) onTap(); }}
        onContextMenu={(e) => e.preventDefault()}
        draggable={false}
        aria-label={label}
        aria-pressed={listening}
        data-testid="mic"
        className={cx("relative grid place-items-center rounded-full text-white shadow-rest", listening ? "bg-cta-deep" : "bg-cta hover:bg-cta-deep")}
        style={{ width: size, height: size, ...NO_MENU }}
      >
        {listening ? <Square size={size * 0.26} fill="currentColor" /> : <Mic size={size * 0.36} strokeWidth={1.8} />}
      </motion.button>
    </div>
  );
}
