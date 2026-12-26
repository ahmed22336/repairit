import { sfx } from '../core/audio';
import { act, S } from '../core/store';
import { DEVICES } from '../sim/devices';
import { leaveDrop, takeDrop } from '../sim/extras';
import { fmtAbs, money, toast } from '../sim/game';
import { engine } from '../world/engine';
import { Btn, close, Empty, useG, Win } from './kit';
/** Devices that were left overnight, each with the owner's note. */
export function LockersPanel() {
  const g = useG(), list = (g.drops ?? []).map(d => ({ d, o: g.orders.find(o => o.id === d.order) })).filter(x => x.o?.status === 'offered'), out = g.orders.filter(o => o.locker && o.status === 'accepted'), take = (id: string) => { const e = act(x => takeDrop(x, id)); if (e) { sfx('bad'); act(x => toast(x, e, 'bad')); return; } engine?.carry(id); sfx('drawer'); close(); };
  return <Win side title="Lockers" sub="Customers who work during the day leave devices here at night. The price on the note is fixed, and they pay by phone."><div className="stack">
    {list.map(({ d, o }) => <article className="note" key={d.order}><header><b>Locker {d.box + 1}</b><span className="mono">{money(o!.quote)}</span></header><h3>{o!.device.model}</h3><p>{o!.symptom.join(' ')}</p><small>{DEVICES[o!.device.def].name} from {g.customers[o!.customer]?.name}, back by {fmtAbs(o!.deadline)}</small><div className="row"><Btn kind="primary" onClick={() => take(d.order)}>Take it</Btn><Btn onClick={() => act(x => leaveDrop(x, d.order))}>Leave it</Btn></div></article>)}
    {!list.length && <Empty>{g.stats.repairs ? 'Nothing new. Look again tomorrow morning.' : 'Devices arrive here at night, once you have finished your first repair.'}</Empty>}
    {out.length > 0 && <><h3>In your workshop</h3>{out.map(o => <div className="item" key={o.id}><div><b>{o.device.model}</b><small>{o.device.tested?.pass ? 'Repaired. Carry it here to return it.' : `Not finished, due ${fmtAbs(o.deadline)}`}</small></div>{o.place !== 'carried' && o.place !== 'bench' && <Btn className="small" onClick={() => { engine?.carry(o.id); S().open(null); }}>Pick up</Btn>}</div>)}</>}
  </div></Win>;
}
