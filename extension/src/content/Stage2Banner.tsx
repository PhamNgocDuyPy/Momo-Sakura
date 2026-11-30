import { motion, useReducedMotion } from "framer-motion";
import type { Stage2Event } from "../shared/types";
/** Provisional Stage 2 notice. Own fixed wording; nothing from the backend is echoed except tier/red_alert. */
export default function Stage2Banner({ event }: { event: Stage2Event }) {
  const reduced = useReducedMotion();
  if (event.red_alert || event.provisional_tier === "HARD_HOLD") {
    return (
      <motion.div
        role="alert"
        data-testid="stage2-red-alert"
        data-tier={event.provisional_tier}
        className="w-full rounded-btn bg-red-700 px-3 py-3 text-center text-base font-bold text-white"
        initial={{ opacity: 0, scale: 0.96 }}
        animate={
          reduced
            ? { opacity: 1, scale: 1 }
            : { opacity: 1, scale: 1, boxShadow: ["0 0 0 0 rgba(185,28,28,0.7)", "0 0 0 10px rgba(185,28,28,0)"] }
        }
        transition={{ duration: 0.3, boxShadow: { duration: 1.2, repeat: Infinity } }}
      >
        Cảnh báo: phát hiện dấu hiệu rủi ro cao. Đang phân tích sâu hơn…
      </motion.div>
    );
  }
  if (event.provisional_tier === "SOFT_FRICTION") {
    return (
      <motion.div
        role="status"
        data-testid="stage2-warning"
        data-tier={event.provisional_tier}
        className="w-full rounded-btn border border-caution-line bg-caution-bg px-3 py-3 text-center text-base font-semibold text-caution-text"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
      >
        Phát hiện dấu hiệu đáng ngờ. Đang phân tích sâu hơn…
      </motion.div>
    );
  }
  return null;
}