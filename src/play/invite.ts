/** Friends asking for a game of three in a row. */
import { act, S } from '../core/store';
import { onPlay } from '../net/session';
import { toast } from '../sim/game';
const live = new Set<string>(); let asked: { id: string; t: number } | null = null;
export const playing = (id: string) => { live.add(id); return () => { live.delete(id); }; };
export const invitedBy = () => (asked && performance.now() - asked.t < 180000 ? asked.id : null);
export const answered = () => { asked = null; };
export const watchInvites = () => onPlay((from, game, d) => { if (game !== 'ttt' || live.has(from) || !(d as { hi?: boolean })?.hi || !S().g || (asked?.id === from && performance.now() - asked.t < 5000)) return; asked = { id: from, t: performance.now() }; const n = S().room?.players.find(p => p.id === from)?.name ?? 'A friend'; act(g => toast(g, `${n} wants to play three in a row. Open Games on your laptop.`, 'info')); });
