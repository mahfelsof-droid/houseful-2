/**
 * Generates original, deterministic SVG illustrations for each demo Space:
 * a house front (with a St.Gallen-style oriel window), a bedroom and a
 * shared kitchen. These are clearly labelled as illustrations in the UI —
 * they are NOT photos of the listed properties.
 *
 *   npx tsx scripts/gen-illustrations.ts
 */
import fs from "node:fs";
import path from "node:path";
import { SPACES } from "../data/spaces";

const OUT = path.join(process.cwd(), "public", "illustrations");
fs.mkdirSync(OUT, { recursive: true });

interface Pal {
  sky: string;
  wall: string;
  facade: string;
  roof: string;
  accent: string;
  accent2: string;
  wood: string;
  fabric: string;
  plant: string;
  hill: string;
}

const PALETTES: Pal[] = [
  { sky: "#DCEBEA", wall: "#F4ECDF", facade: "#EBD9C1", roof: "#9C4A32", accent: "#D9653B", accent2: "#1F4D3A", wood: "#C08A5B", fabric: "#E7B9A3", plant: "#4E7D5B", hill: "#A9C3A6" },
  { sky: "#E6E4F1", wall: "#EFEAF3", facade: "#D8DCE8", roof: "#5B5F7A", accent: "#E0A93B", accent2: "#2F4E6E", wood: "#B98B63", fabric: "#9DB3CF", plant: "#4F7A62", hill: "#B7C7B2" },
  { sky: "#F6E6D4", wall: "#F7EFE3", facade: "#F0D7B5", roof: "#7A3B2E", accent: "#1F4D3A", accent2: "#D9653B", wood: "#A8754E", fabric: "#F2C66D", plant: "#3F6E50", hill: "#C6CFA0" },
  { sky: "#D7E7F0", wall: "#EEF3F1", facade: "#C9DCD2", roof: "#3E5A50", accent: "#E07856", accent2: "#264653", wood: "#C49A6C", fabric: "#E9C46A", plant: "#2A6F57", hill: "#9DBFA8" },
  { sky: "#F3E1DA", wall: "#FAF1EA", facade: "#E9C6B6", roof: "#8E3B2F", accent: "#2E5E4E", accent2: "#C9A227", wood: "#B07A50", fabric: "#9EC1B5", plant: "#557A46", hill: "#BBCB9F" },
  { sky: "#E2EDE3", wall: "#F2F1E8", facade: "#DDE3C9", roof: "#6B5A3E", accent: "#C8553D", accent2: "#3A5A40", wood: "#BC8A5F", fabric: "#F4D6A0", plant: "#3A5A40", hill: "#A3B18A" },
  { sky: "#E9E3D8", wall: "#F6F1E7", facade: "#E6D3B3", roof: "#4A4E69", accent: "#D17A22", accent2: "#22223B", wood: "#A47551", fabric: "#C9ADA7", plant: "#4D7C59", hill: "#B5C49B" },
  { sky: "#DDEAF4", wall: "#F1F4F7", facade: "#D2DEE8", roof: "#7D4E3B", accent: "#E76F51", accent2: "#1D3557", wood: "#C2956B", fabric: "#F4A261", plant: "#2D6A4F", hill: "#A8C5A0" },
  { sky: "#F2E8CF", wall: "#FAF4E4", facade: "#EADBB0", roof: "#6A3E2F", accent: "#386641", accent2: "#BC4749", wood: "#A97C50", fabric: "#A7C957", plant: "#386641", hill: "#C2CF95" },
  { sky: "#E4E9F2", wall: "#F4F4F0", facade: "#E3D7C9", roof: "#3D405B", accent: "#E07A5F", accent2: "#3D405B", wood: "#B88B64", fabric: "#81B29A", plant: "#457B5F", hill: "#B2C6A5" },
  { sky: "#EDE7DF", wall: "#F7F2EC", facade: "#DCCBB8", roof: "#5E3023", accent: "#2A9D8F", accent2: "#5E3023", wood: "#B98A5E", fabric: "#E9C46A", plant: "#3B6E58", hill: "#ABC0A0" },
  { sky: "#D9E8E2", wall: "#EEF2EC", facade: "#CFDDCF", roof: "#2F3E46", accent: "#D4A373", accent2: "#354F52", wood: "#C49C74", fabric: "#E8B4A0", plant: "#52796F", hill: "#9DB5A0" },
  { sky: "#F4E3D7", wall: "#FBF3EC", facade: "#EDD0BC", roof: "#83402F", accent: "#335C67", accent2: "#E09F3E", wood: "#AD7A52", fabric: "#9E2A2B", plant: "#4A7856", hill: "#C3CDA2" },
  { sky: "#E1E8EE", wall: "#F3F3EF", facade: "#D6D2C4", roof: "#4F5D75", accent: "#EF8354", accent2: "#2D3142", wood: "#B48A60", fabric: "#BFC0C0", plant: "#4C7A5A", hill: "#AFC3A5" },
  { sky: "#EFE6DA", wall: "#F8F3EA", facade: "#E5D5BD", roof: "#6D4C3D", accent: "#1F4D3A", accent2: "#E3B23C", wood: "#BA8B5D", fabric: "#D9653B", plant: "#2F5D46", hill: "#B9C79E" },
  { sky: "#E3ECF3", wall: "#F1F5F4", facade: "#D5E1DF", roof: "#5A3E36", accent: "#F28F3B", accent2: "#2B4162", wood: "#C08F63", fabric: "#C8D5B9", plant: "#3E7158", hill: "#A6C2A9" },
];

function rng(seed: number) {
  let t = seed + 0x6d2b79f5;
  return () => {
    t = (t + 0x6d2b79f5) | 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

const W = 1200;
const H = 800;
const svg = (body: string, title: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${title}"><title>${title}</title>${body}</svg>\n`;

function hills(p: Pal, y: number, r: () => number) {
  const a = 40 + r() * 60;
  return `<path d="M0 ${y} C ${200} ${y - a}, ${380} ${y - a * 0.4}, ${600} ${y - a * 0.8} S ${1000} ${y - a * 1.2}, ${W} ${y - a * 0.5} L ${W} ${H} L 0 ${H} Z" fill="${p.hill}"/>`;
}

function facade(p: Pal, seed: number, name: string) {
  const r = rng(seed);
  const floors = 3 + Math.floor(r() * 2);
  const cols = 3 + Math.floor(r() * 2);
  const bw = 560;
  const bx = (W - bw) / 2 - 40;
  const fh = 118;
  const bh = floors * fh + 40;
  const by = 690 - bh;
  const hasErker = r() > 0.25;
  let s = `<rect width="${W}" height="${H}" fill="${p.sky}"/>`;
  s += `<circle cx="${980}" cy="${150}" r="56" fill="#FFF6DE" opacity=".9"/>`;
  s += hills(p, 560, r);
  s += `<path d="M0 600 C 300 560, 700 640, ${W} 585 L ${W} ${H} L 0 ${H} Z" fill="${p.plant}" opacity=".35"/>`;
  // neighbour
  s += `<rect x="${bx + bw + 10}" y="${by + 90}" width="260" height="${bh - 90}" fill="${p.wall}" />`;
  s += `<path d="M${bx + bw} ${by + 92} L${bx + bw + 140} ${by + 20} L${bx + bw + 290} ${by + 92} Z" fill="${p.roof}" opacity=".75"/>`;
  for (let i = 0; i < floors - 1; i++)
    for (let j = 0; j < 2; j++) s += `<rect x="${bx + bw + 50 + j * 110}" y="${by + 130 + i * fh}" width="56" height="74" rx="4" fill="${p.sky}" stroke="${p.wood}" stroke-width="6"/>`;
  // main building
  s += `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="${p.facade}"/>`;
  s += `<path d="M${bx - 24} ${by + 4} L${bx + bw / 2} ${by - 150} L${bx + bw + 24} ${by + 4} Z" fill="${p.roof}"/>`;
  s += `<rect x="${bx + bw / 2 - 34}" y="${by - 92}" width="68" height="72" rx="34" fill="${p.sky}" stroke="#fff" stroke-width="8"/>`;
  const colW = bw / cols;
  for (let f = 0; f < floors; f++) {
    for (let c = 0; c < cols; c++) {
      const wx = bx + c * colW + colW / 2 - 34;
      const wy = by + 40 + f * fh;
      const isDoor = f === floors - 1 && c === Math.floor(cols / 2);
      if (isDoor) {
        s += `<rect x="${wx - 4}" y="${wy + 2}" width="76" height="${fh - 4}" rx="38" fill="${p.accent2}"/>`;
        s += `<circle cx="${wx + 56}" cy="${wy + 70}" r="5" fill="${p.accent}"/>`;
        continue;
      }
      s += `<rect x="${wx}" y="${wy}" width="68" height="86" rx="6" fill="${p.sky}" stroke="#FFFFFF" stroke-width="7"/>`;
      s += `<line x1="${wx + 34}" y1="${wy}" x2="${wx + 34}" y2="${wy + 86}" stroke="#fff" stroke-width="4"/>`;
      s += `<rect x="${wx - 12}" y="${wy}" width="12" height="86" fill="${p.accent}" opacity=".85"/><rect x="${wx + 68}" y="${wy}" width="12" height="86" fill="${p.accent}" opacity=".85"/>`;
      if (r() > 0.6) s += `<rect x="${wx + 4}" y="${wy + 80}" width="60" height="14" rx="4" fill="${p.plant}"/><circle cx="${wx + 16}" cy="${wy + 78}" r="7" fill="${p.accent}"/><circle cx="${wx + 40}" cy="${wy + 76}" r="7" fill="#F2C66D"/>`;
    }
  }
  if (hasErker) {
    // St.Gallen-style oriel window
    const ex = bx + bw / 2 - 90;
    const ey = by + 22;
    s += `<path d="M${ex} ${ey + 12} h180 v${fh + 40} l-30 46 h-120 l-30 -46 Z" fill="${p.wood}"/>`;
    s += `<path d="M${ex - 8} ${ey + 12} L${ex + 90} ${ey - 26} L${ex + 188} ${ey + 12} Z" fill="${p.roof}"/>`;
    for (let k = 0; k < 3; k++) s += `<rect x="${ex + 18 + k * 50}" y="${ey + 34}" width="40" height="96" rx="4" fill="${p.sky}" stroke="#FFF6E6" stroke-width="5"/>`;
    s += `<path d="M${ex + 20} ${ey + fh + 66} h140" stroke="${p.accent2}" stroke-width="6" stroke-linecap="round"/>`;
  }
  // street, tree, bike
  s += `<rect x="0" y="690" width="${W}" height="110" fill="#D9D4CA"/><rect x="0" y="690" width="${W}" height="12" fill="#C7C0B3"/>`;
  s += `<rect x="150" y="520" width="16" height="175" fill="${p.wood}"/><circle cx="158" cy="500" r="80" fill="${p.plant}"/><circle cx="110" cy="540" r="50" fill="${p.plant}" opacity=".85"/>`;
  s += `<g stroke="${p.accent2}" stroke-width="6" fill="none"><circle cx="${bx + bw + 110}" cy="660" r="28"/><circle cx="${bx + bw + 190}" cy="660" r="28"/><path d="M${bx + bw + 110} 660 l30 -44 h40 l10 44 M${bx + bw + 140} 616 l-6 -14 h-14 M${bx + bw + 180} 616 l4 -16 h16"/></g>`;
  return svg(s, `Illustration: house front, ${name}`);
}

function room(p: Pal, seed: number, name: string) {
  const r = rng(seed + 11);
  let s = `<rect width="${W}" height="${H}" fill="${p.wall}"/>`;
  s += `<rect y="600" width="${W}" height="200" fill="${p.wood}"/>`;
  for (let i = 0; i < 10; i++) s += `<line x1="${i * 130}" y1="600" x2="${i * 130 - 60}" y2="800" stroke="#000" stroke-opacity=".06" stroke-width="4"/>`;
  // window with view
  const wx = 120;
  s += `<rect x="${wx}" y="120" width="320" height="360" rx="10" fill="${p.sky}" stroke="#FFFFFF" stroke-width="16"/>`;
  s += `<clipPath id="w"><rect x="${wx + 8}" y="128" width="304" height="344"/></clipPath><g clip-path="url(#w)">`;
  s += `<path d="M${wx} 360 C ${wx + 80} 300, ${wx + 200} 340, ${wx + 330} 300 L ${wx + 330} 480 L ${wx} 480 Z" fill="${p.hill}"/>`;
  for (let i = 0; i < 4; i++) {
    const hx = wx + 20 + i * 78;
    const hh = 60 + r() * 50;
    s += `<rect x="${hx}" y="${470 - hh}" width="56" height="${hh}" fill="${p.facade}"/><path d="M${hx - 6} ${472 - hh} l34 -28 l34 28 Z" fill="${p.roof}"/>`;
  }
  s += `</g><line x1="${wx + 160}" y1="120" x2="${wx + 160}" y2="480" stroke="#fff" stroke-width="10"/>`;
  s += `<rect x="${wx - 30}" y="110" width="40" height="400" rx="6" fill="${p.fabric}" opacity=".9"/><rect x="${wx + 310}" y="110" width="40" height="400" rx="6" fill="${p.fabric}" opacity=".9"/>`;
  // poster + shelf
  s += `<rect x="560" y="150" width="150" height="190" rx="4" fill="#fff"/><rect x="574" y="164" width="122" height="162" fill="${p.accent}"/><circle cx="635" cy="235" r="36" fill="${p.sky}"/><path d="M574 326 L630 260 L696 326 Z" fill="${p.accent2}"/>`;
  s += `<rect x="760" y="250" width="300" height="14" rx="4" fill="${p.wood}"/>`;
  const bookColors = [p.accent, p.accent2, p.fabric, "#F2C66D", p.plant];
  let bx = 780;
  for (let i = 0; i < 9; i++) {
    const w = 16 + Math.floor(r() * 12);
    const h = 60 + Math.floor(r() * 34);
    s += `<rect x="${bx}" y="${250 - h}" width="${w}" height="${h}" rx="2" fill="${bookColors[i % bookColors.length]}"/>`;
    bx += w + 4;
  }
  s += `<path d="M1010 250 q -10 -40 10 -60 q 20 20 10 60 Z" fill="${p.plant}"/>`;
  // bed
  s += `<rect x="520" y="470" width="560" height="150" rx="18" fill="${p.wood}"/>`;
  s += `<rect x="520" y="380" width="40" height="240" rx="12" fill="${p.wood}"/>`;
  s += `<rect x="560" y="440" width="510" height="110" rx="22" fill="#FFFFFF"/>`;
  s += `<rect x="700" y="430" width="380" height="130" rx="26" fill="${p.fabric}"/>`;
  s += `<path d="M700 470 h380" stroke="#fff" stroke-opacity=".5" stroke-width="6"/>`;
  s += `<rect x="580" y="410" width="130" height="64" rx="24" fill="#FFFDF8" stroke="${p.sky}" stroke-width="4"/>`;
  // rug + desk lamp + plant
  s += `<ellipse cx="420" cy="700" rx="230" ry="46" fill="${p.accent2}" opacity=".85"/><ellipse cx="420" cy="700" rx="180" ry="30" fill="none" stroke="${p.sky}" stroke-width="5" opacity=".7"/>`;
  s += `<rect x="190" y="560" width="30" height="80" rx="6" fill="${p.accent}"/><path d="M150 560 q 55 -110 110 0 Z" fill="${p.plant}"/><path d="M170 560 q 35 -150 70 0 Z" fill="${p.plant}" opacity=".8"/>`;
  s += `<rect x="1100" y="520" width="70" height="100" rx="8" fill="${p.wood}"/><path d="M1135 520 v-60 l-24 -30 h48 Z" fill="#F2C66D"/>`;
  return svg(s, `Illustration: furnished bedroom, ${name}`);
}

function living(p: Pal, seed: number, name: string) {
  const r = rng(seed + 23);
  let s = `<rect width="${W}" height="${H}" fill="${p.wall}"/>`;
  s += `<rect y="620" width="${W}" height="180" fill="${p.wood}" opacity=".85"/>`;
  // kitchen run
  s += `<rect x="60" y="420" width="560" height="200" fill="${p.accent2}"/>`;
  for (let i = 0; i < 4; i++) s += `<rect x="${76 + i * 136}" y="440" width="120" height="160" rx="6" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="4"/><rect x="${126 + i * 136}" y="460" width="20" height="5" rx="2" fill="#fff" opacity=".6"/>`;
  s += `<rect x="50" y="404" width="580" height="20" rx="4" fill="#EDE6DA"/>`;
  s += `<rect x="60" y="160" width="560" height="120" fill="${p.accent2}" opacity=".9"/>`;
  for (let i = 0; i < 4; i++) s += `<rect x="${76 + i * 136}" y="172" width="120" height="96" rx="6" fill="none" stroke="#fff" stroke-opacity=".25" stroke-width="4"/>`;
  // tiles
  for (let y = 290; y < 400; y += 28) for (let x = 60; x < 620; x += 40) s += `<rect x="${x + 2}" y="${y + 2}" width="36" height="24" fill="#fff" opacity=".55"/>`;
  // kettle, pots, jars
  s += `<path d="M150 404 v-46 q0 -22 22 -22 h40 q22 0 22 22 v46 Z" fill="${p.accent}"/><path d="M234 360 l20 -10" stroke="${p.accent}" stroke-width="8" stroke-linecap="round"/>`;
  for (let i = 0; i < 3; i++) s += `<rect x="${330 + i * 54}" y="${350 + (i % 2) * 10}" width="40" height="${54 - (i % 2) * 10}" rx="8" fill="#fff" opacity=".85"/><rect x="${330 + i * 54}" y="${350 + (i % 2) * 10}" width="40" height="12" rx="4" fill="${p.wood}"/>`;
  s += `<path d="M540 404 q -18 -60 0 -80 q 18 20 0 80 Z" fill="${p.plant}"/><path d="M540 404 q -40 -40 -20 -70 q 26 20 20 70 Z" fill="${p.plant}" opacity=".8"/>`;
  // pendant lamps
  for (const lx of [820, 1000]) s += `<line x1="${lx}" y1="0" x2="${lx}" y2="200" stroke="#3A3A3A" stroke-width="3"/><path d="M${lx - 50} 250 q 50 -70 100 0 Z" fill="#F2C66D"/><ellipse cx="${lx}" cy="252" rx="22" ry="6" fill="#FFF6DE"/>`;
  // table & chairs
  s += `<rect x="700" y="480" width="420" height="24" rx="8" fill="${p.wood}"/><rect x="730" y="504" width="18" height="140" fill="${p.wood}"/><rect x="1072" y="504" width="18" height="140" fill="${p.wood}"/>`;
  const chairCols = [p.accent, p.fabric, p.plant, p.accent2];
  [680, 1140].forEach((cx, i) => {
    const dir = i === 0 ? 1 : -1;
    s += `<path d="M${cx} 400 v240 M${cx} 540 h${50 * dir} v100" stroke="${chairCols[i]}" stroke-width="16" fill="none" stroke-linecap="round"/>`;
  });
  // things on table
  s += `<ellipse cx="910" cy="470" rx="70" ry="16" fill="#fff"/><circle cx="890" cy="458" r="16" fill="${p.accent}"/><circle cx="920" cy="452" r="16" fill="#F2C66D"/><circle cx="940" cy="462" r="14" fill="${p.plant}"/>`;
  s += `<rect x="780" y="440" width="26" height="40" rx="5" fill="#fff" opacity=".9"/><rect x="1020" y="444" width="26" height="36" rx="5" fill="${p.sky}"/>`;
  s += `<rect x="740" y="120" width="200" height="140" rx="6" fill="#fff"/><rect x="752" y="132" width="176" height="116" fill="${p.sky}"/><path d="M752 248 L820 180 L880 230 L928 190 V248 Z" fill="${p.hill}"/>`;
  if (r() > 0.5) s += `<rect x="1000" y="140" width="110" height="80" rx="6" fill="${p.accent}" opacity=".9"/><text x="1055" y="190" font-family="Georgia, serif" font-size="26" text-anchor="middle" fill="#fff">rota</text>`;
  return svg(s, `Illustration: shared kitchen and table, ${name}`);
}

for (const sp of SPACES) {
  const p = PALETTES[sp.palette % PALETTES.length];
  const seed = hash(sp.slug);
  fs.writeFileSync(path.join(OUT, `${sp.slug}-facade.svg`), facade(p, seed, sp.name));
  fs.writeFileSync(path.join(OUT, `${sp.slug}-room.svg`), room(p, seed, sp.name));
  fs.writeFileSync(path.join(OUT, `${sp.slug}-living.svg`), living(p, seed, sp.name));
}
// Generic images for host-created Spaces
const g = PALETTES[0];
fs.writeFileSync(path.join(OUT, `generic-facade.svg`), facade(g, 42, "New Space"));
fs.writeFileSync(path.join(OUT, `generic-room.svg`), room(g, 42, "New Space"));
fs.writeFileSync(path.join(OUT, `generic-living.svg`), living(g, 42, "New Space"));
console.log(`Wrote ${SPACES.length * 3 + 3} illustrations to ${OUT}`);
