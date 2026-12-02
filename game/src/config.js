// Arunika GP — every tuning number and colour in one place.
//
// The world is a 1920x1080 paddock; the camera follows the player, so the
// cars stay big on screen while the minimap shows the whole circuit. The
// canvas itself is a fixed 1280x720 logical area that the renderer scales.
export const WORLD = { width: 1920, height: 1080 };
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** A race is this many laps of the circuit. */
export const LAPS = 3;
/** Cars on the grid: the player plus five rivals. */
export const FIELD_SIZE = 6;

/** The circuit's centreline, clockwise, in world coordinates. The bottom
 * straight (points 0-1) holds the start/finish line; the top of the loop
 * dips twice, which is what makes the shape easy to remember. */
export const TRACK_POINTS = [
  [450, 894], [1140, 894], [1515, 870], [1695, 750], [1725, 570],
  [1635, 390], [1440, 285], [1170, 248], [960, 330], [780, 248],
  [540, 278], [330, 390], [240, 585], [278, 765], [345, 855],
];
/** Half the asphalt width, in pixels. */
export const TRACK_HALF_WIDTH = 62;
/** Where the start/finish line sits, as a fraction along the centreline. */
export const START_AT = 0.1;

export const CAR = {
  length: 34,
  width: 18,
  /** Top speed on asphalt, px/s (about 198 km/h on the readout). */
  topSpeed: 540,
  /** Top speed on the grass, px/s. */
  grassTopSpeed: 240,
  accel: 430,
  brake: 700,
  reverseTop: 160,
  /** Steering, radians per second at full lock and low speed. */
  steerRate: 2.6,
  /** Speed above which hard steering starts a drift. */
  driftSpeed: 230,
};

export const PALETTE = {
  grass: '#3d7a3a',
  grassDark: '#356b33',
  grassLight: '#478a41',
  asphalt: '#3b3f47',
  asphaltEdge: '#e8e8e8',
  kerbRed: '#d84040',
  kerbWhite: '#f2f2f2',
  centreLine: '#ffd94d',
  wall: '#c8ccd4',
  grandstand: '#8a6d3b',
  tree: '#2c5a28',
  treeLight: '#3a7034',
  panel: '#10131a',
  panelEdge: '#2a2f3a',
  text: '#f4f6f8',
  muted: '#9aa3b2',
  gold: '#ffd94d',
  player: '#ff7a1a',
  rivals: ['#2f8cff', '#37c978', '#9b59d0', '#ff4d7e', '#f2c94c'],
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap is kept between visits (this browser only). */
export const BEST_KEY = 'arunika-gp.best-lap';
