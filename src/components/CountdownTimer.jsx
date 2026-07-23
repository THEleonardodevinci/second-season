import { useEffect, useState } from "react";

// Ticks every second toward `target` (epoch ms). onExpire fires once at 0.
export default function CountdownTimer({ target, onExpire, label }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (target && now >= target) onExpire?.();
  }, [now, target]); // eslint-disable-line
  const remain = Math.max(0, (target || 0) - now);
  const m = Math.floor(remain / 60000);
  const s = Math.floor((remain % 60000) / 1000);
  return (
    <span className="digits">
      {label && <span className="muted" style={{ marginRight: 8 }}>{label}</span>}
      {m}:{String(s).padStart(2, "0")}
    </span>
  );
}
