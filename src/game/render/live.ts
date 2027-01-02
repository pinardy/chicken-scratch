import type { DrawnShape, Game, Pose } from '../engine';
import { dist, pathLength } from '../geometry';
import { across, reflect } from '../mirror';
import { gravityOf } from '../moon';
import { dotSize } from '../mushrooms';
import { DOT_R, STROKE_W } from '../stroke';
import { paintKept } from './domino';
import { paintInkDrops } from './drops';
import { BOARD_H, BOARD_W, DRAWN, type PenId, type Vec } from '../types';
import { paintAirships } from './airship';
import { paintAnimals, paintFlight, paintIntents } from './animals';
import { paintBeams, paintBuds } from './beam';
import { paintHives, paintSwarmPlans, paintSwarms } from './bees';
import { paintBells, paintRings } from './bell';
import { paintBellows } from './bellows';
import { paintBelts } from './belts';
import { paintBurrowFronts } from './burrow';
import { paintCannonBacks, paintCannonFronts, paintCannonSigns } from './cannon';
import { paintCartBacks, paintCarts } from './cart';
import { paintCircuits, paintLiveFields } from './circuits';
import { paintBursts, paintCrates } from './crate';
import { SkyPainter, paintAsleep, paintBlooms, paintFireflies } from './daynight';
import { paintCracks, paintSafeDrop, paintSpill } from './egg';
import { paintFollowers } from './follower';
import { paintEchoes } from './echo';
import { paintRubMark, paintRubbing } from './eraser';
import { paintFloodBack, paintFloodFront } from './flood';
import { paintFires, paintFlames, paintFuse, paintSinged } from './fire';
import { paintNerves } from './fox';
import { paintFills, paintGrain, paintSilos } from './grain';
import { paintGates } from './gates';
import { paintGolden } from './golden';
import { paintBubbles, paintFirstBubbles, paintWands } from './bubbles';
import { paintGeysers, paintJetTimes, paintSpray } from './geyser';
import { paintHerd, paintOrders } from './herd';
import { paintNoise, paintSleepers } from './hush';
import { FogPainter } from './fog';
import { paintGlow, paintHatching, paintShells } from './hatching';
import { paintSpots, paintWetSpots } from './honey';
import { paintPanes, paintShards } from './glass';
import { paintDrips } from './iceBlock';
import { paintCageBars, paintLocks } from './keys';
import { paintLifts } from './lift';
import { paintCourses, paintDarts } from './glider';
import { paintGears, paintNuts, paintPlan } from './gears';
import { paintHint } from './marks';
import { paintMills } from './mill';
import { copyAcross, paintStop } from './mirror';
import { paintMoleDots, paintMoles } from './mole';
import { paintAloft, paintHelmets } from './moon';
import { NightPainter } from './night';
import { paintMudFront } from './mud';
import { paintSpores } from './mushrooms';
import { drawPiece, layerOf } from './pieces';
import { BLOB_ROOM, paintCoats, paintLids, paintNestBacks, paintShowers, paintStained, stainOf } from './paint';
import { paintPigPlans, paintPigs } from './pig';
import { paintPlacing } from './placing';
import { paintPondAir, paintPondFront } from './pond';
import { paintJelly } from './jelly';
import { paintPopcorn, paintPops } from './popcorn';
import { paintBangs, paintRockets } from './rocket';
import { paintRope, paintWetKnots } from './rope';
import { paintScales, paintWeights } from './scales';
import { paintAim, paintBands, paintForks } from './sling';
import { COLORS, P, SH, SH_HELD, inkLook, strokeMark, toWorldSpace, type InkLook, type Overlay, type View } from './theme';
import { paintSplinters, paintStrain } from './thin';
import { paintVineWays, paintVines } from './vine';
import { paintWater } from './can';
import { paintWalkers } from './walker';
import { WeatherPainter } from './weather';
import { paintKnife } from './knife';
import { paintScraps, paintSnips } from './snips';
import { paintStorm } from './storm';
import { paintHeldStamp } from './stamp';
import { paintFlags, paintMap } from './tall';
import { paintBell } from './tilt';
import { paintTractorFronts, paintTractorWheels, paintTractors } from './tractor';
import { paintTurnstiles } from './turnstile';
import { paintFading, paintPoofs, stageOf } from './vanish';
import { paintWhirlBacks, paintWhirlFronts, paintWhirlSigns } from './whirl';
import { paintClocks, paintRims } from './whistle';
import { paintFox, paintYard } from './yard';
import { paintBows, paintHooks, paintWheels, paintWires } from './zip';
import { paintHops, paintHopsBack } from './hop';
import { paintSwaps, paintSwapsBack } from './swap';
import { paintKeyMark } from './keyMark';
import { paintFrost, paintFrostBack } from './frost';
import { paintScarecrows, paintScarecrowsBack } from './scarecrow';
import { paintMagnetInk, paintMagnetInkBack } from './magnetInk';
import { paintSprouts, paintSproutsBack } from './sprout';
import { insetOf, paintPens, paintPensBack } from './pens';
import { dotOf, widthOf } from '../nibs';
import { paintPanels, paintPanelsBack } from './panels';
import { paintRivals, paintRivalsBack } from './rival';
import { paintCanopies, paintChutes, paintChutesBack } from './chute';
import { paintHalves, paintPortalLine, paintPortals, paintPortalsBack } from './portals';
import { freshLook, paintClay, paintClayBack, paintSoftClay } from './clay';
import { paintMotors, paintMotorsBack } from './motorInk';
import { paintRewinds, paintRewindsBack } from './rewind';
import { paintGusts, paintGustsBack } from './gusts';
import { paintLevers, paintLeversBack } from './levers';
import { paintClones, paintClonesBack } from './clones';
import { paintYokes, paintYokesBack } from './yokes';
import { paintGear, paintTalents, paintTalentsBack } from './talents';

/**
 * Rendering is split into two stacked canvases so that a frame only pays for what moved:
 *
 *  - the static layer (the farmyard backdrop, chicken wire, goal markings, fixed pieces)
 *    is painted once per level and size;
 *  - the live layer (moving pieces, ink, stars, feedback) is cleared and repainted, and
 *    only on frames where something actually changed.
 *
 * Drawn shapes are rasterised once into small sprites. A scribble can have a hundred
 * segments; stroking that path twice a frame (shadow + ink) is the most expensive thing
 * the game could do, while blitting a cached bitmap costs the same however long the line is.
 */

/** Radius of a pin's head. Wider than the line it holds, so it can be seen and tapped. */
const PIN_R = 0.2;

interface Sprite {
  ink: HTMLCanvasElement;
  shadow: HTMLCanvasElement;
  /** Bottom-left corner and size of the bitmap in the shape's local frame (metres). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** The line it is a picture of. Scissors can leave a shape with another one. */
  of: Vec[];
  /** Vanishing ink: how far gone it is in the picture. */
  stage: number;
  /** Which colour it was painted in (see paint.ts), or 0. */
  stain: number;
}

/** Paints the moving parts of the board. One instance per canvas size. */
export class LivePainter {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sprites = new WeakMap<DrawnShape, Sprite>();
  private readonly pose: Pose = { x: 0, y: 0, a: 0 };
  private readonly weather = new WeatherPainter();
  /** For people who prefer less motion. */
  private still = false;
  /** On dark levels only. */
  private night?: NightPainter;
  /** Only on levels with fog. */
  private fog?: FogPainter;
  /** Only where day and night take turns. */
  private sky?: SkyPainter;
  /**
   * The line being drawn accumulates on its own canvas: each pointer move adds one
   * segment instead of re-stroking the whole line, so a long scribble stays as cheap
   * to draw at its end as at its start.
   */
  private readonly wet: Array<{ canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D }> = [];
  private wetStroke: Vec[] | null = null;
  private wetCount = 0;
  /** Length of the wet line so far, so the highlight's dashes carry on from one segment to the next. */
  private wetLength = 0;

  constructor(
    canvas: HTMLCanvasElement,
    private readonly view: View,
  ) {
    canvas.width = view.width;
    canvas.height = view.height;
    this.ctx = canvas.getContext('2d')!;
  }

  paint(game: Game, overlay: Overlay): void {
    const { ctx, view } = this;
    this.still = overlay.clock === 0;
    if (overlay.low !== undefined) view.top = BOARD_H + overlay.low;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, view.width, view.height);
    toWorldSpace(ctx, view);
    if (overlay.fog && (this.fog ??= new FogPainter(view)).hides(game, overlay.fog)) return this.paintFog(game, overlay);

    if (game.daynight?.turns && !overlay.bare) (this.sky ??= new SkyPainter(view)).paint(ctx, game, overlay);
    paintLiveFields(ctx, game, this.pose);
    this.weather.paint(ctx, game, overlay.clock === 0, view.top);
    paintFloodBack(ctx, game, Boolean(overlay.dim));
    paintPondAir(ctx, game, this.pose);
    paintGlow(ctx, game, overlay.clock, this.pose);
    if (game.flags) paintFlags(ctx, game.flags, overlay.clock === 0);
    paintBell(ctx, game, view);
    if (!overlay.bare) paintGolden(ctx, game);
    paintBelts(ctx, game, overlay.clock);
    paintRims(ctx, game, overlay);
    paintGates(ctx, game, this.pose);
    paintBlooms(ctx, game, overlay.clock === 0, this.pose);
    paintYard(ctx, game, overlay.clock, this.pose);
    paintCrates(ctx, game, this.pose);
    paintFires(ctx, game, overlay.clock, this.pose);
    paintMills(ctx, game, this.pose);
    paintTurnstiles(ctx, game, this.pose);
    paintGears(ctx, game, this.pose);
    paintWires(ctx, game);
    paintBows(ctx, game, this.pose);
    paintLifts(ctx, game, overlay.clock, this.pose);
    paintScales(ctx, game);
    paintCartBacks(ctx, game, this.pose);
    paintTractors(ctx, game, this.pose);
    paintForks(ctx, game, overlay.clock === 0);
    paintSnips(ctx, game, overlay.clock === 0, this.pose);
    paintHives(ctx, game, overlay.clock === 0);
    paintBells(ctx, game, overlay.clock === 0);
    paintBellows(ctx, game);
    paintMoles(ctx, game, overlay.clock === 0, this.pose);
    paintCannonBacks(ctx, game, overlay.clock === 0);
    paintGeysers(ctx, game, overlay.clock === 0, this.pose);
    paintWands(ctx, game, this.pose);
    paintVines(ctx, game, overlay.clock);
    paintNestBacks(ctx, game, this.pose);
    paintShowers(ctx, game, overlay.clock === 0);
    paintBuds(ctx, game, overlay.clock, this.pose);
    paintSilos(ctx, game);
    paintAirships(ctx, game, overlay.clock, this.pose);
    paintWhirlBacks(ctx, game, overlay.clock, this.pose);
    paintLocks(ctx, game);
    // Behind the pieces: one line a part, each its own.
    if (game.hops) paintHopsBack(ctx, game, overlay, this.pose);
    if (game.swaps) paintSwapsBack(ctx, game, overlay, this.pose);
    if (game.frosts) paintFrostBack(ctx, game, overlay, this.pose);
    if (game.scarecrows) paintScarecrowsBack(ctx, game, overlay, this.pose);
    if (game.magnetInk) paintMagnetInkBack(ctx, game, overlay, this.pose);
    if (game.sprouts) paintSproutsBack(ctx, game, overlay, this.pose);
    if (game.pens) paintPensBack(ctx, game, overlay, this.pose);
    if (game.panels) paintPanelsBack(ctx, game, overlay, this.pose);
    if (game.rivals) paintRivalsBack(ctx, game, overlay, this.pose);
    if (game.chutes) paintChutesBack(ctx, game, overlay, this.pose);
    if (game.portals) paintPortalsBack(ctx, game, overlay, this.pose);
    if (game.clay) paintClayBack(ctx, game, overlay, this.pose);
    if (game.motors) paintMotorsBack(ctx, game, overlay, this.pose);
    if (game.rewinds) paintRewindsBack(ctx, game, overlay, this.pose);
    if (game.gusts) paintGustsBack(ctx, game, overlay, this.pose);
    if (game.levers) paintLeversBack(ctx, game, overlay, this.pose);
    if (game.clones) paintClonesBack(ctx, game, overlay, this.pose);
    if (game.yokes) paintYokesBack(ctx, game, overlay, this.pose);
    if (game.talents) paintTalentsBack(ctx, game, overlay, this.pose);
    this.paintPieces(game);
    paintKept(ctx, game, this.pose);
    paintWater(ctx, game, this.pose);
    paintRockets(ctx, game, overlay.clock, this.pose);
    paintStrain(ctx, game, this.pose);
    paintPanes(ctx, game, this.pose);
    paintAnimals(ctx, game, overlay.clock === 0, this.pose);
    paintPigs(ctx, game, overlay.clock === 0, this.pose);
    paintOrders(ctx, game);
    paintHerd(ctx, game, overlay.clock === 0, this.pose);
    paintSleepers(ctx, game, overlay.clock, this.pose);
    paintFollowers(ctx, game, overlay.clock === 0, this.pose);
    paintWalkers(ctx, game, overlay.clock, this.pose);
    if (game.level.moon) paintHelmets(ctx, game, this.pose);
    paintCarts(ctx, game, this.pose);
    paintGrain(ctx, game);
    paintHatching(ctx, game, overlay.clock, this.pose);
    paintPopcorn(ctx, game, overlay.clock === 0, this.pose);
    paintAsleep(ctx, game, overlay.clock, this.pose);
    this.paintEggs(game, overlay);
    paintShells(ctx, game, overlay.clock === 0);
    if (game.talents) paintGear(ctx, game, this.pose);
    if (game.chutes) paintCanopies(ctx, game, overlay, this.pose);
    paintCoats(ctx, game, overlay.clock === 0, this.pose);
    paintLids(ctx, game, overlay.clock === 0, this.pose);
    paintCageBars(ctx, game, overlay.clock === 0);
    this.paintPivots(game);
    this.paintStars(game);
    paintInkDrops(ctx, game, this.still);
    if (!game.level.dark) this.paintGuide(game, overlay);
    paintRubMark(ctx, game, overlay, this.pose);
    // Light turns in the middle of a line, so by day the ink goes over it. At night it shines on top of the dark.
    if (!game.level.dark) paintBeams(ctx, game);
    paintTractorWheels(ctx, game, this.pose);
    this.paintShapes(game);
    paintFireflies(ctx, game, overlay.clock, this.pose);
    paintHooks(ctx, game);
    paintWheels(ctx, game, this.pose);
    paintSpray(ctx, game, overlay.clock === 0);
    paintNuts(ctx, game);
    paintTractorFronts(ctx, game, this.pose, this.still);
    paintBands(ctx, game, overlay.clock === 0);
    paintCannonFronts(ctx, game, overlay.clock === 0);
    paintSpots(ctx, game, this.pose);
    if (game.burrows) paintBurrowFronts(ctx, game.burrows, overlay.clock === 0);
    if (game.mushrooms) paintSpores(ctx, game.mushrooms, overlay.clock === 0);
    paintWhirlFronts(ctx, game, overlay.clock, this.pose);
    paintFlames(ctx, game, overlay.clock, this.pose);
    paintSinged(ctx, game, overlay.clock, this.pose);
    paintScraps(ctx, game.snips, overlay.clock === 0);
    if (game.knife) paintScraps(ctx, game.knife.blade, overlay.clock === 0);
    paintDrips(ctx, game, overlay.clock === 0, this.pose);
    paintPops(ctx, game, overlay.clock === 0);
    if (game.crates) {
      paintBursts(ctx, game.crates, overlay.clock === 0);
      paintShards(ctx, game.crates, overlay.clock === 0);
      paintSplinters(ctx, game, overlay.clock === 0);
    }
    paintPondFront(ctx, game, overlay.clock, this.pose);
    paintMudFront(ctx, game);
    if (game.level.dark) {
      (this.night ??= new NightPainter(view)).paint(ctx, game, overlay, (dark) => {
        paintRubMark(dark, game, overlay, this.pose);
        this.paintShapes(game, dark);
      }, (dark) => {
        this.paintStars(game, dark);
        paintInkDrops(dark, game, this.still);
      });
      paintBeams(ctx, game);
      if (!overlay.bare) paintGolden(ctx, game, true);
      this.paintGuide(game, overlay);
    }
    paintBubbles(ctx, game, overlay.clock === 0);
    paintCircuits(ctx, game, overlay.clock, this.pose);
    paintBangs(ctx, game, overlay.clock === 0);
    paintFloodFront(ctx, game, overlay);
    paintNerves(ctx, game, overlay.clock === 0, this.pose, paintFox);
    paintFlight(ctx, game, overlay.clock === 0);
    paintIntents(ctx, game);
    paintStorm(ctx, game, overlay);
    paintSwarmPlans(ctx, game);
    paintSwarms(ctx, game, overlay.clock === 0);
    paintRings(ctx, game, overlay.clock === 0);
    paintNoise(ctx, game, overlay.clock, this.pose);
    paintVineWays(ctx, game);
    paintCannonSigns(ctx, game);
    paintWhirlSigns(ctx, game, this.pose);
    if (game.status === 'ready') {
      paintMoleDots(ctx, game);
      paintJetTimes(ctx, game);
      paintFirstBubbles(ctx, game);
      paintPigPlans(ctx, game);
    }
    paintPlacing(ctx, game, this.pose);
    paintClocks(ctx, game, overlay.clock === 0);
    // In front of the pieces and the lines: one line a part, each its own.
    if (game.hops) paintHops(ctx, game, overlay, this.pose);
    if (game.swaps) paintSwaps(ctx, game, overlay, this.pose);
    if (game.frosts) paintFrost(ctx, game, overlay, this.pose);
    if (game.scarecrows) paintScarecrows(ctx, game, overlay, this.pose);
    if (game.magnetInk) paintMagnetInk(ctx, game, overlay, this.pose);
    if (game.sprouts) paintSprouts(ctx, game, overlay, this.pose);
    if (game.pens) paintPens(ctx, game, overlay, this.pose);
    if (game.panels) paintPanels(ctx, game, overlay, this.pose);
    if (game.rivals) paintRivals(ctx, game, overlay, this.pose);
    if (game.chutes) paintChutes(ctx, game, overlay, this.pose);
    if (game.portals) paintPortals(ctx, game, overlay, this.pose);
    if (game.clay) paintClay(ctx, game, overlay, this.pose);
    if (game.motors) paintMotors(ctx, game, overlay, this.pose);
    if (game.rewinds) paintRewinds(ctx, game, overlay, this.pose);
    if (game.gusts) paintGusts(ctx, game, overlay, this.pose);
    if (game.levers) paintLevers(ctx, game, overlay, this.pose);
    if (game.clones) paintClones(ctx, game, overlay, this.pose);
    if (game.yokes) paintYokes(ctx, game, overlay, this.pose);
    if (game.talents) paintTalents(ctx, game, overlay, this.pose);
    if (overlay.keyed) paintKeyMark(ctx, overlay);
    this.paintPins(game);
    paintRubbing(ctx, game, overlay, this.pose);
    paintKnife(ctx, game, overlay);
    paintPoofs(ctx, game, this.pose, this.still);
    if (overlay.hint) paintHint(ctx, game, overlay.hint);
    else this.paintPinGuide(game, overlay);
    paintAim(ctx, game);
    paintWeights(ctx, game);
    paintFills(ctx, game);
    this.paintStroke(game);
    paintCourses(ctx, game);
    paintPlan(ctx, game);
    if (overlay.stamp) paintHeldStamp(ctx, game, overlay.stamp);
    this.paintDeny(overlay);
    this.paintHoldMeter(game);
    if (game.level.moon && !game.level.tall) paintAloft(ctx, game, this.pose);
    if (overlay.low !== undefined && game.level.tall) paintMap(ctx, game, overlay.low);
    if (overlay.fog) this.paintFog(game, overlay);
  }

  /** The fog, and on top of it all that is the player's own: ink, pins, the line in progress, and what a hint points out. */
  private paintFog(game: Game, overlay: Overlay): void {
    const { ctx } = this;
    this.fog!.paint(ctx, game, overlay);
    this.paintShapes(game);
    this.paintPins(game);
    if (overlay.hint) paintHint(ctx, game, overlay.hint);
    paintAim(ctx, game);
    this.paintStroke(game);
    if (overlay.stamp) paintHeldStamp(ctx, game, overlay.stamp);
    this.paintDeny(overlay);
    if (overlay.low !== undefined && game.level.tall) paintMap(ctx, game, overlay.low);
  }

  /** Moving pieces: all shadows first, so nothing casts onto its neighbour's face. */
  private paintPieces(game: Game): void {
    const { ctx } = this;
    for (const pass of ['shadow', 'body'] as const) {
      for (const piece of game.pieces) {
        if (layerOf(piece.def) !== 'live' || game.eggs?.isBroken(piece.body) || game.fires?.isBurnt(piece.body) || game.snow?.isMelted(piece.body) || game.ice?.isMelted(piece.body) || game.crates?.isBroken(piece.body)) continue;
        const jelly = game.jellies?.of(piece.body);
        if (game.portals && !jelly && paintHalves(ctx, game, piece, this.pose, (p) => drawPiece(ctx, game.snow?.asItIs(piece.body) ?? game.ice?.asItIs(piece.body) ?? piece.def, p, pass))) continue;
        if (jelly) paintJelly(ctx, jelly.def, game.pose(piece, this.pose), pass, jelly);
        else drawPiece(ctx, game.snow?.asItIs(piece.body) ?? game.ice?.asItIs(piece.body) ?? piece.def, game.pose(piece, this.pose), pass);
      }
    }
  }

  /** What an egg has been through, over the egg itself, and how far it could fall before anything moves. */
  private paintEggs(game: Game, overlay: Overlay): void {
    const { ctx } = this;
    if (!game.eggs) return;
    for (const egg of game.eggs.eggs) {
      if (game.status === 'ready' && !game.chutes?.of(egg.body)) paintSafeDrop(ctx, egg, gravityOf(game.level));
      if (game.eggs.isBroken(egg.body)) continue;
      const p = game.pose(game.pieces.find((q) => q.body === egg.body)!, this.pose);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.a);
      paintCracks(ctx, egg);
      ctx.restore();
    }
    // The clock never starts for people who prefer reduced motion.
    const { time, mess } = game.eggs;
    paintSpill(ctx, game.eggs, overlay.clock === 0);
    for (const spill of mess) paintSpill(ctx, { spill, time }, overlay.clock === 0);
  }

  /** Pivot bolts. */
  private paintPivots({ pieces }: Game): void {
    const { ctx } = this;
    for (const { def } of pieces) {
      if (!def.pivot || def.half?.hangs) continue;
      ctx.beginPath();
      ctx.arc(def.pivot[0], def.pivot[1], 0.11, 0, Math.PI * 2);
      ctx.fillStyle = P.nail;
      ctx.fill();
      ctx.strokeStyle = P.eye;
      ctx.lineWidth = 0.04;
      ctx.stroke();
    }
  }

  /** Stars, drawn as kernels of corn that light up when touched. */
  private paintStars(game: Game, ctx = this.ctx): void {
    for (const { def, body } of game.pieces) {
      const left = game.pigs?.leftOf(body) ?? 1;
      if (def.shape.kind !== 'star' || !left) continue;
      const p = body.getPosition();
      const lit = (game.drawn.length > 0 && game.check({ type: 'touch', a: DRAWN, b: def.id })) || Boolean(game.vines?.vines.some((v) => game.vines!.touches(v.body, body)));
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.beginPath();
      ctx.arc(0, 0, def.shape.r, 0, Math.PI * 2);
      ctx.setLineDash([0.16, 0.14]);
      strokeMark(ctx, 0.05);
      ctx.setLineDash([]);
      ctx.scale(left, left);
      kernelPath(ctx, def.shape.r);
      ctx.fillStyle = lit ? COLORS.mark : 'rgba(240, 194, 79, 0.5)';
      ctx.fill();
      ctx.strokeStyle = P.strawDeep;
      ctx.lineWidth = 0.05;
      ctx.stroke();
      // The pale germ at the tip is what makes it read as a kernel rather than an egg.
      ctx.beginPath();
      ctx.ellipse(0, -0.3 * def.shape.r, 0.14 * def.shape.r, 0.2 * def.shape.r, 0, 0, Math.PI * 2);
      ctx.fillStyle = lit ? 'rgba(255, 246, 227, 0.9)' : 'rgba(255, 246, 227, 0.6)';
      ctx.fill();
      if (lit) {
        // A highlight, so "touched" reads at a glance.
        ctx.beginPath();
        ctx.ellipse(-0.1 * def.shape.r, 0.22 * def.shape.r, 0.1 * def.shape.r, 0.18 * def.shape.r, 0.3, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.fill();
      }
      ctx.restore();
    }
  }

  /** "Draw here" guide on the first level, until the player has drawn something or asked for a hint. */
  private paintGuide(game: Game, overlay: Overlay): void {
    const { ctx } = this;
    if (overlay.hint || !game.level.guide || game.status !== 'ready' || game.drawn.length > 0) return;
    if (game.stroke || game.pull || overlay.stamp) return;
    ctx.save();
    ctx.setLineDash([0.22, 0.2]);
    ctx.lineDashOffset = -overlay.clock * 0.6;
    ctx.globalAlpha = 0.7 + 0.3 * Math.sin(overlay.clock * 3);
    inkPath(ctx, game.level.guide);
    strokeMark(ctx, STROKE_W * 0.55, 'ink');
    if (game.mirror) {
      ctx.globalAlpha *= 0.55;
      inkPath(ctx, reflect(game.level.guide));
      strokeMark(ctx, STROKE_W * 0.4, 'ink');
    }
    ctx.restore();
  }

  /** Drawn shapes, from cached sprites. */
  private paintShapes(game: Game, ctx = this.ctx): void {
    const shadow = game.level.pins && game.status === 'ready' ? SH_HELD : SH;
    paintEchoes(ctx, game, this.still);
    for (const pass of ['shadow', 'ink'] as const) {
      for (const d of game.drawn) {
        if (d.gone) continue;
        if (d.ink === 'portal') {
          if (pass === 'ink') paintPortalLine(ctx, game, d, this.pose);
          continue;
        }
        if (paintFuse(ctx, game, d, this.pose, pass === 'shadow' ? shadow : undefined)) continue;
        if (paintSoftClay(ctx, game, d, this.pose, pass === 'shadow' ? shadow : undefined)) continue;
        if (d.rope) {
          paintRope(ctx, game, d.rope, this.pose, pass === 'shadow' ? shadow : undefined);
          continue;
        }
        const sp = this.spriteFor(d, stageOf(game, d), stainOf(game, d));
        const p = game.pose(d, this.pose);
        ctx.save();
        if (pass === 'shadow') ctx.translate(shadow[0], shadow[1]);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.a);
        // A soft dark shadow doesn't need filtering, and skipping it is a real saving on CPU-rendered canvases.
        ctx.imageSmoothingEnabled = pass === 'ink';
        ctx.drawImage(sp[pass], sp.x, sp.y, sp.w, sp.h);
        ctx.restore();
      }
    }
    paintDarts(ctx, game, this.pose);
  }

  /** The player's pins: round barn-red heads, unlike the small steel bolts on built-in pivots. */
  private paintPins({ pins }: Game): void {
    const { ctx } = this;
    const disc = (x: number, y: number, r: number, fill: string) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
    };
    for (const { at } of pins) {
      const [x, y] = at;
      disc(x + SH[0], y + SH[1], PIN_R, COLORS.shadow);
      disc(x, y, PIN_R, P.eye);
      disc(x, y, PIN_R - 0.045, P.barn);
      // The raised cap catches the light, which is what makes it a pushpin and not a red dot.
      disc(x - 0.02, y + 0.03, PIN_R * 0.52, COLORS.deny);
      disc(x - 0.07, y + 0.08, PIN_R * 0.2, 'rgba(255, 255, 255, 0.85)');
    }
  }

  /** "Tap here" ring on the first pin level, from the first shape to the first pin. */
  private paintPinGuide(game: Game, overlay: Overlay): void {
    const { ctx } = this;
    const at = game.level.pinGuide;
    if (!at || game.status !== 'ready' || game.stroke || game.drawn.length === 0 || game.pins.length > 0) return;
    ctx.beginPath();
    ctx.arc(at[0], at[1], 0.42 + 0.08 * Math.sin(overlay.clock * 5), 0, Math.PI * 2);
    strokeMark(ctx, 0.07);
  }

  /** Line in progress, and where it is blocked. */
  private paintStroke(game: Game): void {
    const { ctx } = this;
    ctx.imageSmoothingEnabled = true;
    if (game.stroke) {
      const { reflection } = game;
      this.paintWetInk(game.stroke, freshLook(game.strokeInk), reflection !== null, game.pens ? game.strokePen : undefined);
      if (reflection) {
        paintWetKnots(ctx, reflection.line, reflection.knots, game.strokeInk);
        paintWetSpots(ctx, reflection.spots, game.strokeInk === 'honey' ? reflection.line : []);
      }
      const { knots } = game;
      paintWetKnots(ctx, game.stroke, knots, game.strokeInk);
      const { stickySpots } = game;
      paintWetSpots(ctx, stickySpots, game.strokeInk === 'honey' ? game.stroke : []);
      // A rope or honey that has run into something is where it wants to be.
      const tip = game.stroke[game.stroke.length - 1];
      const twin = game.twinBlocked ? reflection : null;
      const end = twin ? across(tip) : tip;
      if (game.strokeBlocked && !(twin?.knots ?? knots)[1] && !(twin?.spots ?? stickySpots).some((s) => dist(s.line, end) < STROKE_W)) {
        // Show the gap between where the finger is and where the line had to stop.
        paintStop(ctx, tip, game.blockedAt, twin !== null, COLORS.deny);
      }
    }
  }

  /** A fading cross where a line was refused. */
  private paintDeny(overlay: Overlay): void {
    const { ctx } = this;
    if (overlay.deny && overlay.deny.fade > 0) {
      const { at, fade } = overlay.deny;
      const [x, y] = overlay.deny.across ? across(at) : at;
      const r = 0.22;
      ctx.globalAlpha = fade;
      if (overlay.deny.across) paintStop(ctx, at, null, true, COLORS.deny);
      ctx.strokeStyle = COLORS.deny;
      ctx.lineWidth = 0.08;
      ctx.beginPath();
      ctx.moveTo(x - r, y - r);
      ctx.lineTo(x + r, y + r);
      ctx.moveTo(x - r, y + r);
      ctx.lineTo(x + r, y - r);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  /** Hold meter: fills along the top edge while the goal is being held. */
  private paintHoldMeter(game: Game): void {
    const { ctx } = this;
    const hp = game.holdProgress;
    if (hp > 0 && game.level.hold >= 0.5) {
      ctx.fillStyle = 'rgba(43, 26, 18, 0.45)';
      ctx.fillRect(0, this.view.top - 0.18, BOARD_W, 0.18);
      ctx.fillStyle = COLORS.mark;
      ctx.fillRect(0, this.view.top - 0.18, BOARD_W * hp, 0.18);
    }
  }

  private paintWetInk(stroke: Vec[], look: InkLook, mirrored: boolean, pen?: PenId): void {
    const { ctx, view } = this;
    const fresh = stroke !== this.wetStroke;
    // Dark edge under coloured centre (under highlight), so new segments never paint an edge over older ink.
    const layers = look.shine ? 3 : 2;
    while (this.wet.length < layers) {
      const c = document.createElement('canvas');
      c.width = view.width;
      c.height = view.height;
      this.wet.push({ canvas: c, ctx: c.getContext('2d')! });
    }
    const wet = this.wet.slice(0, layers);
    if (fresh) {
      this.wetStroke = stroke;
      this.wetCount = 0;
      this.wetLength = 0;
    }
    wet.forEach(({ ctx: w }, layer) => {
      const inset = layer === 0 ? 0 : insetOf(pen);
      const shine = layer === 2 ? look.shine : undefined;
      if (fresh) {
        w.setTransform(1, 0, 0, 1, 0, 0);
        w.clearRect(0, 0, view.width, view.height);
        toWorldSpace(w, view);
        w.fillStyle = w.strokeStyle = shine?.color ?? (layer === 0 ? look.edge : look.fill);
        w.lineWidth = shine ? Math.min(shine.width, widthOf(pen) * 0.45) : widthOf(pen) - inset;
        w.setLineDash(shine?.dash ?? []);
      }
      if (shine) w.lineDashOffset = this.wetLength;
      if (this.wetCount === 0 && !shine) {
        // Start with a dot, so a tap shows up before the pointer has moved.
        w.beginPath();
        w.arc(stroke[0][0], stroke[0][1], dotOf(pen) - inset / 2, 0, Math.PI * 2);
        w.fill();
      }
      const start = Math.max(1, this.wetCount);
      if (stroke.length > start) {
        w.beginPath();
        w.moveTo(stroke[start - 1][0], stroke[start - 1][1]);
        for (let i = start; i < stroke.length; i++) w.lineTo(stroke[i][0], stroke[i][1]);
        w.stroke();
      }
    });
    if (look.shine) this.wetLength += pathLength(stroke.slice(Math.max(0, this.wetCount - 1)));
    this.wetCount = stroke.length;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 0.82;
    for (const { canvas } of wet) ctx.drawImage(canvas, 0, 0);
    // Paler until it is there.
    ctx.globalAlpha = 0.55;
    if (mirrored) for (const { canvas } of wet) copyAcross(ctx, canvas);
    ctx.restore();
  }

  private spriteFor(d: DrawnShape, stage: number, stain: number): Sprite {
    let sp = this.sprites.get(d);
    if (sp && sp.of === d.points && sp.stage === stage && sp.stain === stain) return sp;
    const big = dotSize(d);
    const [wide, dot] = [widthOf(d), dotOf(d)];
    const pad = Math.max(STROKE_W / 2, wide / 2, dot * big, stain ? BLOB_ROOM * big : 0) + 2 / this.view.scale;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of d.points) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    const s = this.view.scale;
    const pw = Math.max(1, Math.ceil((maxX - minX + 2 * pad) * s));
    const ph = Math.max(1, Math.ceil((maxY - minY + 2 * pad) * s));
    const make = (shadow: boolean) => {
      const c = document.createElement('canvas');
      c.width = pw;
      c.height = ph;
      const ctx = c.getContext('2d')!;
      // Row 0 of the bitmap is the shape's lowest y, because the board is drawn y-up.
      ctx.setTransform(s, 0, 0, s, -(minX - pad) * s, -(minY - pad) * s);
      ctx.scale(big, big);
      if (shadow) {
        strokeInk(ctx, d.points, COLORS.shadow, 0, wide, dot);
      } else if (stage) {
        paintFading(ctx, d.points, stage, this.still, wide, dot);
      } else {
        // Dark edge at the true collision width, coloured centre inset within it.
        const { edge, fill, shine } = inkLook(d.ink);
        strokeInk(ctx, d.points, edge, 0, wide, dot);
        strokeInk(ctx, d.points, fill, insetOf(d), wide, dot);
        if (shine) strokeShine(ctx, d.points, shine, wide);
      }
      if (stain && !shadow) paintStained(ctx, d.points, stain, wide);
      return c;
    };
    sp = { ink: make(false), shadow: make(true), x: minX - pad, y: minY - pad, w: pw / s, h: ph / s, of: d.points, stage, stain };
    this.sprites.set(d, sp);
    return sp;
  }
}

/** A kernel of corn: wide and rounded on top, pinched at the bottom. Fits inside radius r. */
export function kernelPath(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  ctx.moveTo(0, -0.62 * r);
  ctx.bezierCurveTo(0.5 * r, -0.5 * r, 0.62 * r, 0.3 * r, 0.32 * r, 0.56 * r);
  ctx.quadraticCurveTo(0, 0.74 * r, -0.32 * r, 0.56 * r);
  ctx.bezierCurveTo(-0.62 * r, 0.3 * r, -0.5 * r, -0.5 * r, 0, -0.62 * r);
  ctx.closePath();
}

function inkPath(ctx: CanvasRenderingContext2D, pts: Vec[]): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
}

function strokeInk(ctx: CanvasRenderingContext2D, pts: Vec[], color: string, inset: number, wide = STROKE_W, dot = DOT_R): void {
  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0][0], pts[0][1], dot - inset / 2, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    return;
  }
  inkPath(ctx, pts);
  ctx.strokeStyle = color;
  ctx.lineWidth = wide - inset;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
}

/** The highlight down the middle of a special ink. A dot gets a single glint. */
function strokeShine(ctx: CanvasRenderingContext2D, pts: Vec[], shine: NonNullable<InkLook['shine']>, wide = STROKE_W): void {
  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0][0] - 0.03, pts[0][1] + 0.03, shine.width * 0.7, 0, Math.PI * 2);
    ctx.fillStyle = shine.color;
    ctx.fill();
    return;
  }
  inkPath(ctx, pts);
  ctx.strokeStyle = shine.color;
  // The glint of a thin line has to fit on it.
  ctx.lineWidth = Math.min(shine.width, wide * 0.45);
  ctx.setLineDash(shine.dash);
  ctx.stroke();
  ctx.setLineDash([]);
}
