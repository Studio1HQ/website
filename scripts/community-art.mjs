// Draws the landmarks on the community page: one SVG for each city card and the
// skyline in the closing banner. They all come from here so every building keeps
// the same three line weights and stands on the same ground line. To change a
// drawing, edit it below and run:
//   node scripts/community-art.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const out = join(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "public",
  "assets",
  "community",
);

const INK = "#141414";
const PAPER = "#fff";
/** Openings and gaps, so a building has depth without a second colour. */
const SHADE = "#e7e5e1";

/** Each landmark is drawn on a stage this wide, its middle at 150, its ground at 160. */
const STAGE = 300;
const GROUND = 160;

/** The three line weights: a building's outline, its parts, its small marks. */
const LINE = { outline: 4.4, detail: 2.6, fine: 1.8 };

/* ------------------------------------------------------------------ */
/* Path helpers                                                        */
/* ------------------------------------------------------------------ */

const r = (n) => String(Math.round(n * 10) / 10).replace(/^(-?)0\./, "$1.");
const at = (x, y) => `${r(x)} ${r(y)}`;
const range = (n) => Array.from({ length: n }, (_, i) => i);

const line = (...points) => `M${points.map(([x, y]) => at(x, y)).join("L")}`;
const shape = (...points) => `${line(...points)}Z`;
const box = (left, top, right, bottom) =>
  `M${at(left, top)}H${r(right)}V${r(bottom)}H${r(left)}Z`;
/** A doorway or window with a round top. */
const arch = (x, bottom, spring, half, close = "Z") =>
  `M${at(x - half, bottom)}V${r(spring)}A${r(half)} ${r(half)} 0 0 1 ${at(x + half, spring)}V${r(bottom)}${close}`;
const dome = (x, base, half, height) =>
  `M${at(x - half, base)}A${r(half)} ${r(height)} 0 0 1 ${at(x + half, base)}Z`;
const circle = (x, y, radius) =>
  `M${at(x - radius, y)}a${r(radius)} ${r(radius)} 0 1 0 ${r(radius * 2)} 0a${r(radius)} ${r(radius)} 0 1 0 ${r(-radius * 2)} 0Z`;
/** Even ripples from one side to the other. */
const ripples = (left, y, count) =>
  `M${at(left, y)}q7-5 14 0${"t14 0".repeat(count - 1)}`;
/** How high the ripples drawn from `left` stand at x. */
const rippleAt = (x, left, y) => {
  const along = (x - left) / 14;
  const t = along % 1;
  return y + (Math.floor(along) % 2 ? 10 : -10) * t * (1 - t);
};
/** A bush: round bumps from one point to the next. */
const bumps = (start, ...ends) =>
  `M${at(...start)}${ends
    .map(([x, y], i) => {
      const [px, py] = i ? ends[i - 1] : start;
      const radius = Math.hypot(x - px, y - py) * 0.54;
      return `A${r(radius)} ${r(radius)} 0 0 1 ${at(x, y)}`;
    })
    .join("")}`;
/** The line under a building: thick in the middle, tapering to both ends. */
const taper = (x, y, half, thickness) =>
  `M${at(x - half, y)}Q${at(x, y - thickness)} ${at(x + half, y)}Q${at(x, y + thickness)} ${at(x - half, y)}Z`;

/** Draws paths at one of the three weights, undoing any scale so lines stay even. */
function pen(scale = 1) {
  const draw = (weight) => (d, fill) =>
    `<path d="${d}"${fill ? ` fill="${fill}"` : ""}${weight === "outline" && scale === 1 ? "" : ` stroke-width="${r(LINE[weight] / scale)}"`}/>`;
  return {
    outline: draw("outline"),
    detail: draw("detail"),
    fine: draw("fine"),
    solid: (d, fill = INK) => `<path d="${d}" fill="${fill}" stroke="none"/>`,
    /** A stair along a line: two edges with treads between them, clear at each turn. */
    stair: (points) => {
      const treads = points.slice(1).flatMap(([x, y], i) => {
        const [px, py] = points[i];
        const length = Math.hypot(x - px, y - py);
        const [ux, uy] = [(x - px) / length, (y - py) / length];
        const count = Math.floor((length - 9) / 3.6);
        const first = (length - (count - 1) * 3.6) / 2;
        return range(count).map((n) => {
          const [cx, cy] = [
            px + ux * (first + n * 3.6),
            py + uy * (first + n * 3.6),
          ];
          return line(
            [cx - uy * 2.6, cy + ux * 2.6],
            [cx + uy * 2.6, cy - ux * 2.6],
          );
        });
      });
      const run = (width, colour) =>
        `<path d="${line(...points)}" stroke="${colour}" stroke-width="${r(width / scale)}" stroke-linecap="butt"/>`;
      return (
        run(9, INK) +
        run(5.4, PAPER) +
        `<path d="${treads.join("")}" stroke-width="${r(1.4 / scale)}" stroke-linecap="butt"/>`
      );
    },
  };
}

/** The left half, and the same again flipped, so both sides match exactly. */
const both = (half) =>
  `${half}<g transform="matrix(-1 0 0 1 ${STAGE} 0)">${half}</g>`;

/* ------------------------------------------------------------------ */
/* The landmarks                                                       */
/* ------------------------------------------------------------------ */

/** Howrah Bridge: a steel cantilever truss, deepest at its two towers, with the road hung under it. */
function howrahBridge({ outline, detail, fine }) {
  const [road, chord, top, tower] = [118, 106, 26, 84];
  const span = (x) => 88 - (88 - top) * ((150 - x) / 58) ** 2;
  const arm = (x) => 98 - (98 - top) * ((x - 8) / 68) ** 1.15;
  const arms = range(6).map((i) => 8 + i * 13.6);
  // nine panels, so the one mid-river is level
  const panel = 116 / 9;
  const spans = range(5).map((i) => 92 + i * panel);
  const web = (xs, y, towardsTower) =>
    xs
      .slice(0, -1)
      .map((x, i) => {
        const next = xs[i + 1];
        return towardsTower
          ? line([x, y(x)], [x, chord]) +
              (i
                ? line([x, chord], [next, y(next)])
                : line([x, y(x)], [next, chord]))
          : line([next, y(next)], [next, chord]) +
              line([x, y(x)], [next, chord]);
      })
      .join("");
  const rungs = range(6).map((i) => 27 + i * 13.2);
  return [
    both(
      [
        fine(web(arms, arm, true) + web(spans, span, false)),
        fine(
          [...arms, ...spans].map((x) => line([x, chord], [x, road])).join(""),
        ),
        outline(
          line(...arms.map((x) => [x, arm(x)])) +
            line(...spans.map((x) => [x, span(x)])),
        ),
        outline(line([8, arm(8)], [8, road])),
        outline(line([spans[4], span(spans[4])], [150, span(spans[4])])),
        fine(
          line(
            [spans[4], span(spans[4])],
            [150, (span(spans[4]) + chord) / 2],
          ) + line([spans[4], chord], [150, (span(spans[4]) + chord) / 2]),
        ),
        detail(line([8, chord], [150, chord])),
        outline(
          [-1, 1]
            .map((side) =>
              line(
                [tower + side * 8, road],
                [
                  tower + side * 10.5,
                  rippleAt(tower + side * 10.5, 3, 141) - 1.2,
                ],
              ),
            )
            .join(""),
        ),
        outline(box(tower - 8, 18, tower + 8, road), PAPER),
        fine(
          rungs
            .map(
              (y) =>
                line([tower - 7, y], [tower + 7, y + 13.2]) +
                line([tower + 7, y], [tower - 7, y + 13.2]),
            )
            .join(""),
        ),
        outline(line([tower - 11, 18], [tower + 11, 18])),
      ].join(""),
    ),
    outline(line([3, road], [297, road])),
    detail(
      ripples(3, 141, 21) + ripples(45, 150.5, 5) + ripples(143, 150.5, 9),
    ),
  ].join("");
}

/** Vidhana Soudha: a pillared porch up a wide flight of steps, the great dome with the lion capital, a small dome at each end. */
function vidhanaSoudha({ outline, detail, fine, solid }) {
  const windows = [54, 68, 82];
  const pillars = range(3).map((i) => 110.5 + i * 15.8);
  return [
    both(
      [
        // the wing
        outline(box(34, 96, 110, GROUND), PAPER),
        detail(line([40, 88], [100, 88])),
        outline(line([34, 96], [100, 96])),
        detail(windows.map((x) => arch(x, 121, 109, 3.6)).join(""), SHADE),
        detail(
          windows.map((x) => box(x - 3.6, 133, x + 3.6, 146)).join(""),
          SHADE,
        ),
        // the pavilion and dome at its end
        outline(box(17, 88, 41, GROUND), PAPER),
        outline(line([12.5, 88], [45.5, 88])),
        outline(dome(29, 82, 9.5, 11), PAPER),
        detail(line([20, 82], [20, 88]) + line([38, 82], [38, 88])),
        detail(line([29, 70], [29, 62.5])),
        detail(arch(29, 121, 106, 4.4), SHADE),
        detail(box(24.6, 133, 33.4, 146), SHADE),
        // the small dome on the porch's corner
        outline(dome(111, 66, 7, 8), PAPER),
        detail(line([111, 57], [111, 50.5])),
      ].join(""),
    ),
    // the great dome and its drum
    outline("M126 48C121 31 133 19.5 150 19.5S179 31 174 48Z", PAPER),
    fine(
      "M139.5 46C137 35 141.5 25.5 150 21.5M160.5 46C163 35 158.5 25.5 150 21.5",
    ),
    outline(box(127, 48, 173, 66), PAPER),
    detail(
      range(5)
        .map((i) => arch(133.6 + i * 8.2, 66, 57.5, 2.5))
        .join(""),
      SHADE,
    ),
    outline(line([121.5, 48], [178.5, 48])),
    solid("M144 20.5L146.2 15H153.8L156 20.5Z"),
    detail(line([145, 13.6], [155, 13.6])),
    solid(
      "M146 13V7.5A2.3 2.3 0 0 1 148.3 5.2 2.3 2.3 0 0 1 151.7 5.2 2.3 2.3 0 0 1 154 7.5V13Z",
    ),
    // the porch
    outline(box(101, 66, 199, 144), PAPER),
    solid(box(103, 98, 197, 144), SHADE),
    detail(
      [...pillars, ...pillars.map((x) => STAGE - x)]
        .map((x) => box(x - 3.4, 97, x + 3.4, 146))
        .join(""),
      PAPER,
    ),
    outline(line([95.5, 82], [204.5, 82])),
    outline(line([101, 97], [199, 97])),
    detail(line([101, 74], [199, 74])),
    // the steps
    outline(
      shape(
        [88, GROUND],
        [88, 152.5],
        [94, 152.5],
        [94, 145],
        [206, 145],
        [206, 152.5],
        [212, 152.5],
        [212, GROUND],
      ),
      PAPER,
    ),
    detail(line([94, 152.5], [206, 152.5])),
  ].join("");
}

/** Taipei 101: eight flared storeys on a tapered base with the coin over its door, and the mall beside it. */
function taipei101({ outline, detail, solid }) {
  const x = 136;
  const [lowest, step] = [115, 9.6];
  const floors = range(8).map((i) => lowest - i * step);
  const top = lowest - 8 * step;
  return [
    // the mall
    outline(box(x + 18, 137, 226, GROUND), PAPER),
    detail(dome(200, 137, 17, 9), PAPER),
    outline(line([x + 18, 137], [231, 137])),
    detail(
      range(4)
        .map((i) => line([176 + i * 12.5, 144], [176 + i * 12.5, GROUND]))
        .join(""),
    ),
    // the base
    outline(
      shape([x - 29, GROUND], [x - 20, 122], [x + 20, 122], [x + 29, GROUND]),
      PAPER,
    ),
    detail(
      line([x - 11.5, 128], [x - 15.5, GROUND]) +
        line([x + 11.5, 128], [x + 15.5, GROUND]),
    ),
    detail(arch(x, GROUND, 150, 5), SHADE),
    outline(line([x - 23, 119], [x + 23, 119])),
    // the eight storeys, each wider at the top than the bottom
    ...floors.map((y) =>
      outline(
        line(
          [x - 13.5, y],
          [x - 20, y - step + 1.4],
          [x + 20, y - step + 1.4],
          [x + 13.5, y],
        ),
        PAPER,
      ),
    ),
    // the crown and the mast
    outline(
      shape(
        [x - 11, top],
        [x - 12.5, top - 9],
        [x + 12.5, top - 9],
        [x + 11, top],
      ),
      PAPER,
    ),
    outline(box(x - 6.5, top - 17, x + 6.5, top - 9), PAPER),
    outline(line([x, top - 17], [x, 4])),
    // the coin
    detail(circle(x, 132, 6), PAPER),
    solid(box(x - 1.7, 130.3, x + 1.7, 133.7)),
  ].join("");
}

/** A small round tree. */
const tree = ({ outline, detail }, x, radius = 9) =>
  detail(line([x, GROUND], [x, GROUND - radius * 1.2])) +
  outline(circle(x, GROUND - radius * 2, radius), PAPER);

/** A palm: a tapered trunk leaning a little, six even fronds. */
const palm = ({ outline, solid }, x, height, lean) => {
  const y = GROUND - height;
  const top = x + lean;
  const frond = (dx, dy, cx, cy) =>
    `M${at(top, y)}Q${at(top + cx, y + cy)} ${at(top + dx, y + dy)}`;
  return (
    solid(
      `M${at(x - 3, GROUND)}Q${at(x - 3 + lean * 0.2, y + height * 0.45)} ${at(top - 1.6, y)}H${r(top + 1.6)}Q${at(x + 3.6 + lean * 0.3, y + height * 0.45)} ${at(x + 3.6, GROUND)}Z`,
    ) +
    outline(
      [-1, 1]
        .map(
          (side) =>
            frond(side * 23, 8, side * 14, -11) +
            frond(side * 15, 18, side * 14, 0) +
            frond(side * 14, -12, side * 5, -12),
        )
        .join(""),
    )
  );
};

/** A wall with battlements along its top. */
const battlements = (left, right, top, bottom, teeth) => {
  const width = (right - left) / (teeth * 2 - 1);
  const notch = 5.5;
  return `M${at(left, bottom)}V${r(top)}${range(teeth)
    .map(
      (i) =>
        `H${r(left + width * (i * 2 + 1))}${i < teeth - 1 ? `V${r(top + notch)}H${r(left + width * (i * 2 + 2))}V${r(top)}` : ""}`,
    )
    .join("")}V${r(bottom)}Z`;
};

/** Santa Bárbara castle, along the top of Mount Benacantil, with the palms of the seafront below. */
function santaBarbaraCastle(p) {
  const { outline, detail, fine, solid } = p;
  return [
    palm(p, 32, 60, 5),
    palm(p, 270, 52, -4),
    // the keep and its flag
    detail(line([150, 24], [150, 5])),
    solid(shape([150, 4.5], [167, 10], [150, 15.5])),
    outline(battlements(131, 169, 26, 76, 3), PAPER),
    detail(line([143, 46], [143, 53]) + line([157, 46], [157, 53])),
    // the long wall between two towers
    outline(battlements(99.9, 200.1, 66, 104, 5), PAPER),
    detail(arch(150, 96, 85, 5.5), SHADE),
    outline(battlements(86, 111, 50, 104, 2), PAPER),
    outline(battlements(189, 214, 50, 104, 2), PAPER),
    detail(line([98.5, 67], [98.5, 74]) + line([201.5, 67], [201.5, 74])),
    // the rock
    outline(
      "M16 160C34 157 45 150 54 139C61 130 62 117 69 107C73 101 80 99 86 95C96 89 108 92 122 92C140 92 152 89 168 91C184 93 202 89 214 95C224 100 225 110 231 118C236 124 243 126 248 134C256 147 268 156 286 160Z",
      PAPER,
    ),
    fine(
      line([111, 93], [104, 109], [110, 120], [106, 131]) +
        line([139, 92], [145, 106], [140, 115]) +
        line([171, 92], [165, 107], [172, 119], [168, 131]) +
        line([199, 93], [205, 106], [200, 117]) +
        line([75, 113], [67, 130]) +
        line([229, 128], [236, 139]),
    ),
    // bushes at its foot
    outline(
      bumps([68, GROUND], [78, 149], [95, 143], [112, 149], [122, GROUND]),
      PAPER,
    ),
    outline(
      bumps([174, GROUND], [184, 150], [200, 143], [218, 148], [230, GROUND]),
      PAPER,
    ),
    outline(bumps([110, GROUND], [124, 152], [140, 152], [152, GROUND]), PAPER),
  ].join("");
}

/** The Parthenon: eight Doric columns on three steps, triglyphs along the frieze, the pediment. */
function parthenon({ outline, detail, solid }) {
  const columns = range(8).map((i) => 64.6 + i * 24.4);
  return [
    outline(shape([150, 16], [262, 51], [38, 51]), PAPER),
    detail(shape([150, 28], [209, 46.5], [91, 46.5]), SHADE),
    solid(box(58, 72, 242, 136), SHADE),
    detail(
      columns
        .map((x) =>
          shape([x - 5.2, 79], [x + 5.2, 79], [x + 6.8, 136], [x - 6.8, 136]),
        )
        .join(""),
      PAPER,
    ),
    detail(
      columns
        .map((x) =>
          shape([x - 8.2, 72], [x + 8.2, 72], [x + 5.6, 79], [x - 5.6, 79]),
        )
        .join(""),
      PAPER,
    ),
    outline(box(49, 51, 251, 72), PAPER),
    detail(
      line([49, 63], [251, 63]) +
        range(16)
          .map((i) => line([58.5 + i * 12.2, 54], [58.5 + i * 12.2, 63]))
          .join(""),
    ),
    outline(
      shape(
        [37, GROUND],
        [37, 152],
        [43, 152],
        [43, 144],
        [49, 144],
        [49, 136],
        [251, 136],
        [251, 144],
        [257, 144],
        [257, 152],
        [263, 152],
        [263, GROUND],
      ),
      PAPER,
    ),
    detail(line([43, 152], [257, 152]) + line([49, 144], [251, 144])),
  ].join("");
}

/** India Gate: the great arch, the name across the attic, and the stepped top with its shallow bowl. */
function indiaGate({ outline, detail, fine }) {
  // INDIA, drawn rather than set in a font
  const letters = [
    [[-24, 0], "v9"],
    [[-15.5, 0], "v-9l7 9v-9", 9],
    [[-2.5, 0], "v9h2.6a4.5 4.5 0 0 0 0-9z"],
    [[9, 0], "v9"],
    [[15.5, 9], "l4-9 4 9m-6.7-3.2h5.4"],
  ];
  const name = letters
    .map(
      ([[x, y], path, drop = 0]) => `M${at(150 + x, 44.5 + y + drop)}${path}`,
    )
    .join("");
  return [
    outline(box(102, 64, 198, 144), PAPER),
    both(
      detail(box(109, 106, 121, 137), SHADE) +
        detail(line([102, 96], [127, 96])) +
        detail(circle(115, 81, 4.6)),
    ),
    detail(arch(150, 144, 96, 22.5), PAPER),
    outline(arch(150, 144, 96, 16), SHADE),
    // the attic with the name, then the steps up to the bowl
    outline(dome(150, 21, 17, 9.5), PAPER),
    outline(box(126, 21, 174, 30), PAPER),
    outline(box(114, 30, 186, 39), PAPER),
    outline(box(104, 39, 196, 59), PAPER),
    outline(line([99, 39], [201, 39])),
    outline(line([96, 64], [204, 64]) + line([99, 58.5], [201, 58.5])),
    fine(name),
    outline(
      shape(
        [88, GROUND],
        [88, 152],
        [95, 152],
        [95, 144],
        [205, 144],
        [205, 152],
        [212, 152],
        [212, GROUND],
      ),
      PAPER,
    ),
    detail(line([95, 152], [205, 152])),
  ].join("");
}

/** The Blue Mosque: the main dome over its half domes, an arcade below, pencil minarets on both sides. */
function blueMosque({ outline, detail, solid }) {
  const minaret = (x, top, balconies) =>
    [
      outline(box(x - 4.6, top + 26, x + 4.6, GROUND), PAPER),
      outline(
        shape([x - 4.6, top + 26], [x, top + 3], [x + 4.6, top + 26]),
        PAPER,
      ),
      detail(line([x, top + 3], [x, top - 4])),
      outline(balconies.map((y) => line([x - 8.5, y], [x + 8.5, y])).join("")),
    ].join("");
  return [
    both(
      [
        minaret(26, 52, [88, 118]),
        minaret(56, 18, [54, 86, 118]),
        // the half dome beside the main one
        outline(dome(111, 106, 17, 17), PAPER),
        // the corner turret
        detail(
          box(78.5, 111, 91.5, 122) +
            dome(85, 111, 6.5, 8) +
            line([85, 103], [85, 96.5]),
          PAPER,
        ),
      ].join(""),
    ),
    outline(dome(150, 106, 22, 22), PAPER),
    outline(dome(150, 80, 31, 30), PAPER),
    outline(box(120, 80, 180, 90), PAPER),
    detail(
      range(6)
        .map((i) => line([129 + i * 8.4, 83.4], [129 + i * 8.4, 87]))
        .join(""),
    ),
    outline(box(94, 106, 206, 122), PAPER),
    detail(
      range(9)
        .map((i) => line([106 + i * 11, 111.5], [106 + i * 11, 116.5]))
        .join(""),
    ),
    outline(box(76, 122, 224, GROUND), PAPER),
    outline(line([72, 122], [228, 122])),
    detail(
      range(7)
        .map((i) => arch(90 + i * 20, GROUND, 140, 6.4))
        .join(""),
      SHADE,
    ),
    detail(line([150, 48], [150, 38])),
    solid("M145.3 24.4A7.2 7.2 0 1 0 154.7 24.4A5.4 5.4 0 1 1 145.3 24.4Z"),
  ].join("");
}

/** Marina Bay Sands: three towers carrying the ship-shaped SkyPark, its bow hanging past the last one. */
function marinaBaySands({ outline, detail, fine }) {
  const towers = [72, 140, 208];
  const wall = (x, y) => 17 + ((y - 50) / 110) ** 2 * 5;
  return [
    ...towers.map((x) =>
      [
        outline(
          `M${at(x - 17, 46)}Q${at(x - 17.5, 118)} ${at(x - 22, GROUND)}H${r(x + 22)}Q${at(x + 17.5, 118)} ${at(x + 17, 46)}Z`,
          PAPER,
        ),
        fine(
          range(10)
            .map((i) => 62 + i * 9.6)
            .map((y) => line([x - wall(x, y), y], [x + wall(x, y), y]))
            .join(""),
        ),
        detail(line([x, 52], [x, GROUND])),
      ].join(""),
    ),
    // gardens on the deck
    detail(
      bumps([70, 30], [74, 24.5], [81, 23], [87, 28]) +
        bumps([128, 26], [132, 20.5], [139, 20], [146, 20.5], [150, 26]) +
        bumps([192, 29], [197, 24], [204, 25], [209, 31]),
      PAPER,
    ),
    outline(
      "M27 44C24 38 27 34.5 33 33.5C100 24 200 24 284 41.5C274 48 262 51.5 246 51C180 43 100 43 40 50C33 50.8 29 48.5 27 44Z",
      PAPER,
    ),
    fine("M36 42C104 33 190 33 262 44"),
  ].join("");
}

/** Sigiriya: the sheer rock, the lion's paws on their terrace, and the stair from between them to the top. */
function sigiriya({ outline, detail, fine, stair }) {
  const paw = (x) =>
    outline(
      `M${at(x - 10.5, 126)}C${at(x - 12, 114)} ${at(x - 7, 108)} ${at(x, 108)}S${at(x + 12, 114)} ${at(x + 10.5, 126)}Z`,
      PAPER,
    ) +
    detail(
      [-8.6, 0, 8.6].map((toe) => arch(x + toe, 133, 126, 4.3)).join(""),
      PAPER,
    );
  return [
    // walls and trees on the summit
    detail(bumps([108, 31], [113, 24], [123, 22], [130, 29]), PAPER),
    detail(
      line([139, 30], [139, 20.5], [150, 20.5], [150, 29]) +
        line([159, 29], [159, 23.5], [174, 23.5], [174, 31]),
      PAPER,
    ),
    outline(
      "M60 160C67 134 69 98 77 68C82 48 91 37 107 33C131 27 166 26 189 32C206 37 212 51 214 71C216 89 218 101 227 112C239 127 251 144 263 160Z",
      PAPER,
    ),
    // streaks down the face
    fine(
      "M91 66C89 74 88 84 88 92M103 58C100 74 99 88 100 102M116 54C114 64 113 74 113 82M130 54C129 60 128 66 128 72M96 112C94 120 93 126 93 132M114 94C112 104 112 114 113 122M129 84C128 94 128 100 129 108",
    ),
    stair([
      [173, 133],
      [173, 107],
      [149, 95],
      [191, 81],
      [157, 67],
      [180, 56],
      [180, 42],
    ]),
    // the rim
    fine("M97 47C124 38 166 37 197 45.5"),
    // the lion terrace
    paw(153),
    paw(193),
    outline(line([135, 134], [211, 134])),
    // the forest around it
    outline(
      bumps([84, GROUND], [96, 150], [112, 144], [128, 150], [138, GROUND]),
      PAPER,
    ),
    outline(
      bumps(
        [34, GROUND],
        [42, 148],
        [57, 138],
        [75, 139],
        [89, 149],
        [96, GROUND],
      ),
      PAPER,
    ),
    outline(bumps([196, GROUND], [206, 151], [221, 150], [230, GROUND]), PAPER),
    outline(
      bumps([222, GROUND], [231, 148], [247, 141], [263, 147], [272, GROUND]),
      PAPER,
    ),
  ].join("");
}

/** Any other city: a block of flats with its water tank, an office tower and a corner shop. */
function anyCity({ outline, detail, solid }) {
  const panes = (left, top, columns, rows) =>
    detail(
      range(columns * rows)
        .map((i) =>
          box(
            left + (i % columns) * 11.5,
            top + Math.floor(i / columns) * 14,
            left + 5.5 + (i % columns) * 11.5,
            top + 7 + Math.floor(i / columns) * 14,
          ),
        )
        .join(""),
      SHADE,
    );
  return [
    // the flats
    detail(line([92, 82], [92, 76]) + line([106, 82], [106, 76])),
    detail(box(88, 64, 110, 76), PAPER),
    outline(box(76, 84, 130, GROUND), PAPER),
    outline(line([72, 84], [130, 84])),
    panes(84.5, 95, 3, 3),
    detail(arch(98.5, GROUND, 148, 5), SHADE),
    // the shop
    outline(box(176, 112, 224, GROUND), PAPER),
    detail(box(183, 140, 197, 153) + box(204, 138, 216, GROUND), SHADE),
    outline("M172 124H228L224 112H176Z", PAPER),
    detail(
      line([188, 114], [187, 122]) +
        line([200, 114], [200, 122]) +
        line([212, 114], [213, 122]),
    ),
    // the tower
    detail(line([152, 26], [152, 10])),
    solid(circle(152, 9, 2.6)),
    outline(box(138, 26, 166, 38), PAPER),
    outline(box(128, 38, 176, GROUND), PAPER),
    panes(137.8, 49, 3, 6),
    detail(box(144, 138, 160, GROUND) + line([152, 138], [152, GROUND]), SHADE),
  ].join("");
}

/**
 * In the order they stand on the skyline. `left` and `right` are where the
 * drawing starts and ends on its stage; `trees` ([x, radius]) keep the narrow
 * ones company on a city card, and are left out of the skyline.
 */
const LANDMARKS = [
  { file: "kolkata", draw: howrahBridge, left: 3, right: 297 },
  { file: "bengaluru", draw: vidhanaSoudha, left: 12, right: 288 },
  {
    file: "taipei",
    draw: taipei101,
    left: 107,
    right: 231,
    scale: 1.24,
    trees: [
      [66, 10],
      [89, 7.5],
    ],
  },
  { file: "alicante", draw: santaBarbaraCastle, left: 14, right: 290 },
  { file: "athens", draw: parthenon, left: 37, right: 263 },
  {
    file: "delhi-ncr",
    draw: indiaGate,
    left: 88,
    right: 212,
    trees: [
      [34, 10],
      [58, 7.5],
      [242, 7.5],
      [266, 10],
    ],
  },
  { file: "istanbul", draw: blueMosque, left: 17, right: 283 },
  { file: "singapore", draw: marinaBaySands, left: 26, right: 284 },
  { file: "sri-lanka", draw: sigiriya, left: 48, right: 270 },
];

/* ------------------------------------------------------------------ */
/* The skyline                                                         */
/* ------------------------------------------------------------------ */

const plain = pen();

const cloud = (x, y, size = 1) =>
  `<g transform="translate(${at(x, y)})${size === 1 ? "" : ` scale(${size})`}">${pen(size).detail("M-24 0H20A10.5 10.5 0 0 0 21.5-20.9A17 17 0 0 0-10.5-23A11.6 11.6 0 0 0-24 0Z", PAPER)}</g>`;

/** An airliner climbing to the right, its dashed trail behind it. */
const plane = (x, y, trail = 124) =>
  `<g transform="translate(${at(x, y)}) rotate(-15)">${[
    `<path d="M-14 6Q${at(-14 - trail / 2, 7)} ${at(-14 - trail, 6 + trail * 0.13)}" stroke-width="${LINE.detail}" stroke-dasharray="9 8"/>`,
    plain.detail("M12-3L1-23H11L31-5Z", PAPER),
    plain.detail(
      "M12-6H78C90-6 99-1 99 2.5S90 9.5 78 9.5H26C14 9.5 5 4 2-6Z",
      PAPER,
    ),
    plain.detail("M46 4L25 31H36L68 5Z", PAPER),
    plain.detail("M40-1H76"),
  ].join("")}</g>`;

/** Landmarks side by side on one ground line, each with its two tapered lines underneath. */
function street(files, { left, ground, gap }) {
  let x = left;
  const body = files.map((file) => {
    const {
      draw,
      left: from,
      right: to,
      scale = 1,
    } = LANDMARKS.find((landmark) => landmark.file === file);
    const width = (to - from) * scale;
    const place = `translate(${at(x - from * scale, ground - GROUND * scale)})${scale === 1 ? "" : ` scale(${scale})`}`;
    const middle = x + width / 2;
    x += width + gap;
    return `<g transform="${place}">${draw(pen(scale))}</g>${plain.solid(taper(middle, ground + 14, width * 0.36, 3.4) + taper(middle, ground + 25, width * 0.16, 3.2))}`;
  });
  return { body: body.join(""), right: x - gap };
}

/* ------------------------------------------------------------------ */
/* The files                                                           */
/* ------------------------------------------------------------------ */

const svg = (width, height, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><g fill="none" stroke="${INK}" stroke-width="${LINE.outline}" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>\n`;

const save = (name, content) => {
  writeFileSync(join(out, name), content);
  console.log(`${name}  ${(content.length / 1024).toFixed(1)} KB`);
};

mkdirSync(join(out, "cities"), { recursive: true });
const cards = [
  ...LANDMARKS,
  {
    file: "any-city",
    draw: anyCity,
    trees: [
      [30, 7.5],
      [53, 10],
      [247, 10],
      [270, 7.5],
    ],
  },
];
for (const { file, draw, trees = [] } of cards) {
  const stage =
    plain.outline(line([3, GROUND], [297, GROUND])) +
    plain.solid(taper(150, 171, 100, 3.6));
  save(
    `cities/${file}.svg`,
    svg(
      STAGE,
      176,
      trees.map(([x, radius]) => tree(plain, x, radius)).join("") +
        draw(plain) +
        stage,
    ),
  );
}

// Wide screens: all nine in one row.
{
  const ground = 286;
  const row = street(
    LANDMARKS.map(({ file }) => file),
    { left: 28, ground, gap: 26 },
  );
  const width = Math.round(row.right + 28);
  const sky = [
    cloud(196, 92, 0.9),
    cloud(505, 62),
    plane(960, 74),
    cloud(1372, 60, 0.9),
    cloud(1716, 70),
    cloud(2250, 88, 0.9),
  ];
  save(
    "skyline.svg",
    svg(
      width,
      332,
      [
        ...sky,
        row.body,
        plain.outline(line([4, ground], [width - 4, ground])),
      ].join(""),
    ),
  );
}

// Phones: three rows of three, so each building stays large enough to read.
{
  const rows = [
    ["kolkata", "bengaluru", "taipei"],
    ["alicante", "athens", "delhi-ncr"],
    ["istanbul", "singapore", "sri-lanka"],
  ];
  const width = 830;
  const [first, pitch, gap] = [214, 214, 22];
  const streets = rows.map((files, i) => {
    const ground = first + i * pitch;
    const measured = street(files, { left: 0, ground, gap }).right;
    return (
      street(files, { left: (width - measured) / 2, ground, gap }).body +
      plain.outline(line([10, ground], [width - 10, ground]))
    );
  });
  const sky = [
    plane(170, 40, 40),
    cloud(350, 74, 0.85),
    cloud(790, 70, 0.8),
    cloud(60, 332, 0.8),
    cloud(790, 350, 0.8),
    cloud(790, 548, 0.8),
  ];
  save(
    "skyline-phone.svg",
    svg(width, first + pitch * 2 + 46, [...sky, ...streets].join("")),
  );
}
