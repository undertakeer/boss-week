/* Босс рисуется из параметров: форма тела, глаза, рога, рот.
   mood: idle | hurt | heal | dead | win — меняет глаза и рот. */
import { useId } from "react";

const BODIES = {
  blob: "M28,132 C18,84 58,40 100,40 C142,40 182,84 172,132 C170,150 162,160 154,166 C150,178 140,180 136,170 C124,176 112,176 100,176 C84,176 70,176 60,170 C56,182 44,180 44,166 C34,158 29,147 28,132 Z",
  ghost: "M44,172 L44,96 C44,54 70,28 100,28 C130,28 156,54 156,96 L156,172 L141,159 L127,172 L113,159 L100,172 L87,159 L73,172 L59,159 Z",
  eye: "M100,32 C142,32 172,66 172,106 C172,146 142,178 100,178 C58,178 28,146 28,106 C28,66 58,32 100,32 Z",
  block: "M58,48 L142,48 C158,48 168,58 168,74 L168,152 C168,166 158,176 142,176 L58,176 C42,176 32,166 32,152 L32,74 C32,58 42,48 58,48 Z",
  round: "M100,40 C140,40 168,70 168,110 C168,150 140,178 100,178 C60,178 32,150 32,110 C32,70 60,40 100,40 Z",
  crown: "M100,52 C140,52 166,80 166,116 C166,152 140,178 100,178 C60,178 34,152 34,116 C34,80 60,52 100,52 Z",
  cloud: "M50,160 C22,160 18,122 44,114 C38,84 70,66 90,80 C98,52 140,50 150,82 C176,80 188,114 168,130 C184,150 164,172 142,164 L62,164 C57,164 53,163 50,160 Z",
  spiky: (() => {
    const pts = [];
    const n = 14;
    for (let i = 0; i < n * 2; i++) {
      const r = i % 2 ? 60 : 78;
      const a = (Math.PI * i) / n - Math.PI / 2;
      pts.push(`${(100 + r * Math.cos(a)).toFixed(1)},${(110 + r * Math.sin(a) * 0.92).toFixed(1)}`);
    }
    return `M${pts.join(" L")} Z`;
  })(),
};

const EYES = {
  1: [{ x: 100, y: 100, r: 30 }],
  2: [{ x: 76, y: 104, r: 15 }, { x: 124, y: 104, r: 15 }],
  3: [{ x: 68, y: 108, r: 12 }, { x: 100, y: 88, r: 13 }, { x: 132, y: 108, r: 12 }],
};

const HORNS = {
  1: [[100, 40, 0]],
  2: [[66, 52, -24], [134, 52, 24]],
  3: [[62, 56, -30], [100, 40, 0], [138, 56, 30]],
  4: [[52, 66, -40], [76, 46, -14], [124, 46, 14], [148, 66, 40]],
};

function Eye({ e, mood, c2, i }) {
  const { x, y, r } = e;
  if (mood === "dead") {
    const d = r * 0.7;
    return (
      <g stroke="#fff" strokeWidth={r > 20 ? 6 : 4.5} strokeLinecap="round">
        <line x1={x - d} y1={y - d} x2={x + d} y2={y + d} />
        <line x1={x + d} y1={y - d} x2={x - d} y2={y + d} />
      </g>
    );
  }
  if (mood === "hurt") {
    const d = r * 0.8;
    const dir = i % 2 ? -1 : 1;
    return (
      <polyline
        points={`${x - d},${y - d * 0.6 * dir} ${x + d * 0.4 * dir},${y} ${x - d},${y + d * 0.6 * dir}`}
        transform={dir === -1 ? `rotate(180 ${x} ${y})` : undefined}
        fill="none" stroke="#fff" strokeWidth={r > 20 ? 6 : 4.5} strokeLinecap="round" strokeLinejoin="round"
      />
    );
  }
  if (mood === "heal" || mood === "win") {
    return (
      <path d={`M${x - r * 0.9},${y + r * 0.2} Q${x},${y - r * 1.1} ${x + r * 0.9},${y + r * 0.2}`}
        fill="none" stroke="#fff" strokeWidth={r > 20 ? 6 : 4.5} strokeLinecap="round" />
    );
  }
  return (
    <g className="boss-eye" style={{ transformOrigin: `${x}px ${y}px` }}>
      <ellipse cx={x} cy={y} rx={r} ry={r * 1.05} fill="#fff" />
      <circle cx={x + r * 0.15} cy={y + r * 0.12} r={r * 0.55} fill={c2} />
      <circle cx={x + r * 0.15} cy={y + r * 0.12} r={r * 0.28} fill="#05050A" />
      <circle cx={x - r * 0.25} cy={y - r * 0.3} r={r * 0.2} fill="#fff" opacity=".9" />
    </g>
  );
}

function Mouth({ type, mood, color }) {
  const y = 146;
  const stroke = { fill: "none", stroke: "#05050A", strokeWidth: 5, strokeLinecap: "round" };
  if (mood === "dead") return <path d={`M80,${y + 4} Q100,${y - 6} 120,${y + 4}`} {...stroke} />;
  if (mood === "hurt") return <ellipse cx="100" cy={y} rx="11" ry="8" fill="#05050A" />;
  if (mood === "heal" || mood === "win") {
    return (
      <g>
        <path d={`M72,${y - 6} Q100,${y + 22} 128,${y - 6} Z`} fill="#05050A" />
        <path d={`M84,${y + 6} Q100,${y + 14} 116,${y + 6}`} fill={color} opacity=".8" />
      </g>
    );
  }
  switch (type) {
    case "sleepy": return <path d={`M86,${y} Q93,${y + 6} 100,${y} T114,${y}`} {...stroke} />;
    case "grin":
      return (
        <g>
          <path d={`M70,${y - 6} Q100,${y + 20} 130,${y - 6} Z`} fill="#05050A" />
          <path d={`M78,${y - 4} L84,${y + 3} L90,${y - 2} L96,${y + 5} L102,${y - 1} L108,${y + 5} L114,${y - 2} L120,${y + 3} L124,${y - 4}`} fill="none" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
        </g>
      );
    case "flat": return <line x1="82" y1={y} x2="118" y2={y} {...stroke} />;
    case "fangs":
      return (
        <g>
          <path d={`M72,${y - 4} Q100,${y + 16} 128,${y - 4}`} fill="#05050A" stroke="#05050A" strokeWidth="4" />
          <path d={`M84,${y} L89,${y + 12} L94,${y + 2} Z M106,${y + 2} L111,${y + 12} L116,${y} Z`} fill="#fff" />
        </g>
      );
    case "smirk": return <path d={`M80,${y + 2} Q104,${y + 10} 122,${y - 8}`} {...stroke} />;
    default: return null;
  }
}

export default function BossArt({ boss, mood = "idle", size = 180 }) {
  const uid = useId().replace(/:/g, "");
  const body = BODIES[boss.body] || BODIES.round;
  const horns = HORNS[boss.horns] || [];
  const eyes = EYES[boss.eyes] || EYES[2];
  const c1 = mood === "heal" ? "#7CFF6B" : boss.color;
  const c2 = boss.color2;
  const dead = mood === "dead";

  return (
    <svg
      viewBox="0 0 200 200"
      width={size}
      height={size}
      style={{
        overflow: "visible",
        filter: dead ? "grayscale(.85) brightness(.6)" : `drop-shadow(0 0 14px ${c1}aa) drop-shadow(0 0 36px ${c1}55)`,
        transition: "filter .25s",
      }}
      aria-hidden
    >
      <defs>
        <radialGradient id={`g${uid}`} cx="38%" cy="30%" r="80%">
          <stop offset="0%" stopColor="#fff" stopOpacity=".55" />
          <stop offset="18%" stopColor={c1} />
          <stop offset="100%" stopColor={c2} />
        </radialGradient>
        <linearGradient id={`h${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#fff" />
          <stop offset="100%" stopColor={c2} />
        </linearGradient>
      </defs>

      {/* рога позади тела */}
      {horns.map(([x, y, rot], i) => (
        <path key={i} d={`M${x - 11},${y + 14} L${x},${y - 26} L${x + 11},${y + 14} Z`}
          transform={`rotate(${rot} ${x} ${y})`} fill={`url(#h${uid})`} stroke="#05050A" strokeOpacity=".35" strokeWidth="2" />
      ))}

      <path d={body} fill={`url(#g${uid})`} stroke="#fff" strokeOpacity=".35" strokeWidth="2.5" />

      {/* швы дивана у голема, корона у королей */}
      {boss.body === "block" && (
        <g stroke="#05050A" strokeOpacity=".22" strokeWidth="3" fill="none">
          <path d="M32,124 Q100,134 168,124" />
          <circle cx="66" cy="160" r="3" fill="#05050A" fillOpacity=".3" />
          <circle cx="134" cy="160" r="3" fill="#05050A" fillOpacity=".3" />
        </g>
      )}
      {boss.body === "crown" && (
        <path d="M62,60 L70,22 L86,46 L100,14 L114,46 L130,22 L138,60 Z"
          fill="#FFD23C" stroke="#fff" strokeOpacity=".6" strokeWidth="2" style={{ filter: "drop-shadow(0 0 8px #FFD23C)" }} />
      )}
      {boss.body === "eye" && (
        <g stroke={c2} strokeWidth="4" strokeLinecap="round">
          {[-60, -35, -10, 15, 40].map((a) => {
            const r1 = 74, r2 = 92, rad = ((a - 90) * Math.PI) / 180;
            return <line key={a} x1={100 + r1 * Math.cos(rad)} y1={106 + r1 * Math.sin(rad)} x2={100 + r2 * Math.cos(rad)} y2={106 + r2 * Math.sin(rad)} />;
          })}
        </g>
      )}

      {/* блик */}
      <ellipse cx="72" cy="70" rx="20" ry="11" fill="#fff" opacity=".22" transform="rotate(-25 72 70)" />

      {eyes.map((e, i) => (
        <Eye key={i} e={boss.body === "eye" && boss.eyes === 1 ? { ...e, y: 104, r: 40 } : e} mood={mood} c2={c2} i={i} />
      ))}
      {boss.body !== "eye" && <Mouth type={boss.mouth} mood={mood} color={c1} />}
    </svg>
  );
}
