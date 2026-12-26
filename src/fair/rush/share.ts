import { dateText } from '../../game/daily/calendar';
import { ADDRESS } from '../../share/words';
import { parOf } from './draw';
import { bossesText, medalOf, scoreOf, slipsOf, slipsText, timeText, totalOf, type Run } from './run';

/** A square for each boss: beaten at the first go, after one slip, or after more. */
const SIGNS = ['\u{1F7E9}', '\u{1F7E8}', '\u{1F7E5}'];
/** So many to a line, which fits a narrow phone. */
const ROW = 10;

/** "5 bosses of 26 December" or "all 12 bosses I have beaten" */
const whichText = ({ day, bosses }: Run): string =>
  day === null ? `all ${bossesText(bosses.length)} I have beaten` : `${bossesText(bosses.length)} of ${dateText(day)}`;

/** A finished run as a message to a friend, with a sign for each boss. */
export function runText(run: Run): string {
  const medal = medalOf(scoreOf(run, parOf(run.bosses)));
  const signs = run.slips.map((n) => SIGNS[Math.min(n, SIGNS.length - 1)]);
  const rows = Array.from({ length: Math.ceil(signs.length / ROW) }, (_, i) => signs.slice(i * ROW, (i + 1) * ROW).join(''));
  return `Boss rush, ${whichText(run)}: ${timeText(totalOf(run)).replace('\u00a0', ' ')}${medal ? `, ${medal} medal` : ''}.\n${rows.join('\n')} ${slipsText(slipsOf(run))}\nChicken Scratch, https://${ADDRESS}/`;
}
