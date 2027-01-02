import { AABB, BoxShape, RevoluteJoint, Vec2, World } from 'planck';
import type { Body, Fixture, Joint } from 'planck';
import { isAsleep } from './animals';
import { Beams } from './beams';
import { Bees } from './bees';
import { Bellows } from './bellows';
import { Bells } from './bells';
import { Belts } from './belts';
import { BonusTracker } from './bonus';
import { Bubbles } from './bubbles';
import { buildPiece } from './buildPiece';
import { Burrows } from './burrows';
import { Cannons } from './cannon';
import { Cans } from './cans';
import { isSlick } from './coat';
import { Carts, isCart } from './carts';
import { Circuits, isElectric } from './circuits';
import { holds } from './conditions';
import { Crates } from './crates';
import { Crows } from './crow';
import { DayNight, goesByTheSun } from './daynight';
import { Dominoes, isDomino } from './dominoes';
import { Echoes } from './echo';
import { Drops, isDrop } from './drops';
import { Eggs } from './eggs';
import { DRAWN as FRESH } from './elastic';
import { Eraser } from './eraser';
import { Followers, isFollower } from './followers';
import { Fires } from './fire';
import { Flags } from './flags';
import { Flood } from './flood';
import { Gates, cutAtGates, isGatePiece } from './gates';
import { Gears, isHub } from './gears';
import { clampToBoard, dist, lerp, nearestOnPath, pathLength, segmentHitsRect, simplify } from './geometry';
import { Geysers } from './geyser';
import { Gliders } from './glider';
import { Goats } from './goat';
import { Golden } from './golden';
import { Hatching, hatches } from './hatching';
import { Silos, isGrain } from './grain';
import { Herd, isHerder } from './herd';
import { Hush } from './hush';
import { HONEY_ROUNDS, Honey, type Spot } from './honey';
import { Airships, isAirship } from './hotair';
import { InkPot } from './inkPot';
import { Jellies, isJelly } from './jelly';
import { INK_CHOICES, isChain, isRope, springOf } from './inks';
import { Keys, isKeyPiece } from './keys';
import { LIFT_ROUNDS, Lifts } from './lifts';
import { shuns } from './lights';
import { Magnets } from './magnets';
import { Ice, meltsAway } from './melt';
import { Mills, cutAtMills, isMill } from './mills';
import { Mirror, across, reflect } from './mirror';
import { Moles } from './mole';
import { gravityOf } from './moon';
import { Mud } from './mud';
import { Pigs } from './pig';
import { Placing } from './placing';
import { Planets, footingOf, isPlanet } from './planets';
import { Mushrooms, isPatch } from './mushrooms';
import { Oneways, isOneway } from './oneway';
import { Paint, isPainty } from './paint';
import { Pond } from './pond';
import { Popcorn, isCorn } from './popcorn';
import { Rockets } from './rockets';
import { CLAY_SUBSTEPS, MAX_ROPE, SUBSTEPS, Ropes, middleOf, type Rope, type RopeLink } from './rope';
import { Scales } from './scales';
import { inksOf, nailsOf, type SketchLine } from './sketch';
import { Slings, type Pull } from './sling';
import { Snaps } from './snaps';
import { Knife } from './knife';
import { Snips } from './snips';
import { Snow, isSnowball } from './snow';
import { Storm } from './storm';
import { Stamps, readStamp, stampLine, type StampPose } from './stamps';
import { isSparing } from './thirdStar';
import { Tilt } from './tilt';
import { Tractors, isTractor } from './tractor';
import { DOT_INK, DOT_R, DRAWN_DAMPING, HALF, bodiesOf, buildDot, buildLine, inkCost } from './stroke';
import {
  BOARD_H,
  BOARD_W,
  type Cond,
  type InkChoice,
  type LevelDef,
  type PenId,
  type PieceDef,
  type Result,
  type Status,
  type Vec,
  type ZoneDef,
} from './types';
import { Upside } from './upside';
import { Turnstiles, isTurnstile } from './turnstile';
import { Vanish } from './vanish';
import { Vines } from './vines';
import { Walkers, isWalker } from './walkers';
import { Whirls } from './whirl';
import { Whistle } from './whistle';
import { Yard, isYardPiece } from './yard';
import { Zip, isHook, isZip } from './zip';
import { Hops } from './hop';
import { Swaps } from './swap';
import { Frost } from './frost';
import { Scarecrows } from './scarecrows';
import { MagnetInk } from './magnetInk';
import { Sprouts } from './sprout';
import { Pens } from './pens';
import { dotOf, halfOf, inkRate, dotInk, penFor } from './nibs';
import { Panels, cutOf } from './panels';
import { Rivals } from './rival';
import { Chutes } from './chutes';
import { Portals } from './portals';
import { Clay } from './clay';
import { Motors } from './motorInk';
import { Rewinds } from './rewind';
import { Gusts } from './gusts';
import { Levers } from './levers';
import { Clones } from './clones';
import { Yokes } from './yokes';
import { Talents } from './talents';
import type { Part } from './parts';

/** Pointer samples closer than this to the previous one are ignored. */
const MIN_STEP = 0.1;
/** A rope begun on a gate has its first point right on the edge of it, give or take this much. */
const KNOT_SLACK = 0.02;
/** Hard cap on the ink in one shape, so a stroke can't grow without bound. */
const MAX_INK = 70;
/** Simplification tolerance for drawn lines (metres). About a pixel on a phone. */
export const SIMPLIFY_EPS = 0.035;
/** At most this many physics steps per rendered frame, so a slow frame can't snowball. */
const MAX_STEPS_PER_FRAME = 4;
const STEP = 1 / 60;
/** A tap this close to the middle of a drawn line still counts as a tap on it (metres). */
export const PIN_REACH = 0.45;
/**
 * Drag in a pin, as a fraction of the shape's weight times its size. Scaled so that small and large
 * shapes swing alike: enough to bring a pendulum to rest, too little to hold one up at an angle.
 */
export const PIN_FRICTION = 0.03;
const PIN_DAMPING = 0.2;
/** A floating shape is let go once all of it is this far above the top of the board. */
const DRIFT_MARGIN = 1;

export interface Pose {
  x: number;
  y: number;
  a: number;
}

export interface DrawnShape {
  body: Body;
  /** Polyline in the body's local frame. A single point means a dot. */
  points: Vec[];
  /** What it was drawn with. */
  ink: InkChoice;
  /** Pose before the latest physics step, for smooth rendering between steps. */
  prev: Pose;
  /**
   * Rope, and lines that have burnt in two: the bodies it is made of. `body` is one of them. Use `bodiesOf` (stroke.ts) wherever every
   * part of a shape matters.
   */
  links?: Body[];
  /** Rope only: its links in detail, and what its ends are tied to. */
  rope?: Rope;
  /** Rope that has burnt in two or more: all that is left of it, `rope` being the longest. */
  ropes?: Rope[];
  /** Floated off the top of the board, burnt, vanished, or rubbed out. It still counts as a shape used, but takes no further part. */
  gone?: boolean;
  /** It is gone because the player rubbed it out. */
  rubbed?: boolean;
  /** Not something the player drew: it was there from the start (sketch.ts), or scissors have cut it off another shape. It lives its own life from then on, but doesn't count (see `Game.shapes`). */
  half?: boolean;
  /** Vanishing ink only: when it goes, by the clock in vanish.ts. */
  goes?: number;
  /** On levels with a mirror: this is the reflection of that shape. It doesn't count either, so it is a `half` as well. */
  twin?: DrawnShape;
  /** On levels with `pens`: the pen it was drawn with, if that was not the normal one. */
  pen?: PenId;
}

/** A pin the player has put through a drawn shape. The shape turns around it. */
export interface Pin {
  /** Where it is stuck in the board. */
  at: Vec;
  shape: DrawnShape;
  joint: Joint;
  /** It belongs to the level, and holds up a line that was there from the start. The player can't take it out. */
  built?: true;
  /** On levels cut into small boards: it is that pin once more, through the copy of its shape on another board, and no pin on the count. */
  of?: Pin;
}

/** What a tap would act on: a spot on a drawn shape, or the pin already there. */
export interface PinAim {
  shape: DrawnShape;
  /** The spot in the shape's local frame, so it stays right if the shape moves before the finger lifts. */
  local: Vec;
  /** Rope only: the link that spot is on, whose frame `local` is in. */
  link?: Body;
  pin?: Pin;
}

/** `denied`: there is a shape there, but it can't be pinned. `missed`: nothing there to pin. */
export type PinResult = 'pinned' | 'unpinned' | 'denied' | 'missed';

export interface PieceInstance {
  def: PieceDef;
  body: Body;
  prev: Pose;
}

/**
 * One attempt at one level. Pure simulation: no DOM, no timers.
 * The UI feeds it pointer positions and frame deltas; tests feed it scripted strokes.
 *
 * The board stays frozen until the first shape is drawn, so the player always
 * gets to study the setup before anything moves. On levels with pins it stays frozen
 * until start() is called, so shapes can be pinned before they fall.
 */
export class Game {
  readonly level: LevelDef;
  /** How tall the board is, in metres. */
  readonly height: number;
  readonly world: World;
  readonly pieces: PieceInstance[] = [];
  readonly drawn: DrawnShape[] = [];
  readonly pins: Pin[] = [];
  /** What the player can draw with here. More than one on levels with a choice. */
  readonly inks: readonly InkChoice[];
  readonly zones = new Map<string, ZoneDef>();

  status: Status = 'ready';
  /** Seconds of simulation since the first shape landed (or, with pins, since the player let go). */
  time = 0;
  /** How long the win conditions have currently been true. */
  held = 0;
  /** Stroke being drawn right now, in world coordinates. */
  stroke: Vec[] | null = null;
  /** The ink of that stroke. Picking another one meanwhile only counts from the next stroke on. */
  strokeInk: InkChoice;
  /** And its pen, on levels with `pens`. Everywhere else it is the normal one. */
  strokePen: PenId;
  /** True while the pointer is somewhere the line can't follow. */
  strokeBlocked = false;

  /** The slingshot that is being pulled back right now, and how far. Only for show, until it is let go. */
  pull: Pull | null = null;

  /** 0..1: how far the current frame sits between the last two physics steps. */
  alpha = 1;
  /** Seconds the board has been completely still while an attempt is running. */
  settledFor = 0;
  /** Where the pointer is while the line is blocked, so the UI can show the gap. */
  blockedAt: Vec | null = null;
  /** The line is blocked by something that is in the way of its reflection. */
  twinBlocked = false;

  /** Fans, trampolines and foxes, on levels that have them. */
  readonly yard: Yard | null;
  /** The water, on levels that have some. */
  readonly pond: Pond | null;
  /** The rising water, on levels that have a flood. */
  readonly flood: Flood | null;
  /** The mud, on levels that have some. */
  readonly mud: Mud | null;
  /** Where everything falls up, on levels that have that. */
  readonly upside: Upside | null;
  /** Little planets, on levels that have them. */
  readonly planets: Planets | null;
  /** Snowballs, on levels that have them. */
  readonly snow: Snow | null;
  /** Breakable pieces, on levels that have them. */
  readonly eggs: Eggs | null;
  /** Magnets, on levels that have them. */
  readonly magnets: Magnets | null;
  /** Things that can be smashed out of the way, on levels that have them. */
  readonly crates: Crates | null;
  /** Firework rockets, on levels that have them. */
  readonly rockets: Rockets | null;
  /** What becomes of thin planks, on levels that have them. */
  readonly snaps: Snaps | null;
  /** Blocks of ice, on levels that have them. */
  readonly ice: Ice | null;
  /** What burns, on levels where something is on fire. */
  readonly fires: Fires | null;
  /** Buttons and gates, on levels that have them. */
  readonly gates: Gates | null;
  /** Conveyor belts, on levels that have them. */
  readonly belts: Belts | null;
  /** Chicks that walk after the hen, on levels that have them. */
  readonly followers: Followers | null;
  /** Hens that walk in their sleep, on levels that have them. */
  readonly walkers: Walkers | null;
  /** Eggs that hatch, on levels that have them. */
  readonly hatching: Hatching | null;
  /** Holes that lead to each other, on levels that have them. */
  readonly burrows: Burrows | null;
  /** The wheels of hen houses, on levels that have them. */
  readonly carts: Carts | null;
  /** Windmills, on levels that have them. */
  readonly mills: Mills | null;
  /** Hubs and the wheels on them, on levels that have them. */
  readonly gears: Gears | null;
  /** Tractors, on levels that have them. Their axles are hubs. */
  readonly tractors: Tractors | null;
  /** Turnstiles, on levels that have them. */
  readonly turnstiles: Turnstiles | null;
  /** One-way platforms, on levels that have them. */
  readonly oneways: Oneways | null;
  /** Paint pots, and nests that only take one colour, on levels that have them. */
  readonly paint: Paint | null;
  /** Lifts on pulleys, on levels that have them. */
  readonly lifts: Lifts | null;
  /** Pairs of scales, on levels that have them. */
  readonly scales: Scales | null;
  /** Scissors, on levels that have them. */
  readonly snips: Snips | null;
  /** Rope ink, on levels that offer it. */
  readonly ropes: Ropes | null;
  /** Honey ink, on levels that offer it. */
  readonly honey: Honey | null;
  /** Batteries, and what they power, on levels that have any of that. */
  readonly circuits: Circuits | null;
  /** Slingshots, on levels that have them. */
  readonly slings: Slings | null;
  /** For rubbing out what has been drawn, on levels that allow it. */
  readonly eraser: Eraser | null;
  readonly knife: Knife | null;
  /** For having things stand still for a while, on levels that allow it. */
  readonly whistles: Whistle | null;
  /** Vanishing ink, on levels that offer it. */
  readonly vanish: Vanish | null;
  /** Echo ink, on levels that offer it. */
  readonly echoes: Echoes | null;
  /** Glider ink, on levels that offer it. */
  readonly gliders: Gliders | null;
  /** Ready-made shapes, on levels where those take the place of drawing. */
  readonly stamps: Stamps | null;
  /** The mirror down the middle, on levels that have one. */
  readonly mirror: Mirror | null;
  /** Goats, on levels that have them. */
  readonly goats: Goats | null;
  /** Crows, on levels that have them. */
  readonly crows: Crows | null;
  /** Lightning, on levels with a thunderstorm. */
  readonly storm: Storm | null;
  /** Bee hives, on levels that have them. */
  readonly bees: Bees | null;
  /** Bells, and the tune to play on them, on levels that have them. */
  readonly bells: Bells | null;
  /** Bellows, on levels that have them. */
  readonly bellows: Bellows | null;
  /** Dominoes, on levels that have them. */
  readonly dominoes: Dominoes | null;
  /** Moles, on levels that have them. */
  readonly moles: Moles | null;
  /** Cannons, on levels that have them. */
  readonly cannons: Cannons | null;
  /** Geysers, on levels that have them. */
  readonly geysers: Geysers | null;
  /** Bubble wands and what they have blown, on levels that have them. */
  readonly bubbles: Bubbles | null;
  /** Whirlwinds, on levels that have them. */
  readonly whirls: Whirls | null;
  /** Pigs, on levels that have them. */
  readonly pigs: Pigs | null;
  /** Sheepdogs and sheep, on levels that have them. */
  readonly herd: Herd | null;
  /** Sleeping dogs, and the noise that wakes them, on levels that have them. */
  readonly hush: Hush | null;
  /** Vines in their pots, on levels that have them. */
  readonly vines: Vines | null;
  /** Watering cans, on levels that have them. */
  readonly cans: Cans | null;
  /** Silos and their grain, on levels that have them. */
  readonly silos: Silos | null;
  /** Which way is down, on levels where the board can be tipped. */
  readonly tilt: Tilt | null;
  /** Blocks of jelly, on levels that have them. */
  readonly jellies: Jellies | null;
  /** Mushrooms that shrink and grow things, on levels that have them. */
  readonly mushrooms: Mushrooms | null;
  /** Kernels of popcorn, on levels that have them. */
  readonly popcorn: Popcorn | null;
  /** Spotlights and sunflower buds, on levels that have them. */
  readonly beams: Beams | null;
  /** Hot-air balloons, on levels that have them. */
  readonly airships: Airships | null;
  /** Zip lines and gondolas, on levels that have them. */
  readonly zip: Zip | null;
  /** Keys, and the doors and cages they open, on levels that have them. */
  readonly keys: Keys | null;
  /** Drops of ink that fill the pot up again, on levels that have them. */
  readonly drops: Drops | null;
  /** The time of day, on levels where anything goes by it. */
  readonly daynight: DayNight | null;
  /** The piece that the player puts somewhere before it all starts, on levels that have one. */
  readonly placing: Placing | null;
  /** Hops, on levels that allow them. */
  readonly hops: Hops | null;
  /** Swaps, on levels that allow them. */
  readonly swaps: Swaps | null;
  /** Ponds that freeze at a tap, on levels that allow that. */
  readonly frosts: Frost | null;
  /** Scarecrows, on levels that have them or hand them out. */
  readonly scarecrows: Scarecrows | null;
  /** Magnet ink, on levels that offer it. */
  readonly magnetInk: MagnetInk | null;
  /** Growing ink, on levels that offer it. */
  readonly sprouts: Sprouts | null;
  /** Thick and thin pens, on levels that offer them. */
  readonly pens: Pens | null;
  /** The small boards of a triplet, on levels that are cut into them. */
  readonly panels: Panels | null;
  /** Rival roosters, on levels that have them. */
  readonly rivals: Rivals | null;
  /** Parachutes, on levels where somebody has one. */
  readonly chutes: Chutes | null;
  /** Portal ink, on levels that offer it. */
  readonly portals: Portals | null;
  /** Clay ink, on levels that offer it. */
  readonly clay: Clay | null;
  /** Motor ink, on levels that offer it. */
  readonly motors: Motors | null;
  /** Rewinds, on levels that allow them. */
  readonly rewinds: Rewinds | null;
  /** Gusts that the player blows, on levels that allow them. */
  readonly gusts: Gusts | null;
  /** Levers, on levels that have them. */
  readonly levers: Levers | null;
  /** Doublings, on levels that allow them. */
  readonly clones: Clones | null;
  /** Hens tied to one another, on levels that have them. */
  readonly yokes: Yokes | null;
  /** Hens with a talent, on levels that have them. */
  readonly talents: Talents | null;
  /** Those of them (parts.ts) that this level has. */
  private readonly parts: readonly Part[];
  /** Checkpoints, on levels that have them. */
  readonly flags: Flags | null;
  /** Watches the extra challenge, on levels that have one. */
  readonly bonus: BonusTracker | null;
  /** The hidden golden egg, where there is one still to be found. */
  readonly golden: Golden | null;

  private readonly byId = new Map<string, Body>();
  /** Only on levels with an `inkLimit`. */
  protected readonly pot: InkPot | null;
  private picked: InkChoice;
  private penPicked: PenId;
  protected ink = 0;
  /** How far elastic is stretched when it is put on the board. Only in free play can that be anything but freshly drawn. */
  protected laid = FRESH;
  private acc = 0;

  constructor(level: LevelDef) {
    this.level = level;
    this.height = level.tall ?? BOARD_H;
    this.world = new World({ gravity: new Vec2(0, -gravityOf(level)) });
    this.buildBounds();
    // The frames between the small boards of a triplet are walls like those: there before anybody looks at what is on the board.
    this.panels = cutOf(level) ? new Panels(this, cutOf(level)!, { spot: (p) => this.spotFree(p), way: (a, b) => this.wayFree(a, b) }) : null;
    for (const def of level.pieces) this.addPiece(def);
    for (const z of level.zones ?? []) this.zones.set(z.id, z);
    this.pot = level.inkLimit === undefined ? null : new InkPot(level.inkLimit, DOT_INK, (path) => simplify(path, SIMPLIFY_EPS));
    this.inks = level.inks?.length ? level.inks : [level.ink ?? 'normal'];
    this.picked = this.strokeInk = this.inks[0];
    this.penPicked = this.strokePen = level.pens?.[0] ?? 'normal';
    const inked = inksOf(this.inks, level);
    this.softenLandings(inked);
    // Before anybody makes a list of what there is on the board: their beams and pans are bodies that are no pieces.
    this.jellies = level.pieces.some(isJelly) ? new Jellies(this.world, this.pieces) : null;
    this.scales = level.pieces.some((p) => p.scale) ? new Scales(this) : null;
    // Ahead of whatever else listens to contacts, so that they can tell which ones count for nothing.
    this.oneways = level.pieces.some(isOneway) ? new Oneways(this.world, this.pieces) : null;
    this.portals = inked.has('portal') ? new Portals(this, (a, b) => this.segmentClear(a, b)) : null;
    this.paint = level.pieces.some(isPainty) ? new Paint(this) : null;
    this.mirror = level.mirror ? new Mirror() : null;
    this.yard = level.pieces.some((p) => isYardPiece(p) || p.bellows) || level.gusts ? new Yard(this.world, this.pieces) : null;
    if (this.oneways && this.yard) {
      this.yard.lets = (body, dir) => this.oneways!.isOpenTo(body, dir);
      this.yard.look();
    }
    if (level.dark && this.yard) this.yard.shuns = (nose, dir) => shuns(this, nose, dir);
    // A flood swallows the ponds, so then the water is not the level's own list.
    this.pond = level.water?.length || level.flood ? new Pond(this.world, level.flood ? [...(level.water ?? [])] : level.water!, this.pieces) : null;
    this.flood = level.flood ? new Flood(level.flood, this.pond!, this.pieces, this.yard, level.free) : null;
    this.mud = level.mud?.length ? new Mud(this.world, level.mud, new Set(this.pieces.filter((p) => p.def.shape.kind === 'mill').map((p) => p.body))) : null;
    this.upside = level.upside?.length ? new Upside(this.world, level.upside) : null;
    this.planets = level.pieces.some(isPlanet) ? new Planets(this.world, this.pieces, this.upside !== null) : null;
    if (this.planets) {
      for (const f of this.yard?.foxes ?? []) f.round = footingOf(this.world, f.def, f.body);
      for (const p of this.pieces) copyPose(p.body, p.prev);
    }
    this.eggs = level.pieces.some((p) => p.fragile !== undefined) ? new Eggs(this.world, this.pieces) : null;
    this.magnets = level.pieces.some((p) => p.magnet) ? new Magnets(this.world, this.pieces) : null;
    this.crates = level.pieces.some((p) => p.breaks !== undefined || p.snaps !== undefined)
      ? new Crates(this.world, this.pieces, (plank, at, motion) => this.snaps?.snap(plank, at, motion))
      : null;
    this.gates = level.pieces.some(isGatePiece) ? new Gates(this.world, this.pieces) : null;
    if (this.gates) this.yard?.look();
    this.belts = level.pieces.some((p) => p.belt) ? new Belts(this.world, this.pieces, this.gates) : null;
    // After the belts: their legs add to what a belt does.
    this.followers = level.pieces.some((p) => isFollower(p) || hatches(p)) ? new Followers(this.world, this.pieces) : null;
    this.walkers = level.pieces.some(isWalker) ? new Walkers(this) : null;
    this.burrows = level.pieces.some((p) => p.burrow) ? new Burrows(this.world, this.pieces, level.free) : null;
    this.carts = level.pieces.some(isCart) ? new Carts(this.pieces) : null;
    this.gears = level.pieces.some((p) => isHub(p) || isTractor(p)) ? new Gears(this, this.byId.get('floor')!, this.pieces, (f) => this.blocksInk(f)) : null;
    // A motor on a hub is as tireless as a mill, so it takes the same eye to tell when all the rest has come to a stop.
    this.mills = level.pieces.some(isMill) || this.gears?.hubs.some((h) => h.speed) ? new Mills(this.world, this.byId.get('floor')!, this.pieces) : null;
    this.tractors = level.pieces.some(isTractor) ? new Tractors(this.world, this.pieces, this.gears!, () => this.ropes) : null;
    this.turnstiles = level.pieces.some(isTurnstile) ? new Turnstiles(this.world, this.byId.get('floor')!, this.pieces) : null;
    const foxes = new Set(this.pieces.filter((p) => p.def.shape.kind === 'fox' || p.def.shape.kind === 'crow').map((p) => p.body));
    this.ropes = [...inked].some(isChain)
      ? new Ropes(this.world, (body, at) => !foxes.has(body) && !isGrain(body) && !this.inNoDraw(at), (at) => this.pointClear(at), [...inked].some(isRope) ? SUBSTEPS : CLAY_SUBSTEPS)
      : null;
    this.honey = inked.has('honey') ? new Honey(this.world, foxes, (at) => this.inNoDraw(at), (at) => this.pointClear(at)) : null;
    for (const p of this.pieces) if (isSlick(p.def)) this.honey?.know(p.body, 'ice');
    if (this.eggs && (this.honey || level.pieces.some(isCorn) || level.pieces.some((p) => p.silo))) this.eggs.soft = (body) => Boolean(this.honey?.has(body) || this.popcorn?.isPopped(body) || isGrain(body));
    this.slings = level.pieces.some((p) => p.sling) ? new Slings(this.world, this.pieces, (body) => (this.honey ? this.honey.clump(body) : [body])) : null;
    this.stamps = level.stamps?.length ? new Stamps(level.stamps, this.world, this.height, level.noDraw ?? [], (f) => this.blocksInk(f), this.mirror, (p) => Boolean(this.keys?.shuts(p))) : null;
    this.eraser = level.erasers ? new Eraser(level.erasers) : null;
    this.whistles = level.whistles ? new Whistle(this, level.whistles) : null;
    if (this.whistles && this.yard) this.yard.halted = (fox, dir) => this.whistles!.inFrontOf(fox, dir);
    if (this.whistles && this.gates) this.gates.still = this.whistles.still;
    this.vanish = inked.has('vanish') ? new Vanish(this) : null;
    this.echoes = this.inks.includes('echo') ? new Echoes(this, (f) => this.blocksInk(f) || Boolean(this.tractors?.letsPen(f.getBody())), (solid, half) => this.addSolid(solid, half, 'echo')) : null;
    this.gliders = inked.has('glider') ? new Gliders(this) : null;
    this.snow = level.pieces.some(isSnowball)
      ? new Snow(this.pieces, (body, r) => {
          this.pond?.resize(body, r);
          this.burrows?.resized(body);
        }, level.free)
      : null;
    this.rockets = level.pieces.some((p) => p.rocket) ? new Rockets(this.world, this.pieces, this.pond, this.height) : null;
    // In free play a fire can be gone, and what it lit still be burning.
    this.fires = level.free || level.storm || level.pieces.some((p) => p.fire || p.firefly) ? new Fires(this) : null;
    this.ice = level.pieces.some(meltsAway)
      ? new Ice(this.pieces, (body, outline, share) => {
          this.pond?.resize(body, outline);
          this.burrows?.resized(body);
          this.mud?.resized(body);
          this.jellies?.resized(body, share);
          this.ropes?.shrink(body, share);
        })
      : null;
    this.snaps = level.pieces.some((p) => p.snaps !== undefined || p.half) ? new Snaps(this, (def) => this.addPiece(def)) : null;
    this.lifts = level.pieces.some((p) => p.lift) ? new Lifts(this) : null;
    this.snips = level.pieces.some((p) => p.snips) ? new Snips(this, this.pieces) : null;
    this.knife = level.knives ? new Knife(this, level.knives, (at) => this.inNoDraw(at)) : null;
    this.goats = level.pieces.some((p) => p.shape.kind === 'goat') ? new Goats(this) : null;
    this.crows = level.pieces.some((p) => p.shape.kind === 'crow') ? new Crows(this) : null;
    this.storm = level.storm ? new Storm(this, level.storm) : null;
    this.circuits = level.pieces.some(isElectric) ? new Circuits(this, (at) => this.pointClear(at)) : null;
    if (this.circuits) this.yard?.look();
    this.hatching = level.pieces.some(hatches) ? new Hatching(this) : null;
    this.bees = level.pieces.some((p) => p.bees) ? new Bees(this) : null;
    this.bells = level.pieces.some((p) => p.bell) ? new Bells(this) : null;
    this.bellows = level.pieces.some((p) => p.bellows) ? new Bellows(this) : null;
    this.dominoes = level.pieces.some(isDomino) ? new Dominoes(this) : null;
    this.moles = level.pieces.some((p) => p.mole) ? new Moles(this) : null;
    this.cannons = level.pieces.some((p) => p.cannon) ? new Cannons(this) : null;
    this.geysers = level.pieces.some((p) => p.geyser) ? new Geysers(this) : null;
    this.pigs = level.pieces.some((p) => p.shape.kind === 'pig') ? new Pigs(this) : null;
    this.herd = level.pieces.some(isHerder) ? new Herd(this) : null;
    this.hush = level.pieces.some(isAsleep) ? new Hush(this) : null;
    this.vines = level.pieces.some((p) => p.vine) ? new Vines(this) : null;
    this.cans = level.pieces.some((p) => p.pours) ? new Cans(this) : null;
    this.silos = level.pieces.some((p) => p.silo) ? new Silos(this) : null;
    this.tilt = level.tilt ? new Tilt(this.world, level.tilt) : null;
    this.mushrooms = level.pieces.some(isPatch) ? new Mushrooms(this) : null;
    this.popcorn = level.pieces.some(isCorn) ? new Popcorn(this) : null;
    this.beams = level.pieces.some((p) => p.beam || p.bud) ? new Beams(this) : null;
    this.bubbles = level.pieces.some((p) => p.wand) ? new Bubbles(this) : null;
    this.whirls = level.pieces.some((p) => p.whirl) ? new Whirls(this) : null;
    if (this.bubbles && this.pond) this.pond.dry = (body) => this.bubbles!.holds(body);
    this.airships = level.pieces.some(isAirship) ? new Airships(this) : null;
    this.zip = level.pieces.some(isZip) ? new Zip(this) : null;
    this.keys = level.pieces.some(isKeyPiece) ? new Keys(this) : null;
    this.drops = this.pot && level.pieces.some(isDrop) ? new Drops(this, (metres) => this.pot!.pour(metres)) : null;
    this.daynight = goesByTheSun(level) ? new DayNight(this) : null;
    this.flags = level.checkpoints?.length ? new Flags(level, this.pieces) : null;
    this.bonus = level.bonus ? new BonusTracker(level.bonus) : null;
    this.golden = level.golden ? new Golden(this.world, this.pieces, level.golden.at, level.golden.secret) : null;
    // A line each for the parts that came in together (parts.ts). Whoever has to be made earlier or later moves its own.
    this.hops = level.hops ? new Hops(this, level.hops) : null;
    this.swaps = level.swaps ? new Swaps(this, level.swaps) : null;
    this.frosts = level.frosts ? new Frost(this, level.frosts) : null;
    this.scarecrows = level.scarecrows || level.pieces.some((p) => p.scarecrow) ? new Scarecrows(this, level.scarecrows ?? 0, (def) => this.addPiece(def), (at) => this.inNoDraw(at)) : null;
    this.magnetInk = inked.has('magnet') ? new MagnetInk(this) : null;
    this.sprouts = inked.has('sprout') ? new Sprouts(this, (f) => this.blocksInk(f), (p) => this.inNoDraw(p)) : null;
    this.pens = level.pens?.length ? new Pens(this) : null;

    // Triplets: `panels` is made above, with the walls.

    this.rivals = level.pieces.some((p) => p.rival) ? new Rivals(this) : null;
    this.chutes = level.pieces.some((p) => p.chute) ? new Chutes(this) : null;
    this.clay = inked.has('clay') ? new Clay(this) : null;
    this.motors = inked.has('motor') ? new Motors(this) : null;
    this.rewinds = level.rewinds ? new Rewinds(this, level.rewinds) : null;
    this.gusts = level.gusts ? new Gusts(this, level.gusts) : null;
    this.levers = level.pieces.some((p) => p.lever) ? new Levers(this, level.flips ?? Infinity) : null;
    this.clones = level.clones ? new Clones(this, level.clones, (def) => this.addPiece(def), (solid, half, ink) => this.addSolid(solid, half, ink, true)) : null;
    this.yokes = level.pieces.some((p) => p.yoke) ? new Yokes(this) : null;
    this.talents = level.pieces.some((p) => p.talent) ? new Talents(this) : null;
    this.parts = [this.hops, this.swaps, this.frosts, this.scarecrows, this.magnetInk, this.sprouts, this.pens, this.panels, this.rivals, this.chutes, this.portals, this.clay, this.motors, this.rewinds, this.gusts, this.levers, this.clones, this.yokes, this.talents].filter((p) => p !== null);
    for (const line of level.sketch ?? []) this.addSketch(line);
    this.placing = level.placing ? new Placing(this, level.placing) : null;
    this.paint?.look();
  }

  // ---------------------------------------------------------------- setup

  /** A line that is there from the start. */
  private addSketch(line: SketchLine): void {
    const { points, ink = 'normal' } = line;
    const dot = pathLength(points) < MIN_STEP;
    if (dot) this.addSolid(buildDot(this.world, points[0], ink), DOT_R, ink);
    else if (isRope(ink)) this.addRope(this.ropes!, points, ink);
    else this.addSolid(buildLine(this.world, points, ink), HALF, ink);
    const shape = this.drawn[this.drawn.length - 1];
    shape.half = true;
    for (const at of nailsOf(line)) {
      const reach = (link: RopeLink) => dist(at, nearestOnPath(at, [link.a, link.b].map((p): Vec => [p[0] + link.body.getPosition().x, p[1] + link.body.getPosition().y])));
      const body = shape.rope ? shape.rope.links.reduce((a, b) => (reach(b) < reach(a) ? b : a)).body : shape.body;
      this.pins.push({ at, shape, joint: this.nail(body, body.getLocalPoint(new Vec2(...at))), built: true });
      body.setAngularDamping(PIN_DAMPING);
    }
  }


  private buildBounds(): void {
    const mk = (id: string, hw: number, hh: number, cx: number, cy: number) => {
      const b = this.world.createBody({ type: 'static', position: new Vec2(cx, cy) });
      b.createFixture({ shape: new BoxShape(hw, hh), friction: 0.6 });
      this.byId.set(id, b);
    };
    mk('floor', BOARD_W, 1, BOARD_W / 2, -1);
    // They go on far above the board, for whatever is thrown up there.
    const more = (this.height - BOARD_H) / 2;
    mk('leftWall', 1, 40 + more, -1, 38 + more);
    mk('rightWall', 1, 40 + more, BOARD_W + 1, 38 + more);
  }

  private addPiece(def: PieceDef): PieceInstance {
    const { body, zone } = buildPiece(this.world, this.byId.get('floor')!, def);
    if (zone) this.zones.set(zone.id, zone);
    this.byId.set(def.id, body);
    const piece = { def, body, prev: poseOf(body) };
    this.pieces.push(piece);
    return piece;
  }

  /** Bouncy shapes don't spring off everything they meet (see springOf), so contacts are sorted out as they begin. */
  private softenLandings(inked: ReadonlySet<InkChoice>): void {
    if (!inked.has('bouncy')) return;
    this.world.on('begin-contact', (contact) => {
      const a = contact.getFixtureA().getBody();
      const b = contact.getFixtureB().getBody();
      const da = this.drawn.find((d) => bodiesOf(d).includes(a));
      const db = this.drawn.find((d) => bodiesOf(d).includes(b));
      const spring = springOf(a, da?.ink, b, db?.ink);
      if (spring !== undefined) contact.setRestitution(spring);
    });
  }

  /** The shapes the player has drawn, in order. What scissors or the knife have cut off them is in `drawn` as well, and so are reflections and echoes. */
  get shapes(): readonly DrawnShape[] {
    return this.snips || this.knife || this.mirror || this.echoes || this.level.sketch || this.pens || this.panels || this.clones ? this.drawn.filter((d) => !d.half) : this.drawn;
  }

  // ----------------------------------------------------------------- inks

  /** The ink the next stroke will be drawn with. Inks the level doesn't offer are ignored. */
  get inkPick(): InkChoice {
    return this.picked;
  }

  set inkPick(ink: InkChoice) {
    if (this.inks.includes(ink)) this.picked = ink;
  }

  /** The pen the next stroke will be drawn with. Pens the level doesn't offer are ignored, and without `pens` there is only the normal one. */
  get penPick(): PenId {
    return this.penPicked;
  }

  set penPick(pen: PenId) {
    if (this.level.pens?.includes(pen)) this.penPicked = pen;
  }

  /** The pen the line in progress is drawn with, or else the one the next would be. Rope and stamps take no notice of pens. */
  private get penNow(): PenId {
    if (!this.pens) return 'normal';
    return this.stroke ? this.strokePen : this.stamps ? 'normal' : penFor(this.picked, this.penPicked);
  }

  /** Half its width: the room the pen needs around its middle. */
  private get penHalf(): number {
    return this.pens ? halfOf(this.penNow) : HALF;
  }

  // -------------------------------------------------------------- drawing

  /** Metres of ink still in the pot, counting the line in progress as used. Infinite without an `inkLimit`. */
  get inkLeft(): number {
    return this.pot?.left ?? Infinity;
  }

  /** True once there is too little ink left to draw anything more. Never true without an `inkLimit`. */
  get inkOut(): boolean {
    return this.pot?.dryFor(dotInk(this.penNow)) ?? false;
  }

  /** Start a line at p. Returns false if p is inside something or in a no-draw area, or the ink has run out. */
  beginStroke(p: Vec): boolean {
    if (this.status === 'won' || this.status === 'lost' || this.stamps || this.placing) return false;
    const inside = clampToBoard(p, this.penHalf, this.height);
    const q = this.mirror?.aside(inside, this.penHalf) ?? this.panels?.aside(inside) ?? inside;
    // There a press takes hold of the slingshot.
    if (this.slings && this.slings.gripAt(q) >= 0) return false;
    const holds = this.clingy(this.picked);
    // Rope, honey and copper can be started right on top of what they are to be joined to.
    if (!(holds ? !this.inNoDraw(q) && holds.begin(q) : this.pointClear(q))) return false;
    if (this.pot && !this.pot.begin(inkRate(this.penNow), dotInk(this.penNow))) return false;
    this.strokePen = this.penNow;
    this.stroke = [q];
    this.strokeInk = this.picked;
    this.ink = 0;
    this.strokeBlocked = false;
    return true;
  }

  /** Extend the current line towards p. Lines can't pass through objects or no-draw areas. */
  extendStroke(p: Vec): void {
    if (!this.stroke || this.level.dots) return;
    const pointer = clampToBoard(p, this.penHalf, this.height);
    const { to: wanted, left } = this.mirror?.hold(this.stroke[this.stroke.length - 1], pointer, this.penHalf) ?? this.panels?.hold(this.stroke[this.stroke.length - 1], pointer) ?? { to: pointer, left: false };
    const holds = this.clingy(this.strokeInk);
    if (holds?.waiting) {
      const start = holds.leave(wanted);
      if (!start) return;
      this.stroke = start;
    }
    const s = this.stroke;
    this.roping?.follow(s);
    const last = s[s.length - 1];
    this.twinBlocked = false;
    if (dist(last, wanted) < (wanted === pointer ? MIN_STEP : KNOT_SLACK)) {
      if (left) [this.strokeBlocked, this.blockedAt] = [true, pointer];
      return;
    }
    // If the pot runs dry on the way there, the line goes exactly as far as the ink does.
    const paid = this.pot?.reach(s, wanted) ?? 1;
    const q = paid < 1 ? lerp(last, wanted, paid) : wanted;
    const d = dist(last, q);
    if (this.ink + d > (isChain(this.strokeInk) ? MAX_ROPE : MAX_INK)) {
      this.strokeBlocked = true;
      this.blockedAt = q;
      return;
    }
    if (this.segmentClear(last, q)) {
      if (d > 0) s.push(q);
      this.ink += d;
      this.pot?.charge(s);
      this.strokeBlocked = paid < 1 || left;
      this.blockedAt = paid < 1 ? wanted : left ? pointer : null;
      return;
    }
    // Blocked: creep as close to the obstacle as we safely can.
    this.strokeBlocked = true;
    this.blockedAt = q;
    this.twinBlocked = this.mirror !== null && this.wayFree(last, q);
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 5; i++) {
      const mid = (lo + hi) / 2;
      if (this.segmentClear(last, lerp(last, q, mid))) lo = mid;
      else hi = mid;
    }
    if (lo * d >= MIN_STEP) {
      s.push(lerp(last, q, lo));
      this.ink += lo * d;
      this.pot?.charge(s);
    }
  }

  /** Give up on the line in progress, or the pull. Its ink goes back in the pot. */
  cancelStroke(): void {
    this.clingy(this.strokeInk)?.cancel();
    this.stroke = null;
    this.pull = null;
    this.pot?.refund();
    this.strokeBlocked = false;
    this.blockedAt = null;
  }

  /** Finish the line and turn it into a solid shape. The first shape starts the clock. */
  endStroke(): boolean {
    const { roping } = this;
    const drawn = this.clingy(this.strokeInk)?.waiting ? null : this.stroke; // A rope that never left the piece it was begun on is no rope at all.
    const uncut = drawn && this.cutShort(drawn, roping !== null);
    // What is cut off the reflection comes off the line too.
    const other = uncut && this.mirror && reflect(uncut);
    const cut = other && this.cutShort(other, roping !== null);
    const lone = cut === other ? uncut : cut && reflect(cut);
    // And what is cut off a copy on another small board comes off them all.
    const whole = lone && this.panels ? this.panels.trim(lone, (copy) => this.cutShort(copy, roping !== null)) : lone;
    const raw = whole?.length && this.strokeInk === 'portal' && this.portals ? this.portals.lay(whole) : whole;
    this.stroke = null;
    this.strokeBlocked = false;
    this.blockedAt = null;
    if (!raw || raw.length === 0 || this.status === 'won' || this.status === 'lost' || (this.stamps && !this.stamps.take(raw))) {
      this.pot?.refund();
      return false;
    }
    if (raw !== drawn) this.pot?.recharge(raw, inkRate(this.strokePen), dotInk(this.strokePen));
    this.pot?.commit();

    const ink = this.strokeInk;
    const pen = this.strokePen;
    const rough = simplify(raw, SIMPLIFY_EPS);
    // Where there is light, a line that is all but straight is made straight: a mirror that lies flat (see beams.ts).
    const pts = this.beams?.straight(rough, ink) ?? rough;
    const isDot = pts.length < 2 || pathLength(pts) < MIN_STEP;
    const land = (line: Vec[]) => {
      if (isDot) this.addSolid(buildDot(this.world, line[0], ink, pen), dotOf(pen), ink);
      else if (roping) this.addRope(roping, line, ink);
      else this.addSolid(buildLine(this.world, line, ink, pen), halfOf(pen), ink);
      if (pen !== 'normal') this.pens?.drew(this.drawn[this.drawn.length - 1], pen);
      this.echoes?.hear(line, ink);
    };
    // A rope begun on a piece has its first point right on the edge of it, so a dot of one goes at its other end.
    const spot = pts[roping ? pts.length - 1 : 0];
    const line = isDot ? [this.mirror?.asideDot(spot, dotOf(pen)) ?? spot] : pts;
    land(line);
    this.mirror?.forTwin(() => {
      const shape = this.drawn[this.drawn.length - 1];
      const twin = reflect(line);
      // A rope can start right on the edge of a piece, but on the other side that may be inside of something.
      if (roping && !isDot) {
        const [from, to] = twin;
        const n = Math.ceil(dist(from, to) / KNOT_SLACK);
        for (let k = 1; k < n && !this.spotFree(twin[0]); k++) twin[0] = lerp(from, to, k / n);
      }
      land(twin);
      Object.assign(this.drawn[this.drawn.length - 1], { half: true, twin: shape });
    });
    this.panels?.copy(line, land, roping !== null && !isDot);

    if (this.status === 'ready') this.paint?.look();
    this.herd?.order(line[line.length - 1]);
    this.bonus?.drew(pts, inkCost(pts, pen), ink);
    this.settledFor = 0;
    // Half a pair of portals does nothing yet, so nothing starts for it either.
    if (this.status === 'ready' && !this.level.pins && !(ink === 'portal' && this.portals?.waits)) this.status = 'running';
    return true;
  }

  /** The line without what has got in its way while it was being drawn. */
  private cutShort(line: Vec[], roping: boolean): Vec[] | null {
    const half = roping ? -KNOT_SLACK : this.penHalf;
    // The pen goes across a tractor. What then is no wheel of it has no business there.
    const off = this.tractors ? this.tractors.trim(line, half, roping) : line;
    // A stamp has been tried for room right where it is, and goes in whole or not at all.
    if (this.stamps) return off === line ? line : null;
    if (!off) return null;
    // A gate may have slid across it. A rope may touch one: it can be tied to it.
    // So may a flower have opened there.
    const barred = [...(this.gates?.gates ?? []), ...(this.daynight?.blooms.filter((b) => b.open) ?? [])];
    const past = barred.length ? cutAtGates(off, barred, half) : off;
    // And so may the sail of a mill, or the arm of a turnstile.
    const turning = [...(this.mills?.mills ?? []), ...(this.turnstiles?.turnstiles ?? [])];
    return past && turning.length ? cutAtMills(past, turning, half) : past;
  }

  /** `copied` is for a shape from another board, where it has already stuck to what it sticks to. */
  protected addSolid({ body, points }: { body: Body; points: Vec[] }, half: number, ink: InkChoice, copied = false, soft = !copied): void {
    if (ink === 'portal') {
      this.drawn.push({ body, points, ink, prev: poseOf(body) });
      return this.portals?.hang(this.drawn[this.drawn.length - 1]);
    }
    if (!copied && this.gears) points = this.gears.take(body, points);
    if (soft && ink === 'clay' && points.length > 1 && !this.gears?.mountedOn(body)) return this.addSoft(body, points);
    if (!this.gears?.mountedOn(body)) this.pond?.addDrawn(body, points, half, ink);
    this.belts?.addDrawn(body, points);
    this.drawn.push({ body, points, ink, prev: poseOf(body), goes: this.vanish?.dueFor(ink) });
    if (copied) this.honey?.know(body, ink);
    else this.honey?.add(body, points, half, ink);
    if (this.status === 'ready') this.circuits?.look();
    if (!copied) this.zip?.addDrawn(this.drawn[this.drawn.length - 1]);
    if (!copied) this.sprouts?.sow(this.drawn[this.drawn.length - 1]);
  }

  /** Clay is a chain until it is dry (clay.ts). */
  private addSoft(body: Body, points: Vec[]): void {
    const { x, y } = body.getPosition();
    this.world.destroyBody(body);
    this.addRope(this.ropes!, points.map(([px, py]): Vec => [x + px, y + py]), 'clay');
  }

  private addRope(ropes: Ropes, line: Vec[], ink: InkChoice): void {
    const { friction, restitution } = INK_CHOICES[ink];
    const rope = ropes.make(line, HALF, { friction, restitution }, ink === 'elastic' ? this.laid : 0, ink === 'clay');
    const { body, at } = middleOf(rope);
    // Links overlap at the bends, so each is given a bit less of an outline to float by.
    for (const { body: link, a, b } of rope.links) this.pond?.addDrawn(link, [lerp(a, b, 0.3), lerp(a, b, 0.7)], HALF, isChain(ink) ? 'rope' : ink);
    const points = line.map(([x, y]): Vec => [x - at[0], y - at[1]]);
    this.drawn.push({ body, points, ink, prev: poseOf(body), links: rope.links.map((l) => l.body), rope });
    this.zip?.addDrawn(this.drawn[this.drawn.length - 1]);
  }

  /** Rope, if that is what the line in progress is, or elastic. */
  private get roping(): Ropes | null {
    return this.stroke && isRope(this.strokeInk) ? this.ropes : null;
  }

  /** The inks that hold on to things or connect them, and so can be started on top of them. */
  private clingy(ink: InkChoice): Ropes | Honey | Circuits | null {
    return isRope(ink) ? this.ropes : ink === 'honey' ? this.honey : ink === 'copper' ? this.circuits : null;
  }

  /** Where the line being drawn would stick to something, or something to it, for the painter. */
  get stickySpots(): Spot[] {
    return this.stroke ? this.spotsOf(this.stroke) : [];
  }

  private spotsOf(stroke: Vec[]): Spot[] {
    if (!this.honey) return [];
    const line = simplify(stroke, SIMPLIFY_EPS);
    return pathLength(line) < MIN_STEP ? this.honey.preview([line[0]], dotOf(this.penNow), this.strokeInk) : this.honey.preview(line, this.penHalf, this.strokeInk);
  }

  /** Where the two ends of the rope being drawn would be tied on, for the painter. */
  get knots(): [Vec | null, Vec | null] {
    return this.roping?.preview(this.stroke!, this.strokeInk === 'elastic') ?? [null, null];
  }

  /** Put one of the ready-made shapes on the board. False if there is no such one left, or no room for it there. */
  placeStamp(pose: StampPose): boolean {
    if (this.status === 'won' || this.status === 'lost' || this.placing || !this.stamps?.left.includes(pose.id) || !this.stamps.fits(pose)) return false;
    this.stroke = stampLine(pose);
    this.strokeInk = this.picked;
    this.strokePen = 'normal';
    this.ink = pathLength(this.stroke);
    return this.endStroke();
  }

  /** On levels with a mirror: the reflection of the line being drawn, and what its ends would be tied and it would stick to. */
  get reflection(): { line: Vec[]; knots: [Vec | null, Vec | null]; spots: Spot[] } | null {
    if (!this.mirror || !this.stroke) return null;
    const line = reflect(this.stroke);
    const waiting = this.clingy(this.strokeInk)?.waiting;
    return this.mirror.forTwin(() => ({ line, knots: (!waiting && this.roping?.preview(line, this.strokeInk === 'elastic')) || [null, null], spots: waiting ? [] : this.spotsOf(line) }));
  }

  /** True if a line can't begin at p for the sole reason that there is something in the way of its reflection. */
  isBlockedAcross(p: Vec): boolean {
    const q = this.mirror?.aside(p, this.penHalf);
    return q !== undefined && this.spotFree(q) && !this.pointClear(q);
  }

  /** Convenience for tests and replays: draw a whole polyline in one go. Returns false if any part was blocked. */
  drawShape(points: Vec[]): boolean {
    if (this.stamps) {
      const held = readStamp(points, this.stamps.left);
      const pose = held && this.stamps.settle(held);
      return pose !== null && this.placeStamp(pose);
    }
    if (!this.beginStroke(points[0])) return false;
    let clean = true;
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1];
      const b = points[i];
      const n = Math.max(1, Math.ceil(dist(a, b) / 0.12));
      for (let k = 1; k <= n; k++) {
        this.extendStroke(lerp(a, b, k / n));
        if (this.strokeBlocked) clean = false;
      }
    }
    return this.endStroke() && clean;
  }

  /** Whether a line has to stop at this. */
  protected blocksInk(f: Fixture): boolean {
    if (this.drops?.has(f.getBody())) return true;
    return !f.isSensor() && !isHook(f) && !isGrain(f.getBody()) && !this.tractors?.letsPen(f.getBody());
  }

  private pointClear(p: Vec): boolean {
    return this.spotFree(p) && (!this.mirror || this.mirror.forTwin(() => this.spotFree(across(p)))) && (!this.panels || this.panels.fits(p));
  }

  private segmentClear(a: Vec, b: Vec): boolean {
    return this.wayFree(a, b) && (!this.mirror || this.mirror.forTwin(() => this.wayFree(across(a), across(b)))) && (!this.panels || this.panels.clear(a, b));
  }

  /** The same without a thought for the reflection. */
  private spotFree(p: Vec): boolean {
    if (this.inNoDraw(p)) return false;
    let clear = true;
    const half = this.penHalf;
    const probes: Vec[] = [p, [p[0] + half, p[1]], [p[0] - half, p[1]], [p[0], p[1] + half], [p[0], p[1] - half]];
    // A thick pen is wide enough for something small to sit between those.
    if (half > HALF) probes.push(...probes.slice(1).map(([x, y]): Vec => [(x + p[0]) / 2, (y + p[1]) / 2]));
    this.world.queryAABB(
      new AABB(new Vec2(p[0] - half, p[1] - half), new Vec2(p[0] + half, p[1] + half)),
      (f: Fixture) => {
        if (!this.blocksInk(f)) return true;
        for (const q of probes) {
          if (f.testPoint(new Vec2(q[0], q[1]))) {
            clear = false;
            return false;
          }
        }
        return true;
      },
    );
    return clear;
  }

  private wayFree(a: Vec, b: Vec): boolean {
    if (!this.mirror?.beyond) for (const r of this.level.noDraw ?? []) if (segmentHitsRect(a, b, r)) return false;
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) return true;
    const ux = dx / len;
    const uy = dy / len;
    // Three parallel rays cover the full width of the line; they overshoot by half a width.
    const half = this.penHalf;
    for (const off of half > HALF ? [0, half, -half, half / 2, -half / 2] : [0, half, -half]) {
      const ox = -uy * off;
      const oy = ux * off;
      const p1 = new Vec2(a[0] + ox, a[1] + oy);
      const p2 = new Vec2(b[0] + ox + ux * half, b[1] + oy + uy * half);
      let hit = false;
      this.world.rayCast(p1, p2, (f: Fixture) => {
        if (!this.blocksInk(f)) return -1;
        hit = true;
        return 0;
      });
      if (hit) return false;
    }
    return this.spotFree(b);
  }

  private inNoDraw(p: Vec): boolean {
    // A cage keeps the pen out as well, and the reflection with it.
    return this.keys?.shuts(p) || (!this.mirror?.beyond && (this.level.noDraw ?? []).some(
      (r) => p[0] >= r.x && p[0] <= r.x + r.w && p[1] >= r.y && p[1] <= r.y + r.h,
    ));
  }

  // ----------------------------------------------------------------- pins

  get pinsLeft(): number {
    return (this.level.pins ?? 0) - this.pins.filter((q) => !q.built && !q.of).length;
  }

  /** On levels with pins, or with a piece to place: let go of everything and start the clock. */
  start(): boolean {
    if (this.status !== 'ready' || !(this.placing || (this.level.pins && this.shapes.length > 0))) return false;
    // Whatever the player still has hold of goes where it is.
    if (this.placing?.held) this.place(this.placing.at);
    this.status = 'running';
    return true;
  }

  /** Find the drawn shape a tap at p is meant for, if there is one within reach. */
  aimPin(p: Vec, reach = PIN_REACH): PinAim | null {
    if (!this.level.pins || this.status === 'won' || this.status === 'lost') return null;
    return this.aimAt(p, reach, (shape) => shape.ink !== 'portal');
  }

  private aimAt(p: Vec, reach: number, takes = (_: DrawnShape) => true): PinAim | null {
    let aim: PinAim | null = null;
    let nearest = reach;
    for (const shape of this.drawn) {
      if (shape.gone || !takes(shape)) continue;
      if (shape.rope) {
        for (const { body: link, a, b } of shape.rope.links) {
          const l = link.getLocalPoint(new Vec2(p[0], p[1]));
          const local = nearestOnPath([l.x, l.y], [a, b]);
          const d = dist([l.x, l.y], local);
          if (d >= nearest) continue;
          nearest = d;
          aim = { shape, link, local, pin: this.pinNear(shape, p, reach) };
        }
        continue;
      }
      const l = shape.body.getLocalPoint(new Vec2(p[0], p[1]));
      const tap: Vec = [l.x, l.y];
      const local = nearestOnPath(tap, shape.points);
      // From the edge of a line, as far as it is from that of the usual one.
      const d = dist(tap, local) - (halfOf(shape) - HALF);
      if (d > nearest) continue;
      nearest = d;
      aim = { shape, local, pin: this.pinNear(shape, p, reach) };
    }
    return aim;
  }

  private pinNear(shape: DrawnShape, p: Vec, reach: number): Pin | undefined {
    return this.pins
      .filter((q) => q.shape === shape && dist(q.at, p) <= reach)
      .sort((a, b) => dist(a.at, p) - dist(b.at, p))[0];
  }

  /** Pin the shape at the aimed spot, or take out the pin that is already there. */
  togglePin({ shape, local, pin, link }: PinAim): PinResult {
    const body = link ?? shape.body;
    if (shape.gone || !this.drawn.includes(shape) || this.status === 'won' || this.status === 'lost') return 'missed';
    // Clay can have gone hard since the finger came down: that link is no more.
    if (link && !bodiesOf(shape).includes(link)) return 'missed';
    if (pin?.built) return 'denied';
    if (pin) {
      const i = this.pins.indexOf(pin);
      if (i < 0) return 'missed';
      this.pins.splice(i, 1);
      this.world.destroyJoint(pin.joint);
      if (!link && !this.pins.some((q) => q.shape === shape)) body.setAngularDamping(DRAWN_DAMPING);
      this.panels?.unpin(pin);
    } else {
      const w = body.getWorldPoint(new Vec2(local[0], local[1]));
      const at: Vec = [w.x, w.y];
      // Chicken wire keeps pins out as well as lines, even once a shape has slid behind it.
      if (this.pinsLeft <= 0 || this.inNoDraw(at)) return 'denied';
      const joint = this.nail(body, new Vec2(local[0], local[1]));
      if (!link) body.setAngularDamping(PIN_DAMPING);
      this.pins.push({ at, shape, joint });
      this.panels?.pin(this.pins[this.pins.length - 1], local, link, (copy, spot) => this.nail(copy, spot));
      this.bonus?.pinned();
    }
    body.setAwake(true);
    this.settledFor = 0;
    return pin ? 'unpinned' : 'pinned';
  }

  /** A joint that a drawn shape turns around, with a bit of drag. */
  private nail(body: Body, local: Vec2): Joint {
    const mass = body.getMass();
    const arm = dist([body.getLocalCenter().x, body.getLocalCenter().y], [local.x, local.y]);
    const inertia = body.getInertia() - mass * body.getLocalCenter().lengthSquared() + mass * arm * arm;
    const joint = new RevoluteJoint(
      {
        enableMotor: true,
        motorSpeed: 0,
        maxMotorTorque: PIN_FRICTION * gravityOf(this.level) * Math.sqrt(mass * inertia),
        // The other end of the joint is the floor, which the shape must still be able to land on.
        collideConnected: true,
      },
      this.byId.get('floor')!,
      body,
      body.getWorldPoint(local),
    );
    this.world.createJoint(joint);
    return joint;
  }

  /** Tap at p: aim and toggle in one go. */
  tapPin(p: Vec, reach?: number): PinResult {
    const aim = this.aimPin(p, reach);
    return aim ? this.togglePin(aim) : 'missed';
  }

  // ------------------------------------------------------------- slingshots

  /** Take hold of the loaded pouch at p, if there is one within reach. */
  beginPull(p: Vec, reach?: number): boolean {
    if (!this.slings || this.status === 'won' || this.status === 'lost') return false;
    const sling = this.slings.gripAt(p, reach);
    if (sling < 0) return false;
    this.pull = { sling, to: this.slings.slings[sling].at };
    return true;
  }

  /** Let go of the pouch that is being pulled. False if that comes to nothing: too short a pull, or an empty pouch. */
  endPull(): boolean {
    const { pull } = this;
    this.pull = null;
    return pull !== null && this.shoot(pull);
  }

  /** Pull back and let go, all in one. Like a first shape, it sets everything going, on levels with pins as well. */
  shoot(pull: Pull): boolean {
    if (this.status === 'won' || this.status === 'lost' || !this.slings?.shoot(pull)) return false;
    this.settledFor = 0;
    this.status = 'running';
    return true;
  }

  // --------------------------------------------------------------- eraser

  /** Find the drawn shape that a tap at p would rub out, if there is one within reach. */
  aimRub(p: Vec, reach = PIN_REACH): DrawnShape | null {
    if (!this.eraser?.left || this.status !== 'running' || this.inNoDraw(p)) return null;
    return this.aimAt(p, reach)?.shape ?? null;
  }

  /** Rub out a drawn shape, wherever it has got to since it was aimed at. False if that can't be done. */
  rubOut(shape: DrawnShape): boolean {
    if (this.status !== 'running' || !this.drawn.includes(shape) || !this.eraser?.rub(shape)) return false;
    this.settledFor = 0;
    return true;
  }

  /** In a replay: the shape that is about to go, and how far along the rubbing is, 0..1. For the painter. */
  get rubbing(): { shape: DrawnShape; done: number } | null {
    return null;
  }

  // ---------------------------------------------- knife, whistle and placing

  /**
   * On levels with `knives`: cut through what has been drawn, along the line between these two places. False if there is nothing there to cut.
   * Where the board is held for the player that can be before it all starts.
   */
  cut(from: Vec, to: Vec): boolean {
    if (!this.canCut || !this.knife!.cut(from, to)) return false;
    this.settledFor = 0;
    return true;
  }

  /** Whether there is a knife to be used, and something it could have been drawn for. */
  get canCut(): boolean {
    return Boolean(this.knife?.left) && (this.status === 'running' || (this.status === 'ready' && this.drawn.length > 0));
  }

  /** In a replay: the cut that is about to be made, and how far along the swipe is, 0..1. For the painter. */
  get cutting(): { from: Vec; to: Vec; done: number } | null {
    return null;
  }

  /**
   * On levels with `whistles`: have whatever is at p hold still for three seconds, or let it go again if it does already. False if nothing
   * there can, or they are used up.
   */
  whistle(at: Vec): boolean {
    if (this.status !== 'running' || !this.whistles?.blow(at)) return false;
    this.settledFor = 0;
    return true;
  }

  /**
   * On levels with `placing`: put that piece at p, before anything moves. False if that can't be done. Where it ends up must depend on p
   * alone and not on where it was put before, as only the last of several goes is kept on record (see placing.ts).
   */
  place(at: Vec): boolean {
    if (this.status !== 'ready' || !this.placing?.put(at)) return false;
    this.placing.held = false;
    // Power and paint show where they get to before anything moves.
    this.circuits?.look();
    this.paint?.look();
    return true;
  }

  // ------------------------------------------ hop, swap, frost and scarecrow, rewind, gust, double and lever

  /*
   * Each of these is the whole of what the player does, so that it can be noted, taken back and done again (undo.ts): where, and nothing
   * else. What comes of it must follow from that and from the board as it is at this step. Each has a module of its own that says whether
   * it can be done, and when: before the first shape, only while the level runs, or as what sets it going.
   */

  /** On levels with `hops`: have the hen at this place hop. False if nobody there can, or they are used up. */
  hop(at: Vec): boolean {
    if (this.status === 'won' || this.status === 'lost' || !this.hops?.hop(at)) return false;
    this.settledFor = 0;
    // Like a first shape, it sets everything going.
    this.status = 'running';
    return true;
  }

  /** On levels with `swaps`: have what is at `a` and what is at `b` change places. False if that can't be done, or they are used up. */
  swap(a: Vec, b: Vec): boolean {
    if (this.status === 'won' || this.status === 'lost' || !this.swaps?.swap(a, b)) return false;
    this.settledFor = 0;
    return true;
  }

  /** On levels with `frosts`: freeze the pond at this place for a while, or thaw it if it is frozen. False if there is no water there, or they are used up. */
  frost(at: Vec): boolean {
    if (this.status === 'won' || this.status === 'lost' || !this.frosts?.freeze(at)) return false;
    this.settledFor = 0;
    // Like a first shape, it sets everything going.
    if (this.status === 'ready') this.status = 'running';
    return true;
  }

  /** On levels with `scarecrows`: put one down at this place. False if there is no room for it there, or they are used up. */
  scare(at: Vec): boolean {
    if (this.status === 'won' || this.status === 'lost' || !this.scarecrows?.put(at)) return false;
    this.settledFor = 0;
    return true;
  }

  /** On levels with `rewinds`: send what is at this place back to where it was a few seconds ago. False if there is no such thing, or they are used up. */
  rewind(at: Vec): boolean {
    // Before anything has moved there is nowhere to go back to.
    if (this.status !== 'running' || !this.rewinds?.back(at)) return false;
    this.settledFor = 0;
    return true;
  }

  /** On levels with `gusts`: have the wind blow from `at` towards `to`. False if that is no direction, or they are used up. */
  gust(at: Vec, to: Vec): boolean {
    if (this.status === 'won' || this.status === 'lost' || !this.gusts?.blow(at, to)) return false;
    this.settledFor = 0;
    // Like a first shape, it sets everything going.
    this.status = 'running';
    return true;
  }

  /** On levels with `clones`: make a second one of what is at this place. False if that can't be done, or they are used up. */
  clone(at: Vec): boolean {
    if (this.status === 'won' || this.status === 'lost' || !this.clones?.double(at)) return false;
    this.settledFor = 0;
    return true;
  }

  /** On levels with levers: flip the one at this place. False if there is none, or the level's `flips` are used up. */
  flip(at: Vec): boolean {
    if (this.status === 'won' || this.status === 'lost' || !this.levers?.flip(at)) return false;
    this.settledFor = 0;
    return true;
  }

  // -------------------------------------------------------------- tipping

  /** On levels with `tilt`: have the board tipped this many degrees, right side down, or left if below 0. It sets nothing going by itself. */
  tip(angle: number): boolean {
    if (!this.tilt || this.status === 'won' || this.status === 'lost') return false;
    this.tilt.aim(angle);
    return true;
  }

  // ----------------------------------------------------------- simulation

  /** Advance by real elapsed seconds, in fixed physics steps. */
  advance(dt: number): void {
    this.acc += Math.min(dt, 0.1);
    let steps = 0;
    while (this.acc >= STEP) {
      this.acc -= STEP;
      if (steps++ < MAX_STEPS_PER_FRAME) this.step();
    }
    this.alpha = this.acc / STEP;
  }

  /** Exactly one fixed physics step (1/60 s). */
  step(): void {
    // A pop is over after a while also when nothing else moves yet.
    if (this.status === 'ready' && this.clones) this.clones.after(STEP, false);
    if (this.status === 'ready') return this.tilt?.idle();
    this.tilt?.before();
    this.vanish?.before(STEP, this.status === 'running');
    this.echoes?.before(STEP, this.status === 'running');
    this.daynight?.before(this.status === 'running');
    // First of all, so that nothing is seen to fly across the board from one end to the other.
    this.burrows?.before(STEP, this.pieces, this.drawn, this.silos?.grains ?? []);
    this.portals?.before(STEP, this.status === 'running');
    for (const p of this.pieces) if (!p.body.isStatic()) copyPose(p.body, p.prev);
    for (const d of this.drawn) copyPose(d.body, d.prev);
    this.silos?.before(this.status === 'running');
    const clump = this.honey ? (body: Body) => this.honey!.clump(body) : undefined;
    const round = this.ropes ? STEP / this.ropes.rounds : STEP;
    this.upside?.before();
    this.planets?.before(STEP);
    this.gates?.before(STEP, (gate, body) => Boolean(this.ropes?.hangsFrom(body, gate) || this.talents?.clingsTo(body) === gate), clump);
    this.belts?.before(STEP, round);
    this.bellows?.before(STEP);
    // Sails change what the wind gets to, and keep things that touch them awake.
    this.yard?.before(STEP, this.status === 'running', !this.walkers && !this.mills && !this.motors?.turning && !this.geysers && !this.bubbles && !this.whirls && !this.isMoving());
    this.flood?.before(STEP, this.status === 'running');
    this.pond?.before(STEP, !this.walkers && !this.mills && !this.motors?.turning && !this.geysers && !this.bubbles && !this.whirls && !this.isMoving());
    this.mud?.before(STEP);
    this.magnets?.before(STEP);
    this.rockets?.before(STEP, (body) => this.fires?.melt(body));
    this.geysers?.before(STEP);
    this.eggs?.before(STEP);
    this.crates?.before(STEP);
    this.followers?.before(STEP);
    this.walkers?.before(STEP);
    this.pigs?.before(STEP, this.status === 'running');
    this.herd?.before(STEP, this.status === 'running');
    this.honey?.before();
    this.hush?.before();
    this.fires?.before(STEP);
    this.ropes?.before(STEP, clump);
    this.lifts?.before();
    this.scales?.before();
    this.eraser?.before(STEP);
    this.mills?.before(this.status === 'running');
    this.gears?.before(STEP, round, this.status === 'running');
    this.crows?.before(STEP, this.status === 'running');
    this.bees?.before(STEP, this.status === 'running');
    this.bubbles?.before(STEP, this.status === 'running');
    this.airships?.before(STEP);
    this.gliders?.before(STEP);
    this.whirls?.before(STEP, this.status === 'running');
    this.cannons?.before(STEP);
    this.zip?.before(STEP);
    this.whistles?.before();
    this.hops?.before(STEP, this.status === 'running');
    this.swaps?.before(STEP, this.status === 'running');
    this.frosts?.before(STEP, this.status === 'running');
    this.scarecrows?.before(STEP, this.status === 'running');
    this.magnetInk?.before(STEP, this.status === 'running');
    this.sprouts?.before(STEP, this.status === 'running');
    this.pens?.before(STEP, this.status === 'running');
    this.panels?.before(STEP, this.status === 'running');
    this.rivals?.before(STEP, this.status === 'running');
    this.chutes?.before(STEP, this.status === 'running');
    this.clay?.before(STEP, this.status === 'running');
    this.motors?.before(STEP, this.status === 'running');
    this.rewinds?.before(STEP, this.status === 'running');
    this.gusts?.before(STEP, this.status === 'running');
    this.levers?.before(STEP, this.status === 'running');
    this.clones?.before(STEP, this.status === 'running');
    this.yokes?.before(STEP, this.status === 'running');
    this.talents?.before(STEP, this.status === 'running');
    if (this.ropes) this.ropes.step(STEP);
    else if (this.honey?.welds.length) this.world.step(STEP, ...HONEY_ROUNDS);
    else if (this.lifts) this.world.step(STEP, ...LIFT_ROUNDS);
    else this.world.step(STEP, 8, 3);
    if (this.stroke && this.stroke.length > 1) this.roping?.follow(this.stroke);
    this.honey?.after();
    this.yard?.after(clump);
    this.mills?.after(STEP, this.status === 'running', [...this.pieces.map((p) => p.body), ...this.drawn.flatMap(bodiesOf).filter((b) => !this.gears?.isKeptGoing(b)), ...(this.silos?.grains ?? []).map((g) => g.body)]);
    this.gears?.after(STEP);
    this.tractors?.after(STEP, this.status === 'running');
    this.turnstiles?.after();
    this.oneways?.after();
    this.followers?.after(STEP);
    this.walkers?.after(STEP);
    this.carts?.after(STEP);
    this.circuits?.after(STEP);
    this.gates?.after(STEP, round, this.honey || this.talents ? (body, up) => (this.honey?.bearing(body, up, round) ?? 0) + (this.talents?.bearing(body, up, round) ?? 0) : undefined);
    this.slings?.after(STEP);
    this.goats?.after(STEP, this.status === 'running');
    this.moles?.after(this.status === 'running');
    this.cannons?.after(STEP, this.status === 'running');
    this.geysers?.after(STEP, this.status === 'running');
    this.bubbles?.after();
    this.pigs?.after(STEP);
    this.herd?.after(STEP);
    this.belts?.after(STEP, Boolean(this.gates?.busy || this.fires?.busy || this.rockets?.busy));
    // Crates break before eggs, so that a spill never lands on one that has gone, and not after: it may lie on one.
    if (!this.eggs?.spill) this.crates?.after();
    if (!this.eggs?.spill) this.fires?.after(STEP, this.status === 'running');
    this.silos?.after();
    this.cans?.after(STEP, this.status === 'running');
    this.vines?.after(STEP, this.status === 'running');
    this.eggs?.after(STEP, this.status === 'running');
    this.hatching?.after(STEP, this.status === 'running' && !this.fires?.scorched);
    this.lifts?.after(STEP);
    this.scales?.after(STEP, round);
    this.bellows?.after(STEP, round);
    this.zip?.after(STEP);
    this.snips?.after(this.status === 'running');
    this.knife?.blade.after(false);
    this.storm?.after(STEP, this.status === 'running');
    this.bells?.after(STEP, this.status === 'running');
    this.beams?.after(STEP, this.status === 'running');
    this.dominoes?.after();
    this.snow?.after(STEP, (body) => this.fires?.melt(body));
    this.ice?.after(STEP, (body, far) => Boolean(this.fires?.warms(body, far) || this.rockets?.warms(body, far) || this.geysers?.wets(body) || this.beams?.warms(body)));
    this.mushrooms?.after(STEP);
    this.jellies?.after(STEP);
    this.popcorn?.after(STEP, this.status === 'running');
    this.paint?.after(STEP);
    this.keys?.after(STEP);
    this.drops?.after(STEP, this.status === 'running');
    this.whistles?.after(STEP);
    this.hops?.after(STEP, this.status === 'running');
    this.swaps?.after(STEP, this.status === 'running');
    this.frosts?.after(STEP, this.status === 'running');
    this.scarecrows?.after(STEP, this.status === 'running');
    this.magnetInk?.after(STEP, this.status === 'running');
    this.sprouts?.after(STEP, this.status === 'running');
    this.pens?.after(STEP, this.status === 'running');
    this.panels?.after(STEP, this.status === 'running');
    this.rivals?.after(STEP, this.status === 'running');
    this.chutes?.after(STEP, this.status === 'running');
    this.portals?.after(STEP, this.status === 'running');
    this.clay?.after(STEP, this.status === 'running');
    this.motors?.after(STEP, this.status === 'running');
    this.rewinds?.after(STEP, this.status === 'running');
    this.gusts?.after(STEP, this.status === 'running');
    this.levers?.after(STEP, this.status === 'running');
    this.clones?.after(STEP, this.status === 'running');
    this.yokes?.after(STEP, this.status === 'running');
    this.talents?.after(STEP, this.status === 'running');
    // After whatever else can be loud.
    this.hush?.after(STEP, this.status === 'running');
    this.daynight?.after(this.status === 'running');
    this.placing?.after(this.status === 'running');
    this.flags?.after(STEP, this.status === 'running');
    this.releaseDrifters();
    if (this.status !== 'running') return;
    this.time += STEP;
    this.settledFor = (this.isMoving() && !this.belts?.idle) || this.vanish?.pending || this.echoes?.pending || this.whistles?.holds.length || this.daynight?.busy ? 0 : this.settledFor + STEP;
    this.bonus?.step(this);
    this.golden?.step(this.time);
    if (this.level.free) return;

    if (this.yard?.caught || this.eggs?.spill || this.fires?.scorched || this.flood?.drowned || this.pigs?.robbed || this.undone !== null || this.level.lose?.some((c) => this.check(c))) {
      this.status = 'lost';
      return;
    }
    // Nor is anything won by having it stand still.
    if (!this.whistles?.holds.length && this.level.win.every((c) => this.check(c))) {
      this.held += STEP;
      if (this.held >= this.level.hold) this.status = 'won';
    } else {
      this.held = 0;
    }
  }

  /**
   * There is no ceiling, so a loose balloon would climb for ever and the board would never settle.
   * Once it is well out of sight it is switched off where it is: no contacts, no cost, no return.
   */
  private releaseDrifters(): void {
    for (const d of this.drawn) {
      if (d.gone || INK_CHOICES[d.ink].gravityScale > 0 || d.body.getPosition().y < this.height) continue;
      let low = Infinity;
      for (let f = d.body.getFixtureList(); f; f = f.getNext()) low = Math.min(low, f.getAABB(0).lowerBound.y);
      if (low < this.height + DRIFT_MARGIN) continue;
      d.gone = true;
      d.body.setActive(false);
      d.body.setAwake(false);
    }
  }

  /** True if something here keeps moving by itself while an attempt runs, however still the rest of the board is. */
  get restless(): boolean {
    return this.pacing || this.geysers !== null || this.bubbles !== null || Boolean(this.daynight?.turns);
  }

  /** The same, but only while there is something to see of it. */
  get pacing(): boolean {
    return Boolean(this.echoes?.showing || this.geysers?.showing || this.geysers?.stale || this.bubbles?.showing || this.bubbles?.stale || this.yard?.patrolled || this.whirls?.roving || this.walkers?.idle || this.mills?.mills.some((m) => !m.off) || this.gears?.driving || this.snips || this.storm || this.moles || this.motors?.turning);
  }

  /** True while something is under way that is not a body on the move. */
  private get busy(): boolean {
    return Boolean(this.whistles?.holds.length || this.jellies?.busy || this.silos?.busy || this.airships?.busy || this.tilt?.turning || this.gates?.busy || this.belts?.turning || this.fires?.busy || this.rockets?.busy || this.snow?.melting || this.ice?.melting || this.mushrooms?.busy || this.popcorn?.busy || this.mud?.splatting || this.yard?.busy || this.lifts?.busy || this.scales?.busy || this.bellows?.busy || this.goats?.busy || this.crows?.busy || this.hatching?.busy || this.bees?.busy || this.bells?.busy || this.geysers?.busy || this.pigs?.busy || this.herd?.busy || this.vines?.busy || this.cans?.busy || this.beams?.busy || this.flood?.fleeing || this.circuits?.busy || (this.status === 'running' && (this.snips?.busy || this.moles?.busy || this.cannons?.busy || this.flood?.busy || this.storm?.busy || this.daynight?.busy)) || this.bubbles?.busy || this.whirls?.busy || this.hush?.busy || this.busyToo);
  }

  /** For the painter: whether any of the parts that came in together has something to show that is no body on the move, and what has changed to look at. */
  get stirring(): boolean {
    return this.parts.some((p) => p.stirring);
  }

  get notch(): string {
    return this.parts.length ? this.parts.map((p) => p.notch).join() : '';
  }

  /** The same for the parts that came in together, a line each. */
  private get busyToo(): boolean {
    return Boolean(
      this.hops?.busy ||
        this.swaps?.busy ||
        this.frosts?.busy ||
        this.scarecrows?.busy ||
        this.magnetInk?.busy ||
        this.sprouts?.busy ||
        this.pens?.busy ||
        this.panels?.busy ||
        this.rivals?.busy ||
        this.chutes?.busy ||
        this.portals?.busy ||
        this.clay?.busy ||
        this.motors?.busy ||
        this.rewinds?.busy ||
        this.gusts?.busy ||
        this.levers?.busy ||
        this.clones?.busy ||
        this.yokes?.busy ||
        this.talents?.busy,
    );
  }

  /** What one of those ten has to say if it has lost the level, a line each. Null if none has. */
  private get undone(): string | null {
    return (
      this.hops?.lost ??
      this.swaps?.lost ??
      this.frosts?.lost ??
      this.scarecrows?.lost ??
      this.magnetInk?.lost ??
      this.sprouts?.lost ??
      this.pens?.lost ??
      this.panels?.lost ??
      this.rivals?.lost ??
      this.chutes?.lost ??
      this.portals?.lost ??
      this.clay?.lost ??
      this.motors?.lost ??
      this.rewinds?.lost ??
      this.gusts?.lost ??
      this.levers?.lost ??
      this.clones?.lost ??
      this.yokes?.lost ??
      this.talents?.lost ??
      null
    );
  }

  /** True while anything on the board is still in motion, other than what always is (see `restless`). */
  isMoving(): boolean {
    const running = this.status === 'running';
    if (running && this.tractors?.busy) return true;
    if (running && (this.mills?.idle || this.geysers?.stale || this.bubbles?.stale || this.whirls?.stale || this.motors?.idle)) return this.busy;
    if (running && this.walkers?.idle) return this.busy;
    // Static bodies (fixed pieces, stars) always report awake, so only dynamic ones count.
    // Nor do smashed crates: wind letting go of one wakes it, and off the board nothing sends it back to sleep.
    for (const p of this.pieces) if (p.body.isDynamic() && p.body.isAwake() && p.body.isActive() && !(running && isMill(p.def)) && !this.whirls?.hangs(p.body)) return true;
    for (const d of this.drawn) if (!d.gone && bodiesOf(d).some((b) => b.isAwake() && !this.whirls?.hangs(b))) return true;
    if (this.silos?.running) return true;
    return this.busy;
  }

  /** Where to draw a body this frame: blended between its last two physics poses. */
  pose(item: { body: Body; prev: Pose }, out: Pose): Pose {
    const p = item.body.getPosition();
    const a = item.body.getAngle();
    const t = this.alpha;
    out.x = item.prev.x + (p.x - item.prev.x) * t;
    out.y = item.prev.y + (p.y - item.prev.y) * t;
    out.a = item.prev.a + (a - item.prev.a) * t;
    const off = this.slings?.seenOff(item.body, this.pull, STEP * (1 - t));
    if (off) {
      out.x += off[0];
      out.y += off[1];
    }
    return out;
  }

  /** Why the attempt ended. A level's own `lost` line is about its own `lose` rules, so with both, the fox, the egg and the fire speak for themselves. */
  get lostMessage(): string {
    const { lost, lose } = this.level;
    const bird = this.yard?.caught;
    if (bird && (!lost || lose?.length)) return `The fox got the ${bird.skin === 'chick' ? 'chick' : 'hen'}.`;
    const broken = this.eggs?.spill?.egg.def;
    if (broken && (!lost || lose?.length)) return broken.skin === 'egg' ? 'The egg cracked.' : 'That was fragile, and it broke.';
    const bolted = this.storm?.hit;
    if (bolted && (!lost || lose?.length)) return `Lightning struck the ${bolted}.`;
    const singed = this.fires?.scorched;
    if (singed && (!lost || lose?.length)) return `That was too hot for the ${singed.bird}.`;
    const under = this.flood?.drowned;
    if (under && (!lost || lose?.length)) return `The ${under.bird} went under.`;
    if (this.pigs?.robbed && (!lost || lose?.length)) return 'The pig ate the corn.';
    if (this.undone !== null && (!lost || lose?.length)) return this.undone;
    return lost ?? 'That attempt is over.';
  }

  /** Seconds still to go on the current hold. */
  get holdRemaining(): number {
    return Math.max(0, this.level.hold - this.held);
  }

  /** 0..1, how close the current hold is to counting as a win. */
  get holdProgress(): number {
    if (this.status === 'won') return 1;
    return this.level.hold > 0 ? Math.min(1, this.held / this.level.hold) : 0;
  }

  /** True once the level is won with its extra challenge met. */
  get bonusMet(): boolean {
    return this.status === 'won' && (this.bonus?.met ?? false);
  }

  /** Metres of ink spent so far, the line in progress included. */
  get inkSpent(): number {
    return (this.bonus?.ink ?? 0) + (this.stroke ? inkCost(simplify(this.stroke, SIMPLIFY_EPS), this.penNow) : 0);
  }

  result(): Result {
    const underTime = this.time <= this.level.par.time;
    const shapes = this.placing?.missed ?? this.shapes.length;
    const underShapes = isSparing(this.level, shapes);
    return {
      time: this.time,
      shapes,
      ...(this.placing?.star && { star: this.placing.caught }),
      underTime,
      underShapes,
      stars: (1 + (underTime ? 1 : 0) + (underShapes ? 1 : 0)) as 1 | 2 | 3,
      bonus: this.bonusMet,
      ...(this.golden && { golden: this.status === 'won' && this.golden.foundAt !== null }),
    };
  }

  body(id: string): Body | undefined {
    return this.byId.get(id);
  }

  /** Whether a win or lose condition is true at this moment. */
  check(c: Cond): boolean {
    return holds(c, this);
  }
}

// ------------------------------------------------------------------ helpers

function poseOf(body: Body): Pose {
  const p = body.getPosition();
  return { x: p.x, y: p.y, a: body.getAngle() };
}

function copyPose(body: Body, out: Pose): void {
  const p = body.getPosition();
  out.x = p.x;
  out.y = p.y;
  out.a = body.getAngle();
}
