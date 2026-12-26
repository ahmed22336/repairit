/** Which player sits at this computer. The host and solo players are '', friends get an id from the host. */
export const me = { id: '' };
/** True when a device in somebody's hands or on somebody's bench belongs to this player. */
export const mine = (o: { by?: string }) => (o.by ?? '') === me.id;
