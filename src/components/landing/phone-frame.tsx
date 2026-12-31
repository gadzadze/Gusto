import type { ReactNode } from "react";

/**
 * A thin silver phone around a 390x790 screen. Every measure follows the frame's own width
 * (container units in landing.css), so it looks the same at 90px and at 300px.
 */
export function PhoneFrame({ children, dimmed = false }: { children: ReactNode; dimmed?: boolean }) {
  return (
    <div className="phone">
      <div className="phone-body">
        <div className={`phone-screen${dimmed ? " dimmed" : ""}`}>
          <i aria-hidden />
          {children}
        </div>
      </div>
    </div>
  );
}
