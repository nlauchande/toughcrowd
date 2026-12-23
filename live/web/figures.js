// The six critics, cut from paper. Original drawings: plain shapes, no assets.
// Colour, lamp and expression come from style.css through data-mood and classes.

const HEADS = {
  // Slab hair, straight sides, arms folded.
  NaySayer: {
    tilt: 0,
    back: `<path class="ink2" d="M53 62V34q0-9 9-9h38q8 0 8 8v29z"/>`,
    head: `<path class="skin" d="M58 40h45v38q0 20-22 22-23-2-23-22z"/>`,
    front: `<path class="ink2" d="M54 47V33q0-9 9-9h36q9 0 9 9v11z"/>`,
    body: `<path class="cloth" d="M24 176q2-60 38-68l19 8 19-8q36 8 38 68z"/>
           <path class="cloth-dark" d="M60 107l21 10 21-10 3 13-24 9-24-9z"/>
           <path class="cloth-light" d="M30 158l66-20q12-2 17 5l5 9-72 26H28z"/>
           <path class="cloth-mid" d="M132 160l-66-21q-11-3-17 4l-6 8 70 27h22z"/>
           <path class="skin" d="M43 151l6-8q5-6 12-5l5 1-3 18-10 1z"/>`,
  },
  // Bald, round glasses, open jacket.
  FirstPrinciplesThinker: {
    tilt: 0,
    back: ``,
    head: `<path class="skin" d="M80 22q27 0 27 32 0 24-10 35-8 10-17 10t-17-10Q53 78 53 54q0-32 27-32z"/>`,
    front: `<g class="specs"><circle cx="68" cy="60" r="11"/><circle cx="93" cy="60" r="11"/><path d="M79 58q2-2 3 0M57 58l-5-3M104 58l5-3"/></g>`,
    body: `<path class="cloth" d="M26 176q4-56 40-66h28q36 10 40 66z"/>
           <path class="cloth-light" d="M66 108h28l-5 68H71z"/>
           <path class="cloth-dark" d="M66 108l-12 5 14 63h8zM94 108l12 5-14 63h-8z"/>`,
  },
  // A cloud of curls and a scarf.
  IrrationalOptimist: {
    tilt: 3,
    back: `<g class="ink2"><circle cx="80" cy="38" r="26"/><circle cx="54" cy="46" r="17"/><circle cx="107" cy="46" r="17"/><circle cx="46" cy="66" r="14"/><circle cx="114" cy="66" r="14"/><circle cx="51" cy="84" r="11"/><circle cx="110" cy="84" r="11"/></g>`,
    head: `<circle class="skin" cx="80" cy="68" r="27"/>`,
    front: `<g class="ink2"><circle cx="66" cy="38" r="12"/><circle cx="82" cy="34" r="13"/><circle cx="98" cy="40" r="11"/></g>`,
    body: `<path class="cloth" d="M22 176q4-58 44-66h28q40 8 44 66z"/>
           <path class="cloth-light" d="M56 104q24 12 49 0l5 12q-29 14-59 0z"/>
           <path class="cloth-light" d="M94 114l14 46-16 4-8-46z"/>`,
  },
  // Bob, fringe, pencil behind the ear.
  Pragmatist: {
    tilt: -2,
    back: `<path class="ink2" d="M46 92V56q0-34 34-34t34 34v36l-14 4H60z"/>`,
    head: `<path class="skin" d="M57 48h46v28q0 23-23 24-23-1-23-24z"/>`,
    front: `<path class="ink2" d="M54 52q0-27 26-27t26 27z"/>
            <path class="pencil" d="M101 49l25-13 2 4-25 13-6 1z"/>`,
    body: `<path class="cloth" d="M26 176q3-56 40-66h28q37 10 40 66z"/>
           <path class="cloth-light" d="M62 109l18 16 18-16 6 5-16 22-8-9-8 9-16-22z"/>
           <path class="cloth-dark" d="M94 146h24v6H94z"/>`,
  },
  // Hair in a gale, goggles pushed up.
  Reckless: {
    tilt: -7,
    back: `<path class="ink2" d="M50 66L38 48l14 0L42 26l19 8-1-19 17 13 9-18 9 18 17-10-3 18 18-1-13 16 12 7-16 8z"/>`,
    head: `<path class="skin" d="M57 48q23-10 47 0v24q0 14-11 23-6 5-13 5t-13-5Q57 86 57 72z"/>`,
    front: `<path class="strap" d="M54 42q26-10 53 0v8q-27-10-53 0z"/>
            <g class="goggles"><ellipse cx="69" cy="41" rx="10" ry="7"/><ellipse cx="92" cy="41" rx="10" ry="7"/></g>`,
    body: `<path class="cloth" d="M22 176q6-52 42-66h32q36 14 42 66z"/>
           <path class="cloth-dark" d="M64 109l16 22 16-22 8 4-18 63H74l-18-63z"/>
           <path class="cloth-light" d="M78 131h4v45h-4z"/>`,
  },
  // Long, still, centre parting, high collar.
  SecondOrderThinker: {
    tilt: 0,
    back: `<path class="ink2" d="M50 128V58q0-38 30-38t30 38v70l-14 6H64z"/>`,
    head: `<path class="skin" d="M60 46q20-14 40 0v32q0 22-20 26-20-4-20-26z"/>`,
    front: `<path class="ink2" d="M80 22q-24 2-25 40 8-22 25-36 17 14 25 36-1-38-25-40z"/>
            <g class="ring"><circle cx="57" cy="88" r="4"/><circle cx="103" cy="88" r="4"/></g>`,
    body: `<path class="cloth" d="M30 176q2-54 34-64h32q32 10 34 64z"/>
           <path class="cloth-light" d="M66 102h28l3 14q-17 7-34 0z"/>
           <path class="cloth-dark" d="M78 122h4v54h-4z"/>`,
  },
};

const FACE = `
  <g class="face">
    <g class="eyes">
      <ellipse class="white" cx="68" cy="60" rx="6.4" ry="5.4"/><ellipse class="white" cx="93" cy="60" rx="6.4" ry="5.4"/>
      <g class="pupils"><circle cx="68" cy="60" r="2.9"/><circle cx="93" cy="60" r="2.9"/></g>
    </g>
    <path class="brow left" d="M59 50.5h17"/><path class="brow right" d="M85 50.5h17"/>
    <path class="nose" d="M81 63l-2 9 4 1"/>
    <path class="mouth m0" d="M70 86q10-7 21 0"/>
    <path class="mouth m1" d="M71 85q9-3 19-1"/>
    <path class="mouth m2" d="M71 84h19"/>
    <path class="mouth m3" d="M70 82q11 6 21-1"/>
    <path class="mouth m4" d="M68 80q12 13 25 0z"/>
    <ellipse class="talking" cx="80.5" cy="84" rx="8" ry="5.5"/>
  </g>`;

// The lamp's glow is a gradient and not a blur, because not every browser blurs
// a shape inside a drawing.
const table = (seat) => `
  <defs><radialGradient id="glow-${seat}"><stop class="warm-in" offset="0"/><stop class="warm-mid" offset=".45"/><stop class="warm-out" offset="1"/></radialGradient></defs>
  <g class="table">
    <path class="top" d="M6 176q0-9 74-9t74 9v3H6z"/>
    <path class="edge" d="M6 179h148v4q-10 7-74 7t-74-7z"/>
  </g>
  <g class="lamp">
    <circle class="glow" cx="135" cy="146" r="66" fill="url(#glow-${seat})"/>
    <path class="stem" d="M133 150h4v24h-4zM126 173h18v3h-18z"/>
    <path class="shade" d="M126 134h18l7 18h-32z"/>
  </g>`;

const HAND = `
  <g class="hand">
    <path class="cloth" d="M10 178l3-42h18l1 42z"/>
    <path class="skin" d="M11 137v-21q0-3 3-3t3 3v-8q0-3 3-3t3 3v6q0-3 3-3t3 3v6q0-2 2-2 3 0 3 3v11q0 5-4 8l-1 2H14z"/>
  </g>`;

export function figure(seat) {
  const f = HEADS[seat];
  return `<svg class="person" viewBox="0 0 160 192" aria-hidden="true" focusable="false">
    ${HAND}
    <g class="bust">
      <g transform="rotate(${f.tilt} 80 110)">${f.back}</g>
      <path class="neck" d="M69 90h23v26q-11 7-23 0z"/>
      ${f.body}
      <g transform="rotate(${f.tilt} 80 110)">${f.head}${FACE}${f.front}</g>
    </g>
  </svg><svg class="setting" viewBox="0 0 160 192" aria-hidden="true" focusable="false">${table(seat)}</svg>`;
}
