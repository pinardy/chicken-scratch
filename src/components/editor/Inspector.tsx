import type { ReactNode } from 'react';
import { REGIONS, kindOf, nameOf } from '../../editor/catalog';
import { cap } from '../../editor/goals';
import { NUM } from '../../editor/limits';
import { itemAt, patch, resize, setLine, setPiece, setRect, type Item, type Sel } from '../../editor/ops';
import { localBox } from '../../editor/shapes';
import { henDrop } from '../../game/crates';
import { safeDrop } from '../../game/eggs';
import { METAL_DENSITY } from '../../game/magnets';
import { gravityOf } from '../../game/moon';
import { ringOf } from '../../game/planets';
import { canHaveTalent } from '../../game/talents';
import { canYoke } from '../../game/yokes';
import { PUFF } from '../../game/popcorn';
import type { LevelDef, PieceDef } from '../../game/types';
import { CrowFields, DogFields, GoatFields, MoleFields, PigFields, SheepFields, SleeperFields } from './AnimalFields';
import { BudFields, SpotlightFields } from './BeamFields';
import { BellFields } from './BellFields';
import { CanFields, VineFields } from './VineFields';
import { BeltFields } from './BeltFields';
import { BurrowFields } from './BurrowFields';
import { BatteryNote, BulbFields, NeedsPower } from './CircuitFields';
import { CoatField, takesCoat } from './CoatField';
import { Check, Choice, Slider, Turned, deg, m } from './fields';
import { ButtonFields, GateFields } from './GateFields';
import { CannonFields } from './CannonFields';
import { DominoFields } from './DominoFields';
import { GeyserFields } from './GeyserFields';
import { ScaleFields } from './ScaleFields';
import { seconds } from './GoalPanel';
import { CopyIcon, DoneIcon, TrashIcon } from './icons';
import { FoxFields } from './FoxFields';
import { LiftFields } from './LiftFields';
import { HiveFields } from './HiveFields';
import { HubFields } from './HubFields';
import { MillFields } from './MillFields';
import { MushroomFields } from './MushroomFields';
import { OnewayFields, TurnstileFields } from './OnewayFields';
import { DyerFields, TakesField } from './PaintFields';
import { RocketFields } from './RocketFields';
import { SlingFields } from './SlingFields';
import { SnipsFields } from './SnipsFields';
import { TractorFields } from './TractorFields';
import { WandFields } from './WandFields';
import { AirshipFields } from './AirshipFields';
import { BloomFields, FireflyFields } from './DuskFields';
import { JellyFields } from './JellyFields';
import { BellowsFields } from './BellowsFields';
import { ChuteFields } from './ChuteFields';
import { RivalFields } from './RivalFields';
import { ScarecrowPieceFields } from './ScarecrowFields';
import { LeverFields } from './LeverFields';
import { YokeFields } from './YokeFields';
import { TalentField } from './TalentField';
import { InkDropFields } from './InkDropFields';
import { KeyFields } from './KeyFields';
import { PlacingFields } from './PlacingFields';
import { SiloFields } from './SiloFields';
import { SketchFields } from './SketchFields';
import { WalkFields } from './WalkFields';
import { WhirlFields } from './WhirlFields';
import { CableFields, GondolaFields } from './ZiplineFields';

interface Props {
  level: LevelDef;
  sel: Sel;
  /** `tag` names the control, so that one drag of a slider is one step to undo. */
  onChange: (level: LevelDef, tag: string) => void;
  /** For a line that is drawn by hand: whether the next drag on the board is that. */
  drawing: boolean;
  onDraw: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onDone: () => void;
}

/** Weights are relative: what matters is what tips what. */
const WEIGHTS = [
  { value: 0.4, label: 'Light' },
  { value: 1, label: 'Normal' },
  { value: 2.5, label: 'Heavy' },
];
/** Metal is heavier all round, and even the light kind sinks. */
const METAL_WEIGHTS = [
  { value: 1.5, label: 'Light' },
  { value: METAL_DENSITY, label: 'Normal' },
  { value: 6, label: 'Heavy' },
];
/** A house is all thin boards. */
const HOUSE_WEIGHTS = [
  { value: 0.25, label: 'Light' },
  { value: 0.5, label: 'Normal' },
  { value: 1.2, label: 'Heavy' },
];
/** The game's own pieces weigh all sorts of things, so the nearest is shown. */
const nearest = (d: number, among = WEIGHTS) => among.reduce((a, b) => (Math.abs(Math.log(b.value / d)) < Math.abs(Math.log(a.value / d)) ? b : a)).value;
const SLIPPERY = 0.05;

/** What can be changed about the selected thing. Only what matters for that kind. */
export function Inspector({ level, sel, onChange, drawing, onDraw, onDuplicate, onDelete, onDone }: Props) {
  const item = itemAt(level, sel);
  if (!item) return null;
  const title = titleOf(level, item);
  return (
    <section className="inspector" aria-label={title}>
      <header className="tray-head">
        <h2>{title}</h2>
        {item.type !== 'line' && (
          <button type="button" className="btn btn-icon" onClick={onDuplicate} aria-label="Duplicate" title="Duplicate (Ctrl+D)">
            <CopyIcon />
          </button>
        )}
        <button type="button" className="btn btn-icon" onClick={onDelete} aria-label="Delete" title="Delete (Del)">
          <TrashIcon />
        </button>
        <button type="button" className="btn btn-primary btn-done" onClick={onDone} title="Done (Esc)">
          <DoneIcon />
          Done
        </button>
      </header>
      <div className="fields">
        {item.type === 'piece' && item.def.button ? (
          <ButtonFields level={level} p={item.def} onChange={onChange} />
        ) : item.type === 'piece' && item.def.gate ? (
          <GateFields level={level} p={item.def} onChange={onChange} />
        ) : item.type === 'piece' && item.def.hub ? (
          <HubFields level={level} p={item.def} onChange={onChange} />
        ) : item.type === 'piece' && item.def.belt ? (
          <BeltFields level={level} p={item.def} onChange={onChange} />
        ) : item.type === 'piece' && item.def.silo ? (
          <SiloFields level={level} p={item.def} onChange={onChange} />
        ) : item.type === 'piece' && item.def.burrow ? (
          <BurrowFields level={level} p={item.def} onChange={onChange} />
        ) : item.type === 'piece' && item.def.lift ? (
          <LiftFields level={level} p={item.def} onChange={onChange} />
        ) : item.type === 'piece' && item.def.skin === 'domino' ? (
          <DominoFields level={level} p={item.def} onChange={onChange} />
        ) : item.type === 'piece' ? (
          <>
            <PieceFields p={item.def} level={level} gravity={gravityOf(level)} onChange={(change, tag) => onChange(setPiece(level, sel, change), `${sel} ${tag}`)} />
            {canChute(item.def) && <ChuteFields p={item.def} onChange={(change, tag) => onChange(setPiece(level, sel, change), `${sel} ${tag}`)} />}

            {canYoke(item.def) && <YokeFields p={item.def} level={level} onChange={(change, tag) => onChange(setPiece(level, sel, change), `${sel} ${tag}`)} />}

            {canHaveTalent(item.def) && <TalentField p={item.def} onChange={(change, tag) => onChange(setPiece(level, sel, change), `${sel} ${tag}`)} />}
          </>
        ) : item.type === 'sketch' ? (
          <SketchFields level={level} i={item.i} drawing={drawing} onDraw={onDraw} onChange={onChange} />
        ) : item.type === 'line' ? (
          <Slider label="Height" value={item.y} min={0.5} max={13.5} step={0.1} show={m} onChange={(y) => onChange(setLine(level, item.list, item.i, y), `${sel} y`)} />
        ) : (
          <>
            <p className="field-note">{ABOUT[item.type]}</p>
            {item.type === 'place' && <PlacingFields level={level} onChange={onChange} />}
            <Slider label="Width" value={item.rect.w} min={0.5} max={10} step={0.1} show={m} onChange={(w) => onChange(setRect(level, item, { ...item.rect, w }), `${sel} w`)} />
            <Slider label="Height" value={item.rect.h} min={0.5} max={14} step={0.1} show={m} onChange={(h) => onChange(setRect(level, item, { ...item.rect, h }), `${sel} h`)} />
          </>
        )}
      </div>
    </section>
  );
}

const ABOUT = {
  zone: 'A target for one of the goals.',
  wire: 'Players can’t draw in here. Drawn shapes can still pass through.',
  pond: 'Water, up to the top edge.',
  mud: 'Slows down whatever goes in. What is heavy sinks slowly, and long, light lines lie on top.',
  flip: 'Whatever is in here falls upwards. At the top edge things come to float, half in and half out.',
  place: 'Before it all starts, the player puts one piece anywhere in here, and nothing is drawn.',
};

export function titleOf(level: LevelDef, item: Item): string {
  if (item.type === 'piece') return cap(nameOf(level, item.def));
  if (item.type === 'line') return item.list === 'win' ? 'Goal line' : 'Too-low line';
  return REGIONS[item.type].label;
}

/** What can hang under a parachute: the loose things the validator lets have one. */
const canChute = (p: PieceDef) => !p.fixed && !p.pivot && !p.rival && !p.scarecrow && (p.shape.kind === 'ball' || p.shape.kind === 'box');

function PieceFields({ p, level, gravity, onChange }: { p: PieceDef; level: LevelDef; gravity: number; onChange: (change: (p: PieceDef) => PieceDef, tag: string) => void }) {
  const kind = kindOf(p);
  const s = p.shape;
  const b = localBox(s);
  const w = b.x1 - b.x0;
  const h = s.kind === 'plank' ? s.h : b.y1 - b.y0;
  const set = (change: Partial<PieceDef>, tag: string) => onChange((q) => patch(q, change), tag);

  const size = (label: string, by: 'w' | 'h', min: number, max: number): ReactNode => (
    <Slider key={by} label={label} value={by === 'w' ? w : h} min={min} max={max} step={0.05} show={m} onChange={(v) => onChange((q) => resize(q, { [by]: v }), by)} />
  );
  const round = <Slider label="Size" value={w / 2} min={0.25} max={1} step={0.05} show={(v) => m(v * 2)} onChange={(r) => onChange((q) => resize(q, { w: r * 2 }), 'w')} />;
  const angle = <Turned angle={p.angle} onChange={(a) => set({ angle: a }, 'angle')} />;
  const weights = p.metal ? METAL_WEIGHTS : kind === 'cart' ? HOUSE_WEIGHTS : WEIGHTS;
  // Iron that is nailed down still has a weight: it is how hard magnet ink holds on to it.
  const weight = (!p.fixed || p.metal) && <Choice label="Weight" options={weights} value={nearest(p.density ?? (p.metal ? METAL_DENSITY : 1), weights)} onChange={(density) => set({ density }, 'density')} />;
  const loose = (
    <Check
      label="Can move"
      on={!p.fixed}
      onChange={(on) =>
        // Dark wood is nailed down and pale wood is loose, everywhere in the game.
        set({ fixed: on ? undefined : true, coat: undefined, ...(p.skin === 'timber' || p.skin === 'plank' ? { skin: on ? 'plank' : 'timber' } : {}) }, 'fixed')
      }
    />
  );
  const coat = takesCoat(p) && <CoatField p={p} onChange={onChange} />;
  const slippery = p.coat !== 'ice' && <Check label="Slippery" on={(p.friction ?? 0.5) <= SLIPPERY} onChange={(on) => set({ friction: on ? SLIPPERY : undefined }, 'friction')} />;
  const lips = s.kind === 'plank' && (
    <Check label="Raised ends" on={Boolean(s.lip)} onChange={(on) => set({ shape: { kind: 'plank', w: s.w, h: s.h, ...(on ? { lip: 0.3 } : {}) } }, 'lip')} />
  );

  const burns = !p.metal && (
    <>
      <Check label="Can burn" on={Boolean(p.burns)} onChange={(on) => set({ burns: on ? 3 : undefined, ...(on ? { coat: undefined } : {}) }, 'can burn')} />
      {p.burns && <Slider label="Burns for" value={p.burns} min={0.5} max={15} step={0.5} show={seconds} onChange={(v) => set({ burns: v }, 'burns')} />}
    </>
  );

  switch (kind) {
    case 'fire': {
      const coal = s.kind === 'ball';
      return (
        <>
          <Choice
            label="It is"
            options={[
              { value: false, label: 'A campfire' },
              { value: true, label: 'A glowing coal' },
            ]}
            value={coal}
            onChange={(on) => {
              if (on !== coal) set(on ? { shape: { kind: 'ball', r: 0.35 }, fixed: undefined, angle: undefined } : { shape: { kind: 'box', w: 1.2, h: 0.4 }, fixed: true }, 'fire');
            }}
          />
          <p className="field-note">Lights whatever can burn, drawn lines too. Water puts it out.</p>
          {loose}
          {coal ? round : size('Width', 'w', 0.4, 5)}
          {!coal && angle}
          {weight}
        </>
      );
    }
    case 'chick':
      return (
        <>
          <Check label="Follows the hen" on={Boolean(p.follows)} onChange={(on) => set({ follows: on ? 1.2 : undefined }, 'follows')} />
          {p.follows && (
            <>
              <Slider label="Walks at" value={p.follows} min={0.4} max={3} step={0.1} show={(v) => `${Number(v.toFixed(1))} m/s`} onChange={(follows) => set({ follows }, 'pace')} />
              <p className="field-note">It walks to the nearest hen, off edges and past the fox if need be.</p>
            </>
          )}
          {round}
          {weight}
        </>
      );
    case 'hen':
    case 'snowball':
    case 'cannonball':
      return (
        <>
          {round}
          {weight}
          {loose}
        </>
      );
    case 'egg':
    case 'hatcher':
      return (
        <>
          {p.hatches && (
            <>
              <Slider label="Hatches after" value={p.hatches} min={0.5} max={15} step={0.5} show={seconds} onChange={(v) => set({ hatches: v }, 'hatches')} />
              <p className="field-note">It has to be warm for that long, all told: inside the ring around a fire, or right next to a hen. The chick follows her.</p>
            </>
          )}
          {/* A knock is a speed to the engine. How far she can be dropped is easier to picture. */}
          <Slider
            label="Survives"
            value={p.fragile ?? 5}
            min={2}
            max={12}
            step={0.5}
            show={(v) => `a ${Number(safeDrop(v, gravity).toFixed(1))} m drop`}
            onChange={(fragile) => set({ fragile }, 'fragile')}
          />
          {round}
          {weight}
        </>
      );
    case 'kernel':
      return (
        <>
          <Check label="Popped already" on={!p.pops} onChange={(on) => p.shape.kind === 'ball' && set({ pops: on ? undefined : 2, shape: { kind: 'ball', r: p.shape.r * (on ? PUFF : 1 / PUFF) }, density: (p.density ?? 1) * (on ? 1 / PUFF ** 2 : PUFF ** 2) }, 'popped')} />
          {p.pops && <Slider label="Pops after" value={p.pops} min={0.5} max={15} step={0.5} show={seconds} onChange={(v) => set({ pops: v }, 'pops')} />}
          <p className="field-note">
            {p.pops
              ? 'It gets hot inside the ring around a fire, and that adds up. Then it jumps, gets twice as wide and pushes away what it touches. The arrow shows which way it would jump.'
              : 'Light and soft: it floats, burns, and an egg can land on it. The pig likes it as much as corn.'}
          </p>
          {round}
          {p.pops && weight}
        </>
      );
    case 'crate':
      return (
        <>
          <Slider label="Broken by" value={p.breaks!} min={3} max={20} step={0.5} show={(v) => `a hen from ${henDrop(v, gravity).toFixed(1)} m`} onChange={(breaks) => set({ breaks }, 'breaks')} />
          <p className="field-note">Twice the weight needs half the drop.</p>
          {loose}
          {size('Width', 'w', 0.3, 5)}
          {size('Height', 'h', 0.3, 5)}
          {angle}
          {weight}
          {burns}
        </>
      );
    case 'pane':
      return (
        <>
          <Slider label="Broken by" value={p.breaks!} min={2} max={16} step={0.5} show={(v) => `anything from ${henDrop(v, gravity).toFixed(1)} m`} onChange={(breaks) => set({ breaks }, 'breaks')} />
          <p className="field-note">Only speed counts. However heavy it is, nothing slower breaks it.</p>
          {loose}
          {size('Width', 'w', 0.15, 8)}
          {size('Height', 'h', 0.15, 8)}
          {angle}
          {weight}
        </>
      );
    case 'thin':
      return (
        <>
          <Slider label="Snapped by" value={p.snaps!} min={2} max={16} step={0.5} show={(v) => `a hen from ${henDrop(v, gravity).toFixed(1)} m`} onChange={(snaps) => set({ snaps }, 'snaps')} />
          <p className="field-note">{p.fixed ? 'It breaks where it is hit, and both halves swing down from its ends.' : 'It breaks where it is hit, and falls apart.'}</p>
          {loose}
          {size('Length', 'w', 0.8, 9)}
          {size('Thickness', 'h', 0.1, 0.5)}
          {angle}
          {weight}
          {burns}
        </>
      );
    case 'iceblock':
      return (
        <>
          <Slider label="Melts in" value={p.melts!} min={0.5} max={15} step={0.5} show={seconds} onChange={(melts) => set({ melts }, 'melts')} />
          <p className="field-note">That is how long it lasts within half a metre of a fire. It gets smaller all the while.</p>
          {loose}
          {size('Width', 'w', 0.3, 6)}
          {size('Height', 'h', 0.3, 6)}
          {angle}
          {weight}
        </>
      );
    case 'corn':
      return round;
    case 'basket':
    case 'hay':
      return (
        <>
          {loose}
          {size('Width', 'w', kind === 'basket' ? 0.8 : 0.3, 5)}
          {size('Height', 'h', kind === 'basket' ? 0.5 : 0.3, 5)}
          {kind === 'basket' && <TakesField p={p} onChange={onChange} />}
          {angle}
          {weight}
          {burns}
        </>
      );
    case 'cart':
      return (
        <>
          <p className="field-note">It rolls down anything steeper than 3 degrees, and wind, belts and other things can push it.</p>
          {size('Length', 'w', NUM.cartW.min, NUM.cartW.max)}
          {size('Height', 'h', NUM.cartH.min, NUM.cartH.max)}
          {angle}
          {weight}
          {burns}
        </>
      );
    case 'bucket':
    case 'weight':
      return (
        <>
          {size('Width', 'w', kind === 'bucket' ? 0.8 : 0.3, 5)}
          {size('Height', 'h', kind === 'bucket' ? 0.5 : 0.3, 5)}
          {angle}
          {slippery}
          {weight}
          {loose}
        </>
      );
    case 'magnet': {
      const { pull, reach } = p.magnet!;
      const side = pull < 0 ? -1 : 1;
      return (
        <>
          <Choice
            label="It"
            options={[
              { value: 1, label: 'Pulls metal' },
              { value: -1, label: 'Pushes metal' },
            ]}
            value={side}
            onChange={(way) => set({ magnet: { reach, pull: way * Math.abs(pull) } }, 'way')}
          />
          <Slider
            label="Strength"
            value={Math.abs(pull)}
            min={3}
            max={40}
            step={1}
            show={(v) => (v > gravity ? `${v}, lifts metal` : `${v}`)}
            onChange={(v) => set({ magnet: { reach, pull: side * v } }, 'pull')}
          />
          <Slider label="Reaches" value={reach} min={1} max={14} step={0.5} show={m} onChange={(v) => set({ magnet: { reach: v, pull } }, 'reach')} />
          <NeedsPower p={p} set={set} />
          {size('Width', 'w', 0.4, 3)}
          {size('Height', 'h', 0.4, 3)}
          {angle}
        </>
      );
    }
    case 'lantern':
      return (
        <>
          <Slider label="Lights up" value={p.lamp!} min={NUM.lamp.min} max={NUM.lamp.max} step={0.1} show={(v) => `${v.toFixed(1)} m around`} onChange={(lamp) => set({ lamp }, 'lamp')} />
          <p className="field-note">For levels at night or with fog, which it keeps away. At night a fox who paces won’t walk into the light.</p>
          {loose}
          {size('Width', 'w', 0.3, 2)}
          {size('Height', 'h', 0.3, 2)}
          {angle}
          {weight}
        </>
      );
    case 'battery':
    case 'bulb':
      return (
        <>
          {kind === 'battery' ? <BatteryNote /> : <BulbFields p={p} set={set} />}
          {loose}
          {size('Width', 'w', 0.3, 2)}
          {size('Height', 'h', 0.3, 2)}
          {angle}
          {weight}
        </>
      );
    case 'shelf':
    case 'plank':
      return (
        <>
          {loose}
          {coat}
          {slippery}
          {lips}
          {size('Length', 'w', 0.2, 10)}
          {size('Thickness', 'h', 0.1, s.kind === 'box' ? 10 : 1)}
          {angle}
          {weight}
          {burns}
        </>
      );
    case 'slope':
      return (
        <>
          {coat}
          {slippery}
          {s.kind === 'poly' && (
            <button type="button" className="btn field" onClick={() => set({ shape: { ...s, points: s.points.map(([x, y]) => [-x, y]) } }, 'flip')}>
              Face the other way
            </button>
          )}
          {size('Width', 'w', 0.4, 9)}
          {size('Height', 'h', 0.3, 9)}
          {angle}
          {burns}
        </>
      );
    case 'seesaw': {
      const limit = p.pivotLimit ?? 90;
      return (
        <>
          {lips}
          {size('Length', 'w', 1, 10)}
          <Slider label="Tips up to" value={limit} min={3} max={90} step={1} show={deg} onChange={(v) => onChange((q) => patch(q, { pivotLimit: v, angle: Math.min(v, Math.max(-v, q.angle ?? 0)) || undefined }), 'limit')} />
          <Slider label="Starts at" value={p.angle ?? 0} min={-limit} max={limit} step={1} show={deg} onChange={(a) => set({ angle: a || undefined }, 'angle')} />
          {weight}
          {burns}
        </>
      );
    }
    case 'fan':
      return (
        <>
          <Slider
            label="Strength"
            value={p.wind!.push}
            min={3}
            max={30}
            step={1}
            show={(v) => (v > gravity ? `${v}, lifts a hen` : `${v}`)}
            onChange={(push) => set({ wind: { ...p.wind!, push } }, 'push')}
          />
          <Slider label="Reaches" value={p.wind!.reach} min={1} max={14} step={0.5} show={m} onChange={(reach) => set({ wind: { ...p.wind!, reach } }, 'reach')} />
          <NeedsPower p={p} set={set} />
          {size('Size', 'h', 0.6, 3)}
          {angle}
        </>
      );
    case 'trampoline':
      return (
        <>
          <Slider label="Bounces to" value={p.spring!} min={0.5} max={12} step={0.5} show={m} onChange={(spring) => set({ spring }, 'spring')} />
          {size('Width', 'w', 0.6, 6)}
          {angle}
        </>
      );
    case 'sling':
      return <SlingFields p={p} gravity={gravity} onChange={onChange} />;
    case 'mill':
      return s.kind === 'mill' ? <MillFields p={p} s={s} onChange={onChange} /> : null;
    case 'oneway':
      return <OnewayFields p={p} onChange={onChange} />;
    case 'turnstile':
      return <TurnstileFields p={p} onChange={onChange} />;
    case 'tractor':
      return <TractorFields p={p} onChange={onChange} />;
    case 'rocket':
      return (
        <>
          <RocketFields p={p} gravity={gravity} onChange={onChange} />
          {weight}
        </>
      );
    case 'rod':
      return (
        <>
          <p className="field-note">For levels with a thunderstorm. It takes any strike without harm, as long as it is the highest thing on the board.</p>
          {size('Height', 'h', 0.5, 12)}
          {angle}
        </>
      );
    case 'mushroom':
      return (
        <>
          <MushroomFields p={p} onChange={onChange} />
          {size('Width', 'w', 0.4, 6)}
          {size('Height', 'h', 0.4, 6)}
          {angle}
        </>
      );
    case 'snips':
      return <SnipsFields p={p} onChange={onChange} />;
    case 'goat':
      return <GoatFields p={p} gravity={gravity} onChange={onChange} />;
    case 'crow':
      return <CrowFields p={p} onChange={onChange} />;
    case 'hive':
      return <HiveFields p={p} onChange={onChange} />;
    case 'bell':
      return <BellFields p={p} onChange={onChange} />;
    case 'dyer':
      return <DyerFields p={p} onChange={onChange} />;
    case 'cannon':
      return <CannonFields p={p} gravity={gravity} onChange={onChange} />;
    case 'geyser':
      return <GeyserFields p={p} gravity={gravity} onChange={onChange} />;
    case 'wand':
      return <WandFields p={p} onChange={onChange} />;
    case 'mole':
      return <MoleFields p={p} gravity={gravity} onChange={onChange} />;
    case 'pig':
      return <PigFields p={p} onChange={onChange} />;
    case 'dog':
      return <DogFields p={p} onChange={onChange} />;
    case 'sleeper':
      return <SleeperFields p={p} onChange={onChange} />;
    case 'sheep':
      return <SheepFields p={p} onChange={onChange} />;
    case 'vine':
      return <VineFields p={p} onChange={onChange} />;
    case 'can':
      return <CanFields p={p} onChange={onChange} />;
    case 'scale':
      return <ScaleFields p={p} onChange={onChange} />;
    case 'spotlight':
      return <SpotlightFields p={p} onChange={onChange} />;
    case 'bud':
      return <BudFields p={p} onChange={onChange} />;
    case 'cable':
      return <CableFields p={p} onChange={onChange} />;
    case 'gondola':
      return (
        <>
          <GondolaFields p={p} onChange={onChange} />
          {weight}
        </>
      );
    case 'airship':
      return (
        <>
          <AirshipFields p={p} onChange={onChange} />
          {weight}
        </>
      );
    case 'whirl':
      return <WhirlFields p={p} onChange={onChange} />;
    case 'key':
    case 'door':
    case 'cage':
      return (
        <>
          <KeyFields p={p} onChange={onChange} />
          {weight}
        </>
      );
    case 'firefly':
      return <FireflyFields p={p} onChange={onChange} />;
    case 'bloom':
      return <BloomFields p={p} onChange={onChange} />;
    case 'jelly':
      return (
        <>
          <JellyFields p={p} onChange={onChange} />
          {weight}
        </>
      );
    case 'walker':
      return (
        <>
          <WalkFields p={p} onChange={onChange} />
          {round}
          {weight}
        </>
      );
    case 'bellows':
      return <BellowsFields p={p} gravity={gravity} onChange={onChange} />;
    case 'inkdrop':
      return <InkDropFields p={p} onChange={onChange} />;
    case 'rooster':
      return (
        <>
          <RivalFields p={p} level={level} onChange={onChange} />
          {round}
          {weight}
        </>
      );
    case 'scarecrow':
      return <ScarecrowPieceFields p={p} onChange={onChange} />;
    case 'lever':
      return (
        <>
          <LeverFields p={p} level={level} onChange={onChange} />
          {angle}
        </>
      );
    case 'yoked':
      return (
        <>
          {round}
          {weight}
          {loose}
        </>
      );
    case 'planet': {
      const { pull, reach } = p.planet!;
      const word = (v: number) => (v < 8 ? 'gentle' : v < 13 ? 'as on the farm' : v < 24 ? 'strong' : 'very strong');
      return (
        <>
          <p className="field-note">Inside the ring everything falls towards the planet. Where two rings overlap, the nearer planet wins.</p>
          <Slider label="Pull" value={pull} min={NUM.planetPull.min} max={NUM.planetPull.max} step={1} show={(v) => `${v}, ${word(v)}`} onChange={(v) => set({ planet: { reach, pull: v } }, 'pull')} />
          <Slider label="Ring" value={ringOf(p)} min={NUM.planetReach.min} max={NUM.planetReach.max} step={0.1} show={(v) => `${m(v)} from the middle`} onChange={(v) => set({ planet: { reach: Math.max(v, ringOf({ ...p, planet: { reach: 0, pull } })), pull } }, 'reach')} />
          <Slider label="Size" value={w / 2} min={NUM.planetR.min} max={NUM.planetR.max} step={0.05} show={(v) => m(v * 2)} onChange={(r) => onChange((q) => resize(q, { w: r * 2 }), 'w')} />
          <p className="field-note">A fox who paces walks right round it, if you stand him on it. Pigs, sheep, dogs and lifts take no notice of it.</p>
        </>
      );
    }
    case 'fox': {
      const paces = Boolean(p.patrol);
      return (
        <>
          <Choice
            label="He"
            options={[
              { value: false, label: 'Stands still' },
              { value: true, label: 'Paces' },
            ]}
            value={paces}
            onChange={(on) =>
              set(
                on
                  ? { fixed: undefined, faces: undefined, patrol: { to: p.x > 5 ? Math.max(w / 2, p.x - 3) : Math.min(10 - w / 2, p.x + 3) } }
                  : { fixed: true, patrol: undefined, cunning: undefined, faces: p.patrol!.to < p.x ? 'left' : undefined },
                'patrol',
              )
            }
          />
          {paces ? (
            <Slider label="Speed" value={p.patrol!.speed ?? 1.2} min={0.4} max={3} step={0.2} show={(v) => `${Number(v.toFixed(1))} m/s`} onChange={(speed) => set({ patrol: { ...p.patrol!, speed } }, 'speed')} />
          ) : (
            <Choice
              label="Faces"
              options={[
                { value: 'left', label: 'Left' },
                { value: 'right', label: 'Right' },
              ]}
              value={p.faces ?? 'right'}
              onChange={(f) => set({ faces: f === 'left' ? 'left' : undefined }, 'faces')}
            />
          )}
          <Slider label="Size" value={w} min={0.8} max={3} step={0.1} show={m} onChange={(v) => onChange((q) => resize(q, { w: v }), 'w')} />
          <FoxFields p={p} set={set} />
        </>
      );
    }
  }
}
