import { useEffect } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useStore } from "../lib/store";

export default function Toast() {
  const { toast, clearToast } = useStore();
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(clearToast, toast.kind === "error" ? 6500 : 2600);
    return () => clearTimeout(t);
  }, [toast, clearToast]);
  return (
    <AnimatePresence>
      {toast && (
        <motion.div key={toast.id} className="fixed left-4 right-4 z-[70] max-w-[480px] mx-auto"
          style={{ top: "max(env(safe-area-inset-top), 12px)" }}
          initial={{ y: -40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -40, opacity: 0 }}>
          <button onClick={clearToast} className={`w-full text-left px-4 py-3 rounded-2xl text-[14px] font-semibold leading-snug shadow-2xl border ${
            toast.kind === "error" ? "bg-[#2A0F16] border-rose-400/30 text-rose-100" : "bg-[#0F2A22] border-emerald-400/30 text-emerald-100"}`}>
            {toast.text}
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
