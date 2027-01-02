import { cap } from '../../editor/goals';
import { NUM, TEXT } from '../../editor/limits';
import { suggestPar } from '../../editor/ops';
import type { Solve } from '../../editor/store';
import { GLIDE } from '../../game/glider';
import { INK_IDS } from '../../game/inks';
import type { InkChoice, InkId, LevelDef, Season } from '../../game/types';
import { LAG } from '../../game/echo';
import { LASTS } from '../../game/vanish';
import { DRY } from '../../game/clay';
import { MAX_ROPE } from '../../game/rope';
import { MOST as SPROUT_MOST, TIMES as SPROUT_TIMES } from '../../game/sprout';
import { TuneFields } from './BellFields';
import { Check, Choice, Slider, TextField, m } from './fields';
import { seconds } from './GoalPanel';
import { DayNightFields } from './DayNightFields';
import { FogFields } from './FogFields';
import { KnifeFields } from './KnifeFields';
import { HopFields } from './HopFields';
import { SwapFields } from './SwapFields';
import { FrostFields } from './FrostFields';
import { ScarecrowFields } from './ScarecrowFields';
import { RewindFields } from './RewindFields';
import { GustFields } from './GustFields';
import { CloneFields } from './CloneFields';
import { FlipFields } from './LeverFields';
import { PenFields } from './PenFields';
import { PanelFields } from './PanelFields';
import { StampFields } from './StampFields';
import { StormFields } from './StormFields';
import { WhistleFields } from './WhistleFields';

interface Props {
  level: LevelDef;
  /** The author's own run, if they have solved the level as it is now. */
  solved: Solve | null;
  onChange: (level: LevelDef, tag?: string) => void;
}

const INKS = INK_IDS.map((ink) => ({ value: ink, label: cap(ink) }));
const SEASONS: Array<{ value: Season | 'any'; label: string }> = [
  { value: 'any', label: 'Any day' },
  { value: 'spring', label: 'Spring' },
  { value: 'summer', label: 'Summer' },
  { value: 'autumn', label: 'Autumn' },
  { value: 'winter', label: 'Winter' },
];
const COUNTS = [0, 1, 2, 3, 4].map((n) => ({ value: n, label: n === 0 ? 'None' : String(n) }));

const shapes = (n: number) => `${n} ${n === 1 ? 'shape' : 'shapes'}`;
/** How a run went, in words. Where nothing is drawn, it is about the star that hangs there instead (see thirdStar.ts), if there is one. */
export const runText = ({ placing }: LevelDef, { shapes: n, time }: { shapes: number; time: number }): string =>
  [placing ? placing.star && (n ? 'without the star' : 'star touched') : shapes(n), seconds(time)].filter(Boolean).join(', ');

function setInks(level: LevelDef, inks: InkChoice[]): LevelDef {
  const { ink: _ink, inks: _inks, ...rest } = level;
  // The order is the order of the buttons: the first is what the player starts with.
  const picked = INK_IDS.filter((i) => inks.includes(i));
  if (picked.length > 1) return { ...rest, inks: picked };
  return picked[0] === undefined || picked[0] === 'normal' ? rest : { ...rest, ink: picked[0] as InkId };
}

/** Everything about the level that isn't on the board. */
export function LevelPanel({ level, solved, onChange }: Props) {
  const inks: InkChoice[] = level.inks ?? [level.ink ?? 'normal'];
  const best = solved && suggestPar(solved);
  const useBest = best && (best.time !== level.par.time || (!level.placing && best.shapes !== level.par.shapes)) ? best : null;
  return (
    <div className="panel-body">
      <TextField label="Name" value={level.title} max={TEXT.title} placeholder="Give it a name" onChange={(title) => onChange({ ...level, title }, 'title')} />
      <TextField label="Hint" value={level.hint} max={TEXT.hint} lines={2} placeholder="A nudge for anyone who gets stuck" onChange={(hint) => onChange({ ...level, hint }, 'hint')} />
      <Check
        label="On the moon"
        on={Boolean(level.moon)}
        onChange={(on) => {
          const { moon: _, season: _s, ...rest } = level;
          onChange(on ? { ...rest, moon: true } : rest);
        }}
      />
      <p className="field-note">
        {level.moon
          ? 'Everything weighs a quarter and falls half as fast. Shots go four times as far, and fans and magnets lift four times as much.'
          : 'Everything falls slowly there, and a push goes a long way.'}
      </p>
      {!level.moon && (
        <>
          <Choice
            label="Season"
            options={SEASONS}
            value={level.season ?? 'any'}
            onChange={(season) => {
              const { season: _, ...rest } = level;
              onChange(season === 'any' ? rest : { ...rest, season });
            }}
          />
          <p className="field-note">The scenery and the weather. It makes no difference to play.</p>
        </>
      )}

      <TuneFields level={level} onChange={onChange} />

      <h2 className="panel-title">Drawing</h2>
      {level.placing && <p className="field-note">Nothing is drawn here: the player puts a piece where it should start instead. Take “Where to start” off the board to change that. You can still add lines that are drawn already.</p>}
      {!level.placing && <>
      <Choice
        label="Ink"
        options={INKS}
        value={inks}
        onChange={(ink) => {
          const next = inks.includes(ink) ? inks.filter((i) => i !== ink) : [...inks, ink];
          onChange(setInks(level, next));
        }}
      />
      <p className="field-note">{inks.length > 1 ? 'The player picks one for each shape.' : 'Switch on more than one to let the player choose.'}</p>
      {inks.includes('vanish') && <p className="field-note">Vanishing ink is as solid as plain ink, and gone {LASTS} seconds after it was drawn{level.pins ? ' or let go' : ''}.</p>}
      {inks.includes('echo') && <p className="field-note">What is drawn with echo ink comes a second time, in the same place, {LAG} seconds after it was drawn{level.pins ? ' or let go' : ''}. If something is in the way there, it waits for room. It costs no ink and doesn’t count as a shape.</p>}
      {inks.includes('copper') && <p className="field-note">Copper ink carries power from a battery to light bulbs, and to anything set to need power. Metal does so too.</p>}
      {inks.includes('glider') && <p className="field-note">A line in glider ink sails the way it is drawn: {GLIDE} metres across for every metre down, and less with something on it. Bumping into a wall turns it round. Dots, and what is curled up or steep, just drop.</p>}
      {inks.includes('elastic') && <p className="field-note">Elastic wants to be half as long as it is drawn, and stretches to twice that. Its ends hold on to what they touch, or else to each other.</p>}
      {inks.includes('sprout') && <p className="field-note">A line in growing ink keeps growing the way it is drawn, by {SPROUT_TIMES} times its length and {SPROUT_MOST} metres at most, until something is in its way. It hangs in the air while it grows, and then falls. What grows costs no ink.</p>}
      {inks.includes('portal') && <p className="field-note">Lines in portal ink are straight, hang where they are drawn and go in pairs: what crosses the one comes out of the other, just as fast, if it is no longer than either of them. A level without any other ink starts once the first pair is complete. With lines there from the start, the first the player draws can be the partner of one of those.</p>}
      {inks.includes('clay') && <p className="field-note">A line in clay ink is soft for {DRY} seconds{level.pins ? ' after the player lets go' : ''}: it sags under its own weight and whatever lies on it. Then it is hard, in the shape it has by then. Fire bakes it at once, and water keeps it soft. It can be {MAX_ROPE} metres long.</p>}
      {inks.includes('motor') && <p className="field-note">What is drawn in motor ink turns about its own middle, half a turn a second, for as long as the level runs: the way a loop is drawn, and clockwise for a line from left to right. It is as strong as two hens at its tip.</p>}
      <StampFields level={level} ink={inks[0]} onChange={onChange} />
      {!level.stamps && (
        <Check
          label="Limited ink"
          on={level.inkLimit !== undefined}
          onChange={(on) => {
            const { inkLimit: _, ...rest } = level;
            onChange(on ? { ...rest, inkLimit: 10 } : rest);
          }}
        />
      )}
      {level.pieces.some((p) => p.inkDrop) && <p className="field-note">The ink drops on the board need this. Without it, they go.</p>}
      {level.inkLimit !== undefined && (
        <Slider label="Enough for" value={level.inkLimit} min={1} max={40} step={0.5} show={(v) => `${v} m of line`} onChange={(inkLimit) => onChange({ ...level, inkLimit }, 'inkLimit')} />
      )}
      <Choice
        label="Pins"
        options={COUNTS}
        value={level.pins ?? 0}
        onChange={(n) => {
          const { pins: _, erasers: _e, ...rest } = level;
          onChange(n ? { ...rest, pins: n } : rest);
        }}
      />
      {level.pins !== undefined && <p className="field-note">Everything waits until the player presses “Let go”.</p>}
      </>}
      <Choice
        label="Rubbing out"
        options={COUNTS}
        value={level.erasers ?? 0}
        onChange={(n) => {
          const { erasers: _, pins: _p, ...rest } = level;
          onChange(n ? { ...rest, erasers: n } : rest);
        }}
      />
      <p className="field-note">
        {level.erasers === undefined
          ? 'How many drawn shapes the player may rub out again. A level has pins or an eraser, not both.'
          : 'Tapping a drawn shape rubs it out, but it still counts as a shape. This takes the place of pins.'}
      </p>
      <KnifeFields level={level} onChange={onChange} />
      <WhistleFields level={level} onChange={onChange} />
      <HopFields level={level} onChange={onChange} />
      <SwapFields level={level} onChange={onChange} />
      <FrostFields level={level} onChange={onChange} />
      <ScarecrowFields level={level} onChange={onChange} />
      <RewindFields level={level} onChange={onChange} />
      <GustFields level={level} onChange={onChange} />
      <FlipFields level={level} onChange={onChange} />
      <CloneFields level={level} onChange={onChange} />
      <PenFields level={level} onChange={onChange} />
      <PanelFields level={level} onChange={onChange} />
      <Check
        label="Mirror"
        on={Boolean(level.mirror)}
        onChange={(on) => {
          const { mirror: _, ...rest } = level;
          onChange(on ? { ...rest, mirror: true } : rest);
        }}
      />
      <p className="field-note">
        {level.mirror
          ? 'What the player draws on one side appears on the other as well, and counts once. Lines stop at the mirror. Chicken wire only keeps out the pen: behind it a reflection can still appear.'
          : 'Whatever is drawn appears on the other half too, the other way round.'}
      </p>
      <Check
        label="At night"
        on={Boolean(level.dark)}
        onChange={(on) => {
          // It can't be night for good and take turns with the day.
          const { dark: _, daynight: __, ...rest } = level;
          onChange(on ? { ...rest, dark: true } : rest);
        }}
      />
      <p className="field-note">
        {level.dark
          ? 'Only lanterns, fires and light bulbs that are on give light. The rest shows as outlines, and foxes who pace keep out of the light. It gets properly dark when you try it.'
          : 'It gets dark, so that lanterns, light bulbs and fires matter.'}
      </p>
      <Check
        label="High water"
        on={level.flood !== undefined}
        onChange={(on) => {
          const { flood: _, ...rest } = level;
          onChange(on ? { ...rest, flood: { to: 5, speed: 0.3, after: 3 } } : rest);
        }}
      />
      {level.flood && (
        <>
          <Slider label="Comes up to" value={level.flood.to} min={NUM.floodTo.min} max={13} step={0.25} show={m} onChange={(to) => onChange({ ...level, flood: { ...level.flood!, to } }, 'floodTo')} />
          <Slider label="How fast" value={level.flood.speed} min={NUM.floodSpeed.min} max={1.5} step={0.05} show={(v) => `${m(v)} a second`} onChange={(speed) => onChange({ ...level, flood: { ...level.flood!, speed } }, 'floodSpeed')} />
          <Slider label="Starts after" value={level.flood.after ?? 0} min={NUM.floodAfter.min} max={20} step={0.5} show={seconds} onChange={(after) => onChange({ ...level, flood: { ...level.flood!, after } }, 'floodAfter')} />
        </>
      )}
      <p className="field-note">
        {level.flood
          ? 'The wavy line on the board is where the water stops. Boats float up with it. A hen, a chick or an egg that goes under for two seconds ends the attempt, and foxes run off.'
          : 'Water that comes up from the floor, all across the board.'}
      </p>
      <Check
        label="Thunderstorm"
        on={level.storm !== undefined}
        onChange={(on) => {
          const { storm: _, ...rest } = level;
          onChange(on ? { ...rest, storm: { every: 5 } } : rest);
        }}
      />
      {level.storm && <StormFields storm={level.storm} onChange={(storm, tag) => onChange({ ...level, storm }, tag)} />}
      <p className="field-note">
        {level.storm
          ? 'The spark on the board shows what is highest. Hay, planks that can burn and drawn lines catch fire, rockets are lit, ice, snowballs, crates and glass are gone, and foxes and crows run off. A hen, a chick or an egg that is struck ends the attempt. Everything else shrugs it off.'
          : 'Every few seconds lightning strikes whatever is highest.'}
      </p>
      <Check
        label="Day and night"
        on={level.daynight !== undefined}
        onChange={(on) => {
          const { daynight: _, dark: __, ...rest } = level;
          onChange(on ? { ...rest, daynight: { day: 6, night: 6 } } : rest);
        }}
      />
      {level.daynight && <DayNightFields daynight={level.daynight} onChange={(daynight, tag) => onChange({ ...level, daynight }, tag)} />}
      <p className="field-note">
        {level.daynight
          ? 'Fireflies glow by night and light whatever can burn. Flowers hold things up at the time of day they open for. Foxes sleep by day, and are only in the way then. The clock starts with the first shape.'
          : 'The sun goes down and comes up again. Fireflies, flowers and foxes go by it.'}
      </p>
      {!level.placing && <FogFields level={level} onChange={onChange} />}
      <Check
        label="Tipping the board"
        on={level.tilt !== undefined}
        onChange={(on) => {
          const { tilt: _, ...rest } = level;
          onChange(on ? { ...rest, tilt: 20 } : rest);
        }}
      />
      {level.tilt !== undefined && <Slider label="How far" value={level.tilt} min={NUM.tip.min} max={NUM.tip.max} step={1} show={(v) => `${v}° to either side`} onChange={(tilt) => onChange({ ...level, tilt }, 'tilt')} />}
      <p className="field-note">
        {level.tilt
          ? 'The player holds a button, an arrow key or the phone to tip it, and everything rolls that way. The bell hangs in the top left corner. Water stays level with the board. The first shape still sets things going.'
          : 'The player can tip everything to the left or the right.'}
      </p>
      <TextField label="Opening note" value={level.intro ?? ''} max={TEXT.intro} placeholder="Shown on the board before the first shape" onChange={(intro) => onChange({ ...level, intro }, 'intro')} />

      <h2 className="panel-title">Stars for</h2>
      <Slider label="Time" value={level.par.time} min={2} max={60} step={1} show={(v) => `${seconds(v)} or less`} onChange={(time) => onChange({ ...level, par: { ...level.par, time } }, 'time')} />
      {!level.placing && <Slider label="Shapes" value={level.par.shapes} min={1} max={10} step={1} show={(v) => `${v} or fewer`} onChange={(n) => onChange({ ...level, par: { ...level.par, shapes: n } }, 'shapes')} />}
      {useBest && (
        <button type="button" className="btn btn-add" onClick={() => onChange({ ...level, par: useBest })}>
          Go by my run: {level.placing ? '' : `${shapes(useBest.shapes)}, `}{seconds(useBest.time)}
        </button>
      )}
    </div>
  );
}
