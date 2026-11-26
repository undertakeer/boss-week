/* Эффекты удара: вылетающая цифра, разлёт частиц, вспышка экрана.
   На чистом CSS: десятки частиц анимирует сам браузер, без JS на каждом кадре. */

export function FloatNum({ fx }) {
  const color = fx.kind === "heal" ? "#7CFF6B" : fx.kind === "shield" ? "#9BE7FF" : fx.crit ? "#FFD23C" : "#FFFFFF";
  const big = fx.crit || fx.kill;
  return (
    <div className="absolute left-0 right-0 top-[40%] flex justify-center pointer-events-none z-10">
      <div
        className="fx-float text-center whitespace-nowrap"
        style={{
          color,
          "--dx": `${fx.dx}px`,
          "--rot": `${fx.dx > 0 ? 6 : -6}deg`,
          "--s1": big ? 1.7 : 1.3,
          "--s2": big ? 1.15 : 1,
          "--dur": big ? "1.25s" : ".95s",
        }}
      >
        {fx.label && (
          <div className="font-display text-[13px] font-black tracking-wider neon-text" style={{ color }}>{fx.label}</div>
        )}
        <div
          className={`font-display font-black tabular leading-none ${big ? "text-[54px]" : "text-[40px]"}`}
          style={{ textShadow: `0 0 18px ${color}, 0 3px 0 rgba(0,0,0,.6)`, WebkitTextStroke: "1.5px rgba(0,0,0,.35)" }}
        >
          {fx.text}
        </div>
      </div>
    </div>
  );
}

export function Burst({ fx }) {
  const n = fx.n || 14;
  const heal = fx.kind === "heal";
  const s = fx.kind === "kill" ? 10 : 7;
  return (
    <div className="absolute left-1/2 top-[45%] pointer-events-none z-10">
      {Array.from({ length: n }, (_, i) => {
        const a = (Math.PI * 2 * i) / n + (fx.seed || 0);
        const dist = (fx.power || 90) * (0.55 + ((i * 37) % 10) / 20);
        const c = fx.colors[i % fx.colors.length];
        const style = heal
          ? { "--sx": `${Math.cos(a) * 110}px`, "--sy": `${80 + Math.sin(a) * 30}px`, "--ex": `${Math.cos(a) * 20}px`, animationDelay: `${i * 0.02}s` }
          : { "--tx": `${Math.cos(a) * dist}px`, "--ty": `${Math.sin(a) * dist + 30}px`, "--r": `${Math.round(a * 90)}deg`, "--dur": fx.kind === "kill" ? "1.3s" : ".7s" };
        return (
          <span
            key={i}
            className={`absolute rounded-full ${heal ? "fx-rise" : "fx-spark"}`}
            style={{
              width: i % 3 ? s : s * 1.6, height: i % 3 ? s : s * 0.45, left: -s / 2, top: -s / 2,
              background: c, boxShadow: `0 0 10px ${c}`, ...style,
            }}
          />
        );
      })}
    </div>
  );
}

export function Flash({ flash }) {
  if (!flash) return null;
  return (
    <div
      key={flash.id}
      className="fx-flash fixed inset-0 z-40 pointer-events-none"
      style={{
        background: `radial-gradient(circle at 50% 28%, ${flash.color}, transparent 70%)`,
        "--o": flash.strong ? 0.75 : 0.45,
        "--dur": flash.strong ? ".7s" : ".38s",
      }}
    />
  );
}
