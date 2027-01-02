// Inline SVG illustrations: no external assets.

export interface Palette {
  skyTop: string;
  skyBottom: string;
  orb: string;
  orbGlow: string;
  hillFar: string;
  hillNear: string;
  silhouette: string;
  orbY: number;
}

function acacia(x: number, y: number, s: number, fill: string): string {
  return `
    <g transform="translate(${x} ${y}) scale(${s})" fill="${fill}" stroke="${fill}">
      <path d="M0 0 C1 -12 2 -22 1 -30 M1 -24 C-4 -34 -10 -40 -18 -46 M1 -26 C6 -36 12 -42 20 -48 M1 -30 C1 -40 2 -46 2 -54"
            fill="none" stroke-width="2.6" stroke-linecap="round"/>
      <ellipse cx="-16" cy="-48" rx="20" ry="5" stroke="none"/>
      <ellipse cx="16" cy="-50" rx="24" ry="5.5" stroke="none"/>
      <ellipse cx="0" cy="-55" rx="26" ry="5" stroke="none"/>
    </g>`;
}

function grassTufts(y: number, count: number, width: number, fill: string, seed: number): string {
  let out = '';
  let r = seed;
  const rand = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < count; i++) {
    const x = rand() * width;
    const h = 5 + rand() * 9;
    out += `<path d="M${x} ${y} l-3 ${-h} l3 ${h * 0.4} l2 ${-h * 1.2} l1 ${h * 1.2} l3 ${-h * 0.8} l-1 ${h * 0.8}z" fill="${fill}"/>`;
  }
  return out;
}

export function pawPrint(fill: string): string {
  return `
    <svg viewBox="0 0 64 64" aria-hidden="true" class="paw"><g fill="${fill}">
      <ellipse cx="32" cy="42" rx="14" ry="12"/>
      <ellipse cx="14" cy="26" rx="6" ry="8" transform="rotate(-18 14 26)"/>
      <ellipse cx="25" cy="15" rx="6" ry="8" transform="rotate(-6 25 15)"/>
      <ellipse cx="39" cy="15" rx="6" ry="8" transform="rotate(6 39 15)"/>
      <ellipse cx="50" cy="26" rx="6" ry="8" transform="rotate(18 50 26)"/>
    </g></svg>`;
}

export function cardScene(id: string, p: Palette): string {
  const sky = `sky-${id}`;
  const glow = `glow-${id}`;
  return `
    <svg class="scene" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="${sky}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="${p.skyTop}"/>
          <stop offset="1" stop-color="${p.skyBottom}"/>
        </linearGradient>
        <radialGradient id="${glow}">
          <stop offset="0" stop-color="${p.orbGlow}" stop-opacity="0.85"/>
          <stop offset="1" stop-color="${p.orbGlow}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="320" height="200" fill="url(#${sky})"/>
      <circle class="orb-glow" cx="214" cy="${p.orbY}" r="70" fill="url(#${glow})"/>
      <circle cx="214" cy="${p.orbY}" r="22" fill="${p.orb}"/>
      <path d="M0 150 C40 132 90 140 130 146 C180 152 230 128 320 140 V200 H0Z" fill="${p.hillFar}"/>
      ${acacia(72, 152, 1.15, p.silhouette)}
      ${acacia(268, 146, 0.7, p.silhouette)}
      <path d="M0 170 C60 160 120 168 170 172 C230 176 270 162 320 166 V200 H0Z" fill="${p.hillNear}"/>
      ${grassTufts(172, 26, 320, p.silhouette, id.length * 97)}
      <rect y="176" width="320" height="24" fill="${p.silhouette}"/>
    </svg>`;
}

export function heroScene(): string {
  return `
    <svg viewBox="0 0 1440 560" preserveAspectRatio="xMidYMax slice">
      <defs>
        <linearGradient id="hero-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#0d1a13"/>
          <stop offset="0.35" stop-color="#3d3a22"/>
          <stop offset="0.7" stop-color="#c7782f"/>
          <stop offset="1" stop-color="#f3c66d"/>
        </linearGradient>
        <radialGradient id="hero-sun">
          <stop offset="0" stop-color="#fff1c4"/>
          <stop offset="0.25" stop-color="#ffd27a" stop-opacity="0.9"/>
          <stop offset="1" stop-color="#ffb24a" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1440" height="560" fill="url(#hero-sky)"/>
      <circle class="hero-sun-glow" cx="980" cy="430" r="360" fill="url(#hero-sun)"/>
      <circle cx="980" cy="430" r="92" fill="#ffe7a8"/>
      <g class="birds" fill="none" stroke="#2a2212" stroke-width="2.4" stroke-linecap="round">
        <path d="M300 170 q10 -9 20 0 q10 -9 20 0"/>
        <path d="M352 196 q7 -6 14 0 q7 -6 14 0"/>
        <path d="M268 210 q6 -5 12 0 q6 -5 12 0"/>
      </g>
      <path d="M0 470 C180 430 360 450 540 462 C760 476 920 420 1120 438 C1260 450 1360 440 1440 446 V560 H0Z" fill="#6b4a22" opacity="0.85"/>
      ${acacia(220, 474, 3.2, '#1a160c')}
      ${acacia(1240, 452, 2.1, '#1a160c')}
      ${acacia(720, 470, 1.2, '#2a2110')}
      <path d="M0 505 C220 488 420 500 640 508 C880 516 1100 492 1440 500 V560 H0Z" fill="#1d2414"/>
      ${grassTufts(512, 120, 1440, '#121a0f', 7)}
      <rect y="520" width="1440" height="40" fill="#0d1a13"/>
    </svg>`;
}
