import { dateText } from '../../game/daily/calendar';
import { ADDRESS } from '../../share/words';
import { fateOf, livesText, pointsOf, scoreOf, type Run } from './run';

const SIGNS = { passed: '\u2705', failed: '\u274C', unseen: '\u2B1C' };

/** "42% of the ink and 2 lives left" */
export function leftText(run: Run): string {
  const { ink, lives } = scoreOf(run);
  return `${ink}% of the ink and ${livesText(lives)} left`;
}

/** A run as a message to a friend, with a sign for each level. */
export function runText(run: Run): string {
  const which = run.day === null ? '' : `, the five of ${dateText(run.day)}`;
  const signs = run.levels.map((_, i) => SIGNS[fateOf(run, i)]).join('');
  return `Gauntlet${which}: ${pointsOf(scoreOf(run))} points.\n${signs} ${leftText(run)}\nChicken Scratch, https://${ADDRESS}/`;
}
