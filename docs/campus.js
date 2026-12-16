// Parametric axonometric street. Buildings are illustrative, not floor plans.
const point = (x, y, z = 0) => [+(315 + (x - y) * 0.9).toFixed(1), +(242 + (x + y) * 0.406 - z).toFixed(1)];
const line = (pts, stroke = "#7faca2", width = 0.8, more = "") =>
  '<polyline points="' +
  pts.map((q) => point(...q)).join(" ") +
  '" fill="none" stroke="' +
  stroke +
  '" stroke-width="' +
  width +
  '" ' +
  more +
  "/>";
const shape = (pts, fill, stroke = "#183f38", width = 0.65) =>
  '<polygon points="' +
  pts.map((q) => point(...q)).join(" ") +
  '" fill="' +
  fill +
  '" stroke="' +
  stroke +
  '" stroke-width="' +
  width +
  '" stroke-linejoin="round"/>';
function box(x, y, z, w, h, d, roof, left, right, stroke) {
  const a = x + w,
    b = y + h,
    t = z + d;
  return (
    shape(
      [
        [x, b, z],
        [a, b, z],
        [a, b, t],
        [x, b, t],
      ],
      left,
      stroke,
    ) +
    shape(
      [
        [a, y, z],
        [a, b, z],
        [a, b, t],
        [a, y, t],
      ],
      right,
      stroke,
    ) +
    shape(
      [
        [x, y, t],
        [a, y, t],
        [a, b, t],
        [x, b, t],
      ],
      roof,
      stroke,
    )
  );
}
const H = "#dce7d8",
  I = "#cedecd",
  D = "#244e43",
  G = "#8aab98",
  X = "#c3f278";
function building(x, y, w, h, levels, accent, base = 0) {
  const height = 16;
  let s = box(x - 5, y - 5, base, w + 10, h + 10, 3, I, G, D);
  for (let j = 0; j < levels; j++) {
    const z = 3 + base + height * j,
      on = accent && j === levels - 2;
    s += box(x, y, z, w, h, 14, H, on ? "#ade660" : "#7eac9c", on ? "#81bd55" : "#3c7466");
    for (let i = 0; i < w - 4; i += 10) {
      if (!j && i >= w / 2 - 16 && i < w / 2 + 10) {
        s += shape(
          [
            [x + i + 2, y + h, z],
            [x + i + 11, y + h, z],
            [x + i + 11, y + h, z + 13],
            [x + i + 2, y + h, z + 13],
          ],
          "#20423a",
          G,
          0.5,
        );
      } else
        s += shape(
          [
            [x + i + 2, y + h, z + 3],
            [x + i + 10, y + h, z + 3],
            [x + i + 10, y + h, z + 13],
            [x + i + 2, y + h, z + 13],
          ],
          on ? "#d9ff90" : (i / 10 + j) % 7 === 2 ? "#dae9c7" : "#346856",
          on ? "#689d44" : "#2a5749",
          0.42,
        );
      s += line(
        [
          [x + i + 1, y + h, z],
          [x + i + 1, y + h, z + 14],
        ],
        on ? X : H,
        1.4,
      );
    }
    for (let i = 1; i < h - 4; i += 10) {
      s += shape(
        [
          [x + w, y + i + 1, z + 3],
          [x + w, y + i + 9, z + 3],
          [x + w, y + i + 9, z + 13],
          [x + w, y + i + 1, z + 13],
        ],
        on ? "#a0cc61" : (i + j) % 6 === 3 ? "#658b75" : "#123d33",
        D,
        0.4,
      );
      s += line(
        [
          [x + w, y + i, z],
          [x + w, y + i, z + 14],
        ],
        on ? "#caf687" : "#98b79e",
        1.4,
      );
    }
    s += box(x - 2, y - 2, z + 14, w + 4, h + 4, 2.4, on ? X : H, on ? X : I, on ? "#90b748" : G);
  }
  const z = base + 3 + levels * height;
  s += box(
    x - 2,
    y - 2,
    z,
    w + 4,
    h + 4,
    3,
    accent ? X : "#edf2df",
    accent ? X : "#e2ebd6",
    accent ? "#92c454" : G,
  );
  s += shape(
    [
      [x + 3, y + 3, z + 3],
      [x + w - 3, y + 3, z + 3],
      [x + w - 3, y + h - 3, z + 3],
      [x + 3, y + h - 3, z + 3],
    ],
    accent ? "#a4d456" : "#bed0b9",
  );
  for (let i = 0; i < 3; i++)
    s += box(x + 10 + i * 12, y + 10, z + 3, 10, h - 26, 1, accent ? "#638d49" : "#527b6c", G, D);
  s += box(x + w - 35, y + 10, z + 3, 25, 22, 10, H, I, G);
  for (let i = 0; i < 4; i++)
    s += line(
      [
        [x + w - 32, y + 16 + 3 * i, z + 13],
        [x + w - 16, y + 16 + 3 * i, z + 13],
      ],
      D,
    );
  s += box(x + w - 31, y + 36, z + 3, 18, 11, 5, H, I, G);
  return s;
}
function tree(x, y, h) {
  let [cx, cy] = point(x, y, 0);
  return (
    '<g transform="translate(' +
    cx +
    " " +
    cy +
    ')"><ellipse rx="9" ry="3.5" fill="#243f35" opacity=".45"/><path d="M0 0v-18" stroke="#b2cab1" stroke-width="1.7"/><ellipse cy="-' +
    h +
    '" rx="7" ry="11" fill="#668e5a" stroke="#204539"/><ellipse cx="-2" cy="-' +
    (h + 2) +
    '" rx="5.4" ry="9" fill="#a6cc74"/><path d="M0 -6v-17m0 11l-4 -6m4 3l4 -6" fill="none" stroke="#48724e" stroke-width=".8"/></g>'
  );
}
const turf = (x, y, w, h) => box(x, y, 0, w, h, 2, "#618568", "#396452", D);
function draw() {
  let s = '<g opacity=".25">';
  for (let i = -520; i <= 520; i += 35)
    s +=
      line(
        [
          [-500, i],
          [500, i],
        ],
        G,
        0.75,
      ) +
      line(
        [
          [i, -500],
          [i, 500],
        ],
        G,
        0.75,
      );
  s += "</g>";
  // Parcel edges, pedestrian streets and crossings
  for (let [x, y, w, h] of [
    [-196, -103, 127, 123],
    [-43, -112, 150, 128],
    [130, -100, 119, 108],
    [-137, 44, 96, 126],
    [-16, 44, 146, 131],
    [151, 31, 131, 116],
  ]) {
    s += box(x, y, -4, w, h, 4, "#416c5b", "#294f42", "#214339", "#80a38b");
    s += line(
      [
        [x + 6, y + 6],
        [x + w - 6, y + 6],
        [x + w - 6, y + h - 6],
        [x + 6, y + h - 6],
        [x + 6, y + 6],
      ],
      G,
      0.62,
    );
  }
  for (let pts of [
    [
      [-285, 32],
      [150, 32],
    ],
    [
      [-55, -235],
      [-55, 35],
    ],
    [
      [118, -218],
      [118, 22],
    ],
    [
      [110, 22],
      [340, 22],
    ],
  ])
    s += line(pts, "#91ad92", 1.3, 'stroke-dasharray="8 7"');
  for (let i = 0; i < 6; i++)
    s +=
      line(
        [
          [-80 + i * 3, 23],
          [-80 + i * 3, 39],
        ],
        I,
        1.45,
      ) +
      line(
        [
          [120 + i * 3, 12],
          [120 + i * 3, 28],
        ],
        I,
        1.45,
      );
  s += turf(-188, -88, 16, 95) + turf(-151, -3, 73, 13);
  s += building(-168, -83, 80, 70, 4, false);
  for (let i = 0; i < 4; i++)
    s += tree(-180, -72 + i * 24, 14 + i) + tree(-150 + i * 21, 4, 14 + (i % 2) * 4);
  s += building(-22, -98, 110, 90, 8, true);
  s += turf(-125, 65, 64, 90);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) s += tree(-115 + 18 * i, 78 + 28 * j, 13 + ((i + j) % 3) * 4);
  s += turf(-30, 1, 123, 10);
  for (let i = 0; i < 6; i++) s += tree(-24 + i * 22, 6, 14 + (i % 2) * 4);
  s += turf(136, -87, 13, 78) + building(154, -88, 80, 70, 3, false);
  for (let i = 0; i < 4; i++)
    s += tree(143, -76 + i * 22, 13 + (i % 2) * 4) + tree(166 + i * 22, -8, 14 + (i % 2) * 4);
  s += turf(1, 62, 110, 96) + turf(8, 69, 96, 82);
  for (let i = 0; i < 6; i++) s += tree(18 + i * 16, 82, 17 - (i % 2) * 3);
  s += box(24, 98, 2, 69, 49, 2, "#78a99a", G, D);
  for (let x = 30; x < 80; x += 20)
    s += line(
      [
        [x, 108, 5],
        [x + 12, 108, 5],
      ],
      I,
      0.9,
    );
  return s;
}
const plan = draw();
export function campus(peaks, desks) {
  let svg =
    '<svg role="img" aria-label="Three illustrative sites with simultaneous headcounts" viewBox="0 0 660 392" preserveAspectRatio="xMidYMid meet">' +
    plan;
  for (const [label, x, y, w, fill, ink, pin] of [
    ["B", 65, 43, 122, "#e8eedb", "#1c3e34", [221, 101]],
    ["A", 389, 24, 131, X, "#163d31", [359, 86]],
    ["C", 516, 139, 115, "#e8eedb", "#1c3e34", [537, 220]],
  ]) {
    let xx = Math.max(x + 15, Math.min(x + w - 15, pin[0]));
    svg +=
      '<path d="M' +
      pin.join(" ") +
      "V" +
      (y + 17) +
      "H" +
      xx +
      '" fill="none" stroke="' +
      fill +
      '" stroke-width="1.2"/><circle cx="' +
      pin[0] +
      '" cy="' +
      pin[1] +
      '" r="4" fill="' +
      fill +
      '" stroke="#254337"/>';
    svg +=
      '<g transform="translate(' +
      x +
      " " +
      y +
      ')"><rect width="' +
      w +
      '" height="33" rx="6" fill="' +
      fill +
      '"/><text x="10" y="21" font-size="13.2" fill="' +
      ink +
      '" font-weight="700">' +
      label +
      '</text><path d="M30 7V26" stroke="' +
      ink +
      '" opacity=".3"/><text x="40" y="21" font-size="13.5" font-weight="600" fill="' +
      ink +
      '">' +
      peaks[label] +
      " / " +
      desks[label] +
      "</text></g>";
  }
  return svg + "</svg>";
}
