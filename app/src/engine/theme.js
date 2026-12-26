// Per-world, per-level looks. Level 1/2/3 (store.level() 0..2) changes the season / time of day of a world:
//   meadow: spring morning · golden autumn · snowy winter
//   beach:  sunny noon     · pink sunset   · starry night
//   farm:   spring         · harvest       · rainy day with a rainbow
//   dressup (Home): sunny front garden · bedroom · rainy evening in the cosy room
//   map:    the world map's sea: sunny · sunset · starry night
//   dino (Dino Island): bright morning · golden afternoon · blue evening with fireflies
//   snow (Snow Island): sunny snow · pink sunset · night with northern lights
//   build:  sunny sandpit site · brick yard at golden hour · night site with work lights
// stage.js reads the sky/light part, scenery.js the ground/props part, home.js and ui.js the accents.
export const THEMES = {
  meadow: [
    { name: 'Spring meadow', emoji: '🌷', sky: ['#6fbdec', '#c4e8f7', '#fbf3da'], fog: 0xdcedea, hemi: [0xfffaf0, 0xa8cc92, 1.35], sun: [0xfff3de, 2.3], rim: [0xd6e8fb, 1.05] },
    { name: 'Autumn meadow', emoji: '🍂', sky: ['#86c4e8', '#e0ecea', '#fdeccb'], fog: 0xf5e4cd, hemi: [0xfff4e4, 0xd2b67e, 1.35], sun: [0xffe2b8, 2.35], rim: [0xffdcc0, 1.05], tint: [0xff9a3c, 0.14] },
    { name: 'Snowy meadow', emoji: '⛄', sky: ['#86bfe8', '#cfe5f7', '#f3f7fd'], fog: 0xe1ecf8, hemi: [0xf6f9ff, 0xcfddf2, 1.25], sun: [0xfff6ec, 2.1], rim: [0xd3e2fb, 1.1], tint: [0xd8ecff, 0.16] },
  ],
  beach: [
    { name: 'Sunny beach', emoji: '☀️', sky: ['#5cb9e4', '#c9ecf3', '#fdf1d6'], fog: 0xd9eeee, hemi: [0xfffaf0, 0xe8cfa0, 1.35], sun: [0xfff3de, 2.3], rim: [0xd6e8fb, 1.05] },
    { name: 'Sunset beach', emoji: '🌅', sky: ['#a99ae0', '#fbb9c0', '#ffd9a0'], fog: 0xf9c9ba, hemi: [0xffece0, 0xe6b496, 1.35], sun: [0xffd8b8, 2.3], rim: [0xffb4d0, 1.25], tint: [0xff9fb0, 0.14] },
    { name: 'Night beach', emoji: '🌙', sky: ['#1f2c6b', '#40549f', '#7480c8'], fog: 0x4c5fa8, hemi: [0xd8defc, 0x7a7eb8, 1.45], sun: [0xf0f1ff, 2.05], rim: [0xa9bfff, 1.4], tint: [0xa8b8ff, 0.1], night: true },
  ],
  farm: [
    { name: 'Spring farm', emoji: '🌱', sky: ['#74bfea', '#cbebf6', '#fdf2d2'], fog: 0xe9f0dc, hemi: [0xfffaf0, 0xb6d296, 1.35], sun: [0xfff3de, 2.3], rim: [0xd6e8fb, 1.05] },
    { name: 'Harvest farm', emoji: '🎃', sky: ['#8cc6e6', '#e6ebe2', '#fde4b8'], fog: 0xf6e0c0, hemi: [0xfff4e4, 0xd2b070, 1.35], sun: [0xffe0b4, 2.35], rim: [0xffdab8, 1.05], tint: [0xffa040, 0.14] },
    { name: 'Rainbow farm', emoji: '🌈', sky: ['#94afd0', '#c9d9e8', '#eef3f5'], fog: 0xd9e4ea, hemi: [0xf4f7fc, 0xa4c890, 1.45], sun: [0xf8f8ff, 1.95], rim: [0xdce8fb, 1.1], tint: [0xbcd6ff, 0.08] },
  ],
  // Home (id 'dressup'): lights stay warm and bright, since the Home games (and Dress Monkey's own room) play under them
  dressup: [
    { name: 'Sunny garden', emoji: '🌻', sky: ['#6cbcec', '#c6e9f7', '#fcf2d6'], fog: 0xe0efe6, hemi: [0xfffaf0, 0xb4d498, 1.35], sun: [0xfff3de, 2.3], rim: [0xd6e8fb, 1.05] },
    { name: 'Bedroom', emoji: '🧸', sky: ['#7fb6ee', '#cfe4ff', '#fff2e4'], fog: 0xf4ecf6, hemi: [0xfffaf6, 0xe0ccd6, 1.4], sun: [0xfff4e8, 2.2], rim: [0xdce2fb, 1.05] },
    { name: 'Rainy evening', emoji: '🌧️', sky: ['#4c5a8e', '#8a90bc', '#e2c8b8'], fog: 0xeadcd0, hemi: [0xfff3e2, 0xd2b494, 1.4], sun: [0xffebd0, 2.15], rim: [0xd0d8fb, 1.05], tint: [0xffc890, 0.06] },
  ],
  // the building site: a sunny sandpit · a brick yard at golden hour · the site at night under big work lights
  build: [
    { name: 'Sandpit site', emoji: '🚧', sky: ['#66b8ea', '#c2e6f7', '#fdf1d6'], fog: 0xe4eee0, hemi: [0xfffaf0, 0xe2cc9c, 1.35], sun: [0xfff3de, 2.3], rim: [0xd6e8fb, 1.05] },
    { name: 'Brick yard', emoji: '🧱', sky: ['#9cbdea', '#f6dfdc', '#ffe6bc'], fog: 0xf7dcc2, hemi: [0xfff2e2, 0xd6aa80, 1.35], sun: [0xffdfb8, 2.35], rim: [0xffd0b8, 1.1], tint: [0xff9a4a, 0.12] },
    { name: 'Night site', emoji: '🔦', sky: ['#1d2962', '#3b4e98', '#6b7ac2'], fog: 0x4a5a9c, hemi: [0xe4e3ff, 0x82769e, 1.5], sun: [0xfff2dc, 2.1], rim: [0xa9bfff, 1.4], tint: [0xa8b8ff, 0.08], night: true },
  ],
  // Dino Island: warm and leafy. The evening is a clear blue dusk, never dark: five games are played under it.
  dino: [
    { name: 'Dino morning', emoji: '🦕', sky: ['#5fbde6', '#c2ebee', '#fdf3cf'], fog: 0xdff0dc, hemi: [0xfffaee, 0xb2d08c, 1.35], sun: [0xfff2d8, 2.3], rim: [0xd6e8fb, 1.05] },
    { name: 'Golden afternoon', emoji: '🌋', sky: ['#8fc3dc', '#f3e7c4', '#ffd68e'], fog: 0xf8dfae, hemi: [0xfff1da, 0xd3b26c, 1.35], sun: [0xffdca4, 2.4], rim: [0xffd4a8, 1.1], tint: [0xffa63c, 0.13] },
    { name: 'Firefly evening', emoji: '✨', sky: ['#24407f', '#3f74a6', '#7fb4bd'], fog: 0x4f7ea2, hemi: [0xdceaff, 0x6f97a0, 1.5], sun: [0xf2f4ff, 2.05], rim: [0xa9d2ff, 1.4], tint: [0x9fc8ff, 0.09], night: true },
  ],
  // Snow Island: the snow is always shaded blue and violet, and lamplight is the warm note
  snow: [
    { name: 'Sunny snow', emoji: '❄️', sky: ['#5da9e6', '#b9dcf7', '#eef3fd'], fog: 0xdbe6fa, hemi: [0xf7f9ff, 0xc3cdf0, 1.25], sun: [0xfff4e4, 2.1], rim: [0xcfdcfd, 1.15], tint: [0xd4e4ff, 0.12] },
    { name: 'Pink sunset', emoji: '🌅', sky: ['#8f8fdc', '#f3b6d2', '#ffd9b4'], fog: 0xf3cbd8, hemi: [0xffedf0, 0xcdb2dc, 1.3], sun: [0xffd6bc, 2.15], rim: [0xffb4d6, 1.25], tint: [0xffa6c2, 0.12] },
    { name: 'Northern lights', emoji: '🌌', sky: ['#1b2a6b', '#34509e', '#6f8fd0'], fog: 0x5470b8, hemi: [0xdfe4ff, 0x7c86c4, 1.45], sun: [0xf0f3ff, 2.0], rim: [0xa6f0dc, 1.3], tint: [0xa8c0ff, 0.09], night: true },
  ],
};
// The world map (home overview): a sunny sea · a golden sunset · a starry night.
THEMES.map = [
  { name: 'Sunny islands', emoji: '☀️', sky: ['#3fa8ec', '#a8dcfb', '#e8f6ff'], fog: 0xcdeefb, hemi: [0xfff7e8, 0x9fd0c0, 1.5], sun: [0xfff1d6, 2.5], rim: [0xcfe6ff, 1.3] },
  { name: 'Sunset islands', emoji: '🌅', sky: ['#8a86dc', '#ff9fb4', '#ffd08a'], fog: 0xf6c0b8, hemi: [0xffe6d6, 0xd8a8b0, 1.5], sun: [0xffc8a0, 2.5], rim: [0xff9ec8, 1.5], tint: [0xff9fb0, 0.1] },
  { name: 'Starry islands', emoji: '🌙', sky: ['#14205a', '#2f4597', '#6170c6'], fog: 0x2a3a80, hemi: [0xd2daff, 0x6a70b0, 1.6], sun: [0xeef0ff, 2.2], rim: [0x9fb8ff, 1.8], tint: [0xa8b8ff, 0.08], night: true },
];
export function theme(world = 'meadow', level = 0) {
  const w = THEMES[world] || THEMES.meadow;
  return w[Math.max(0, Math.min(2, level | 0))];
}
