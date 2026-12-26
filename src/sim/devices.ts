import { GEAR } from './gear';
import type { CompDef, CompKind, DeviceDef, FaultDef, NetDef, PartDef, PartShape } from './types';

/* Compact builders keep each device definition readable. Units are centimetres; y is up. */
const P = (id: string, name: string, shape: PartShape, pos: [number, number, number], size: [number, number, number], out: [number, number, number], tool: PartDef['tool'], req: string[], x: Partial<PartDef> = {}): PartDef =>
  ({ id, name, shape, pos, size, out, tool, req, ...x });
const screws = (n: string, pts: [number, number][], y: number, req: string[] = [], r = 0.28, tray: [number, number] = [0, 0]): PartDef[] =>
  pts.map(([x, z], i) => P(`${n}${i + 1}`, `Screw ${i + 1}`, 'screw', [x, y, z], [r, 0.5, r], [tray[0] + i * r * 3.4, 0.3, tray[1]], 'driver', req));
const ids = (n: string, c: number) => Array.from({ length: c }, (_, i) => `${n}${i + 1}`);
const C = (ref: string, name: string, kind: CompKind, sku: string, x: number, z: number, pins: string, fn: string, drives = '', o: Partial<CompDef> = {}): CompDef =>
  ({ id: ref.toLowerCase(), ref, name, kind, sku, x, z, pins: pins.split(' '), fn: fn ? fn.split(',') : [], drives: drives ? drives.split(' ') : [], ...o });
const N = (v: number, r: number, wave?: NetDef['wave']): NetDef => ({ v, r, wave });
const sq = (f: number, amp: number) => ({ type: 'square' as const, f, amp });
const sin = (f: number, amp: number) => ({ type: 'sine' as const, f, amp });
const dat = (f: number, amp: number) => ({ type: 'data' as const, f, amp });
const noise = (amp: number) => ({ type: 'noise' as const, f: 90, amp });
const F = (id: string, name: string, type: FaultDef['type'], diff: number, at: string, symptoms: string[], fn: string, hint: string, learn: string, x: Partial<FaultDef> = {}): FaultDef => ({
  id, name, type, diff, symptoms, fn: fn.split(','), hint, learn: learn.split(','),
  ...(type === 'module' || type === 'loose' ? { part: at } : type === 'firmware' || type === 'calibration' || type === 'trace' ? {} : { comp: at }), ...x,
});

const controller: DeviceDef = {
  id: 'controller', name: 'Game controller', models: ['DualWave 5', 'DualWave 5 Edge', 'PadPro X'], value: 70, labor: 28, cam: 24, unlock: '', volts: 3.8, amps: 0.18,
  boardSku: 'board-controller', boardReq: ['cover', 'batt', 'pcb'], scale: 1, usb: true, accent: '#dfe3e6',
  board: { w: 13.2, d: 6.6, color: '#0f4a33' },
  parts: [
    ...screws('s', [[-5.6, -1.4], [5.6, -1.4], [-4.9, 2.6], [4.9, 2.6]], 3.0, [], 0.3, [-12, 7]),
    P('cover', 'Rear cover', 'padShell', [0, 2.0, 0], [16, 1.8, 10], [-17, 1, -3], 'spudger', ids('s', 4), { color: '#dfe3e6', ghost: true }),
    P('battplug', 'Battery connector', 'cable', [2.6, 1.7, -1.2], [1.2, 0.5, 0.8], [3.6, 2.2, -4.8], 'hand', ['cover'], { fn: ['Power'], color: '#e7e2d2' }),
    P('batt', 'Li-ion battery', 'battery', [0, 1.75, 0.6], [5, 0.8, 3.2], [13.5, 0.5, -4], 'hand', ['battplug'], { sku: 'batt-small', fn: ['Power'], color: '#3b4a57' }),
    P('ribbon', 'Touchpad ribbon', 'cable', [-3.0, 1.6, -2.3], [1.6, 0.18, 1.2], [-3.6, 1.9, -5.4], 'spudger', ['cover'], { fn: ['Touchpad'], color: '#c9762f' }),
    ...screws('p', [[-5.75, 0.62], [5.75, 0.62]], 1.5, ['batt'], 0.24, [-12, 8.6]),
    P('pcb', 'Main board', 'pcb', [0, 1.1, 0], [13.2, 0.16, 6.6], [0, 1.4, 11.6], 'hand', ['p1', 'p2', 'ribbon', 'batt']),
    P('shell', 'Front shell', 'padShell', [0, 0.6, 0], [16, 1.4, 10], [0, 0, 0], 'hand', ['__never'], { color: '#cfd4d8' }),
  ],
  nets: { GND: N(0, 0), VBUS: N(5, 48000), VBAT: N(3.8, 21000), V3V3: N(3.3, 5200), LX: N(1.65, 5000), LY: N(1.65, 5000), RX: N(1.65, 5000), RY: N(1.65, 5000), BTN: N(3.3, 10000), DP: N(0.6, 15000, dat(12000, 3)), RMB: N(1.9, 900, sq(20000, 3.8)), XO: N(1.2, 900000, sin(24000000, 1.1)) },
  comps: [
    C('J1', 'USB-C port', 'usb', 'usb-c', 0, -2.72, 'VBUS GND DP DP GND VBUS', 'USB charging', 'VBUS DP'),
    C('U1', 'Charger IC', 'ic8', 'ic-charger', -1.75, -1.35, 'VBUS VBUS GND GND VBAT VBAT GND DP', 'USB charging', ''),
    C('U2', 'Power regulator', 'ic8', 'ic-reg', 1.6, -1.35, 'VBAT VBAT GND GND V3V3 V3V3 GND VBAT', 'Power', 'V3V3'),
    C('C5', 'Decoupling capacitor', 'cap', 'cap-ceramic', 1.75, -0.2, 'V3V3 GND', 'Power'),
    C('U3', 'Main microcontroller', 'qfn', 'ic-mcu', 0, 0.35, 'V3V3 GND LX LY RX RY BTN XO', 'Buttons,Wireless', 'BTN'),
    C('LS', 'Left analog stick module', 'stick', 'stick-module', -3.9, 1.2, 'V3V3 LX LY GND BTN GND', 'Left stick', 'LX LY'),
    C('RS', 'Right analog stick module', 'stick', 'stick-module', 3.9, 1.2, 'V3V3 RX RY GND BTN GND', 'Right stick', 'RX RY'),
    C('Y1', '24 MHz crystal', 'xtal', 'xtal', -0.2, 1.75, 'XO GND', 'Wireless,Buttons', 'XO'),
    C('Q1', 'Rumble driver', 'mosfet', 'mosfet', -1.95, 0.15, 'RMB GND VBAT', 'Rumble', 'RMB'),
    C('SW1', 'Options button', 'switch', 'tact-switch', 1.7, 1.9, 'BTN BTN GND GND', 'Buttons'),
  ],
  fns: ['Power', 'USB charging', 'Left stick', 'Right stick', 'Buttons', 'Touchpad', 'Rumble', 'Wireless'],
  faults: [
    F('drift-l', 'Worn left stick potentiometer', 'component', 1, 'ls', ['My character keeps walking left on its own.', 'The left stick drifts even when I am not touching it.'], 'Left stick', 'Compare the LX wiper voltage with the healthy RX wiper. A centred stick should rest at half the supply.', 'potentiometer,adc', { nets: { LX: { v: 2.21, r: 3100, wave: noise(0.22) } }, look: 'worn', visual: 'Metal-filled wear track visible on the potentiometer sensor strip.', log: 'STICK_L center offset X:+34% (limit 5%)' }),
    F('drift-r', 'Worn right stick potentiometer', 'component', 1, 'rs', ['The camera slowly spins to the right.', 'My aim keeps creeping sideways.'], 'Right stick', 'Measure RX against ground while the pad is at rest, then compare LX.', 'potentiometer,adc', { nets: { RX: { v: 1.12, r: 2500, wave: noise(0.18) } }, look: 'worn', visual: 'The potentiometer track is scored and dusty.', log: 'STICK_R center offset X:-32% (limit 5%)' }),
    F('uncal', 'Lost stick calibration', 'calibration', 2, '', ['The stick started drifting right after a failed update.', 'It drifts, but it feels perfectly fine to move.'], 'Left stick', 'The wiper voltage is healthy, so the hardware is fine. Look at the calibration data on the computer.', 'adc,firmware', { log: 'CALIBRATION checksum mismatch: factory offsets missing' }),
    F('cold-ls', 'Cracked joint on left stick', 'joint', 2, 'ls', ['The left stick cuts out when I push it hard.', 'I dropped it and now the left stick only works sometimes.'], 'Left stick', 'Look closely at the stick pins under the microscope for ring cracks.', 'cold-joint,continuity', { nets: { LX: { v: 0.4, wave: noise(0.9) } }, look: 'crack', visual: 'Ring crack around the left stick wiper pin.', log: 'STICK_L intermittent: sample dropout' }),
    F('usb', 'Broken USB-C port', 'component', 2, 'j1', ['It does not charge unless I hold the cable at an angle.', 'The charging port is loose and nothing happens when I plug it in.'], 'USB charging', 'With USB power applied, VBUS should read 5 V at the port and the charger IC.', 'usb-power,continuity', { nets: { VBUS: { v: 0 }, DP: { v: 0, wave: { type: 'dc', f: 0, amp: 0 } } }, look: 'crack', visual: 'Centre tongue of the USB-C port is snapped.', log: 'USB: no VBUS detected' }),
    F('cshort', 'Shorted capacitor on 3V3', 'component', 3, 'c5', ['Completely dead. No lights at all.', 'It got warm and then never turned on again.'], 'Power,Wireless,Buttons', 'A rail that reads close to zero ohms to ground is shorted. Find what sits on that rail.', 'short-circuit,decoupling', { nets: { V3V3: { v: 0.05, r: 0.8 } }, amps: 2.6, look: 'burn', visual: 'C5 has a hairline crack and a brown halo.', log: 'No response from device' }),
    F('batt', 'Worn-out battery', 'module', 1, 'batt', ['It dies after ten minutes.', 'It only works while plugged in.'], 'Power', 'Read the battery health in the computer diagnostics, or measure VBAT.', 'battery', { nets: { VBAT: { v: 3.05 } }, look: 'bulge', visual: 'The battery pouch is slightly swollen.', log: 'BATTERY health 21%, cycles 912' }),
    F('corr', 'Corroded options button', 'dirt', 2, 'sw1', ['The options button is stuck after I spilled juice.', 'A menu keeps opening by itself.'], 'Buttons', 'Sticky residue shows up under the microscope. Clean before you replace.', 'corrosion', { nets: { BTN: { v: 1.1, r: 700 } }, look: 'corrosion', visual: 'Sugary residue and green corrosion across the switch contacts.', log: 'BUTTON options held for 86400 s' }),
  ],
};

const phone: DeviceDef = {
  id: 'phone', name: 'Smartphone', models: ['Nova S3', 'Pixelon 9', 'Aria Mini'], value: 420, labor: 55, cam: 24, unlock: 'mobile', volts: 3.8, amps: 0.35,
  boardSku: 'board-phone', boardReq: ['back', 'board'], scale: 0.62, usb: true, accent: '#27313a', board: { w: 6.2, d: 5.4, color: '#123a5c' },
  parts: [
    P('sim', 'SIM tray', 'box', [3.7, 0.5, -3], [0.4, 0.15, 1.6], [9, 0.2, -6], 'hand', [], { color: '#9aa4ab' }),
    P('back', 'Glued back glass', 'glass', [0, 0.95, 0], [7.4, 0.14, 15.4], [-11, 0.2, 0], 'spudger', ['sim'], { color: '#27313a', ghost: true }),
    ...screws('s', [[-2.7, -6.4], [2.7, -6.4], [-2.7, -1.2], [2.7, -1.2]], 0.85, ['back'], 0.17, [7, 5]),
    P('shieldp', 'Board bracket', 'panel', [0, 0.78, -3.9], [6.3, 0.08, 5.3], [9.5, 0.2, 0], 'hand', ids('s', 4), { color: '#8d969c' }),
    P('battplug', 'Battery flex connector', 'cable', [1.4, 0.7, -0.6], [0.9, 0.16, 0.7], [1.4, 1.3, 0.7], 'spudger', ['shieldp'], { fn: ['Power'], color: '#c9762f' }),
    P('dispplug', 'Display flex connector', 'cable', [-1.6, 0.7, -0.6], [1.1, 0.16, 0.7], [-1.6, 1.3, 0.7], 'spudger', ['battplug'], { fn: ['Display', 'Touch'], color: '#c9762f' }),
    P('batt', 'Battery', 'battery', [0, 0.5, 3.0], [5.2, 0.45, 6.6], [11, 0.3, 9], 'spudger', ['battplug'], { sku: 'batt-phone', fn: ['Power'], color: '#20262b' }),
    P('board', 'Logic board', 'pcb', [0, 0.55, -4.0], [6.2, 0.12, 5.4], [0, 0.6, -13], 'hand', ['dispplug', 'battplug']),
    P('screen', 'Display assembly', 'glass', [0, 0.2, 0], [7.5, 0.25, 15.5], [-11, 0.2, 18], 'spudger', ['board', 'batt'], { color: '#0a0c0e', sku: 'screen-phone', fn: ['Display', 'Touch'] }),
  ],
  nets: { GND: N(0, 0), VBUS: N(5, 52000), VBAT: N(3.8, 18000), VDD: N(1.1, 180), V1V8: N(1.8, 6400), BL: N(18, 210000), CC: N(0.6, 5100), I2C: N(1.8, 4700, dat(400, 1.8)), XO: N(0.9, 800000, sin(38400000, 0.9)), SPK: N(0, 8, sin(1000, 2)) },
  comps: [
    C('J3', 'USB-C port', 'usb', 'usb-c', 0, 2.1, 'VBUS GND CC CC GND VBUS', 'Charging', 'VBUS CC'),
    C('U4', 'Charging IC', 'ic8', 'ic-charger', -1.6, 1.0, 'VBUS VBUS GND I2C VBAT VBAT GND CC', 'Charging'),
    C('U1', 'Power management IC', 'qfn', 'ic-reg', 0.4, 0.4, 'VBAT GND V1V8 VDD I2C GND VBAT V1V8', 'Power,Display', 'V1V8 VDD'),
    C('U2', 'System processor', 'qfn', 'ic-mcu', 1.0, -1.2, 'VDD GND V1V8 I2C XO GND SPK VDD', 'Power,Wireless', 'SPK'),
    C('U5', 'Flash storage', 'ic8', 'ic-flash', -1.3, -1.1, 'V1V8 V1V8 GND GND I2C I2C GND V1V8', 'Storage', '', { data: true }),
    C('L1', 'Backlight inductor', 'ind', 'inductor', 2.4, 0.9, 'VBAT BL', 'Display', 'BL'),
    C('C12', 'VDD capacitor', 'cap', 'cap-ceramic', 2.4, -0.1, 'VDD GND', 'Power'),
    C('Y1', '38.4 MHz crystal', 'xtal', 'xtal', -2.4, 0.0, 'XO GND', 'Wireless,Power', 'XO'),
    C('F1', 'Audio filter', 'fuse', 'fuse', -2.4, -1.9, 'SPK I2C', 'Speaker'),
  ],
  fns: ['Power', 'Charging', 'Display', 'Touch', 'Storage', 'Speaker', 'Wireless'],
  faults: [
    F('screen', 'Cracked display', 'module', 1, 'screen', ['I dropped it and the glass is shattered.', 'Half of the screen ignores my finger.'], 'Display,Touch', 'The display assembly is one module. Replace it whole.', 'modules', { look: 'crack', visual: 'Spider-web cracks across the glass.', log: 'TOUCH panel: 41% of nodes dead' }),
    F('batt', 'Degraded battery', 'module', 1, 'batt', ['It shuts down at thirty percent.', 'The battery barely lasts two hours.'], 'Power', 'Check battery health in the diagnostics report.', 'battery', { nets: { VBAT: { v: 3.1 } }, look: 'bulge', visual: 'Battery pouch is swollen.', log: 'BATTERY health 38%, unexpected shutdowns: 14' }),
    F('usb', 'Worn USB-C port', 'component', 2, 'j3', ['The cable falls out and it will not charge.', 'I have to bend the cable to charge it.'], 'Charging', 'No VBUS at the port with USB power applied points at the connector.', 'usb-power', { nets: { VBUS: { v: 0 }, CC: { v: 0 } }, look: 'worn', visual: 'Port contacts are worn flat and packed with lint.', log: 'USB: no VBUS detected' }),
    F('chg', 'Failed charging IC', 'component', 3, 'u4', ['It says charging but the number keeps falling.', 'It gets hot near the bottom and never charges.'], 'Charging', 'VBUS arrives, but does anything come out towards the battery?', 'usb-power,thermal', { nets: { VBUS: { v: 5, r: 90 } }, amps: 0.9, look: 'burn', visual: 'Charging IC package is discoloured.', log: 'CHARGER: fault register 0x4C, input current limited' }),
    F('bl', 'Open backlight inductor', 'component', 3, 'l1', ['The screen is black, but I still hear notifications.'], 'Display', 'If the picture is there but dark, measure the backlight rail BL.', 'inductor', { nets: { BL: { v: 0, r: 9e6 } }, look: 'crack', visual: 'L1 body is chipped, its winding is open.', log: 'BACKLIGHT: boost converter open load' }),
    F('vddshort', 'Shorted VDD capacitor', 'component', 4, 'c12', ['It went into the pool. Now it is completely dead.', 'It just died overnight and will not turn on.'], 'Power,Wireless', 'The core rail VDD naturally has low resistance, but it should not be near zero.', 'short-circuit,decoupling', { nets: { VDD: { v: 0.02, r: 0.4 } }, amps: 3.1, look: 'burn', visual: 'C12 has a scorched end cap.', log: 'No response from device' }),
    F('conn', 'Loose display flex', 'loose', 1, 'dispplug', ['The screen went blank after I dropped it, but the glass is fine.'], 'Display,Touch', 'The glass is intact. Check what connects it to the board.', 'connectors', { visual: 'The display flex sits proud of its socket on one side.', log: 'DISPLAY: panel ID not detected' }),
    F('fwc', 'Boot loop', 'firmware', 2, '', ['It keeps restarting at the logo.'], 'Power', 'Hardware rails are healthy. Read the boot log on the computer.', 'firmware', { log: 'BOOT: system partition verification failed, rebooting' }),
  ],
};

const laptop: DeviceDef = {
  id: 'laptop', name: 'Laptop', models: ['ThinkBook 14', 'Zenith Air', 'Inspira 15'], value: 780, labor: 75, cam: 52, unlock: 'computers', volts: 19, amps: 0.9,
  boardSku: 'board-laptop', boardReq: ['base', 'battplug'], scale: 1.9, usb: true, accent: '#4b555d', board: { w: 24, d: 11, color: '#1a3d5e' },
  parts: [
    ...screws('s', [[-15.5, -10], [0, -10], [15.5, -10], [-15.5, 10], [0, 10], [15.5, 10]], 2.2, [], 0.45, [-14, 19]),
    P('base', 'Bottom cover', 'panel', [0, 1.95, 0], [34, 0.35, 23], [-40, 0.4, 0], 'spudger', ids('s', 6), { color: '#4b555d', ghost: true }),
    P('battplug', 'Battery connector', 'cable', [6, 1.4, 1.8], [2.4, 0.5, 1.2], [6, 2.8, 3.4], 'hand', ['base'], { fn: ['Power', 'Battery'], color: '#e7e2d2' }),
    P('batt', 'Battery pack', 'battery', [0, 1.1, 7.2], [26, 0.9, 6], [0, 0.6, 27], 'hand', ['battplug'], { sku: 'batt-laptop', fn: ['Battery'], color: '#20262b' }),
    P('fan', 'Cooling fan', 'fan', [-13.8, 1.2, -5.5], [5.6, 1, 5.6], [-24, 0.6, -14], 'driver', ['battplug'], { sku: 'fan', fn: ['Cooling'], color: '#2a3036' }),
    P('ssd', 'SSD', 'drive', [14.6, 1.1, 1.6], [2.2, 0.25, 6], [25, 0.4, -4], 'driver', ['battplug'], { sku: 'ssd', fn: ['Storage'], data: true, color: '#1c4a33' }),
    P('ram', 'Memory module', 'drive', [14.6, 1.1, -6], [3, 0.25, 6], [25, 0.4, -13], 'hand', ['battplug'], { sku: 'ram', fn: ['Memory'], color: '#174d2e' }),
    P('kbflex', 'Keyboard flex', 'cable', [-5, 1.3, 1.9], [3.4, 0.16, 1.2], [-5, 2.4, 3.6], 'spudger', ['battplug'], { fn: ['Keyboard'], color: '#c9762f' }),
    P('pcb', 'Motherboard', 'pcb', [1.5, 0.9, -4.6], [24, 0.18, 11], [0, 1, -22], 'driver', ['kbflex', 'fan', 'battplug']),
    P('chassis', 'Keyboard deck', 'panel', [0, 0.3, 0], [34, 0.6, 23], [0, 0, 0], 'hand', ['__never'], { color: '#59636b' }),
  ],
  nets: { GND: N(0, 0), DCIN: N(19, 78000), VSYS: N(18.9, 22000), V5: N(5, 3900), V3V3: N(3.3, 2600), VCORE: N(0.95, 12), SW: N(6, 22000, sq(300000, 12)), SPI: N(3.3, 9800, dat(20000, 3.3)), EDP: N(1.1, 100, dat(270000, 0.8)), XO: N(1.1, 700000, sin(25000000, 1.1)) },
  comps: [
    C('J1', 'DC power jack', 'conn', 'dc-jack', -10, -3.8, 'DCIN DCIN GND GND', 'Power,Charging', 'DCIN'),
    C('F1', 'Input fuse', 'fuse', 'fuse', -7, -4, 'DCIN VSYS', 'Power,Charging', 'VSYS'),
    C('Q1', 'Main MOSFET', 'mosfet', 'mosfet', -4, -2.6, 'SW GND VSYS', 'Power', 'SW'),
    C('L1', 'Buck inductor', 'ind', 'inductor', -0.8, -2.8, 'SW V5', 'Power,USB ports', 'V5'),
    C('U1', '3V3 regulator', 'ic8', 'ic-reg', 3.2, -3, 'VSYS VSYS GND GND V3V3 V3V3 V5 GND', 'Power', 'V3V3'),
    C('U2', 'Embedded controller', 'qfn', 'ic-mcu', -5.5, 2, 'V3V3 GND SPI SPI XO GND V5 V3V3', 'Keyboard,Charging', ''),
    C('U3', 'Processor', 'shield', 'ic-cpu', 1.6, 1.8, 'VCORE GND V3V3 EDP SPI GND XO VCORE', 'Display,Power', 'EDP'),
    C('U4', 'BIOS flash', 'ic8', 'ic-flash', 7.6, 2.4, 'V3V3 SPI GND SPI V3V3 SPI GND GND', 'Boot', 'SPI'),
    C('C20', 'VCORE capacitor', 'elcap', 'cap-electro', 6.2, -0.6, 'VCORE GND', 'Power', 'VCORE'),
    C('J5', 'Display connector', 'conn', 'fpc-conn', 9.4, -3.6, 'EDP EDP GND V3V3', 'Display'),
  ],
  fns: ['Power', 'Charging', 'Battery', 'Display', 'Keyboard', 'Memory', 'Storage', 'Boot', 'Cooling', 'USB ports'],
  faults: [
    F('jack', 'Broken DC jack', 'joint', 2, 'j1', ['It only charges if I wiggle the plug.', 'My little brother tripped on the cable and now it will not charge.'], 'Power,Charging', 'Check the joints of the DC jack, they take all the mechanical load.', 'cold-joint', { nets: { DCIN: { v: 0.6, wave: noise(3) } }, look: 'crack', visual: 'The jack joints are cracked right through.', log: 'AC adapter: intermittent' }),
    F('fuse', 'Blown input fuse', 'component', 2, 'f1', ['It died during a thunderstorm.', 'Nothing. No light when I plug in the charger.'], 'Power,Charging', 'Compare the voltage on both sides of the fuse.', 'fuse,continuity', { nets: { VSYS: { v: 0 } }, look: 'burn', visual: 'The fuse body has a dark spot in the middle.', log: 'No response from device' }),
    F('fan', 'Seized fan', 'module', 1, 'fan', ['It gets burning hot and then switches off.', 'It makes a horrible grinding noise.'], 'Cooling', 'Check the fan speed in the diagnostics log.', 'thermal', { look: 'worn', visual: 'The fan blades are jammed with dust.', log: 'FAN 0 RPM, CPU 98 C, thermal shutdown' }),
    F('ssd', 'Failing SSD', 'module', 2, 'ssd', ['It freezes and files keep disappearing.', 'It says no boot device sometimes.'], 'Storage', 'Run the computer diagnostics and read the drive health.', 'storage', { log: 'SSD SMART: reallocated sectors 2817, health 6%' }),
    F('ram', 'Loose memory module', 'loose', 1, 'ram', ['It beeps three times and shows nothing.', 'It started crashing after I took it on a trip.'], 'Memory', 'Three beeps mean memory. Reseat before you replace.', 'connectors', { visual: 'The memory module is not latched on one side.', log: 'POST: memory not detected, slot 0' }),
    F('bios', 'Corrupt BIOS', 'firmware', 3, '', ['The power light is on but it never shows anything after an update.'], 'Boot', 'All rails are good. Read the BIOS checksum on the computer.', 'firmware', { log: 'BIOS checksum error at 0x7F0000' }),
    F('fet', 'Shorted MOSFET', 'component', 4, 'q1', ['There was a pop and a smell, now it is dead.'], 'Power,USB ports', 'Look at the switching node SW: no waveform and almost no resistance.', 'mosfet,short-circuit', { nets: { SW: { v: 0, r: 1.2, wave: { type: 'dc', f: 0, amp: 0 } }, V5: { v: 0 }, VSYS: { v: 2.1, r: 3 } }, amps: 4.4, look: 'burn', visual: 'Q1 has a small crater in its package.', log: 'No response from device' }),
    F('liquid', 'Liquid corrosion on controller', 'dirt', 3, 'u2', ['I spilled coffee on the keyboard. Some keys type on their own.'], 'Keyboard,Charging', 'Inspect the embedded controller area for residue.', 'corrosion', { nets: { SPI: { v: 1.4, wave: noise(1.2) } }, look: 'corrosion', visual: 'Coffee residue and corrosion around the embedded controller.', log: 'EC: keyboard matrix ghosting on 11 keys' }),
    F('trace', 'Broken backlight trace', 'trace', 4, '', ['The screen went dark after someone else tried to repair it.'], 'Display', 'Check continuity between the processor EDP pin and the display connector.', 'trace,continuity', { trace: ['u3', 3, 'j5', 0], look: 'crack', visual: 'A knife slip has cut a track near J5.', log: 'DISPLAY: link training failed' }),
  ],
};

const desktop: DeviceDef = {
  id: 'desktop', name: 'Desktop PC', models: ['Tower One', 'Forge GT', 'OfficeBox'], value: 900, labor: 60, cam: 74, unlock: 'computers', volts: 12, amps: 2.2,
  boardSku: 'board-desktop', boardReq: ['side'], scale: 2.4, usb: true, accent: '#2b3238', board: { w: 26, d: 24, color: '#22303a' },
  parts: [
    ...screws('s', [[-19, -20], [-19, 20]], 18.6, [], 0.7, [-34, 28]),
    P('side', 'Side panel', 'panel', [0, 18, 0], [42, 0.5, 44], [-52, 0.4, 0], 'hand', ids('s', 2), { color: '#2b3238', ghost: true }),
    P('gpu', 'Graphics card', 'heatsink', [-2, 8, 5], [24, 9, 4.4], [40, 3, 12], 'driver', ['side'], { sku: 'gpu', fn: ['Graphics'], color: '#1c2126' }),
    P('cooler', 'CPU cooler', 'heatsink', [-4, 7, -7], [8.5, 9, 8.5], [40, 4, -10], 'driver', ['side'], { sku: 'cooler', fn: ['Cooling'], color: '#98a2a9' }),
    P('ram', 'Memory module', 'drive', [6, 4.6, -7], [0.7, 4, 12], [38, 0.6, 24], 'hand', ['side'], { sku: 'ram', fn: ['Memory'], color: '#174d2e' }),
    P('atx', 'Main power cable', 'cable', [11, 3.4, 1], [1.4, 2.2, 5], [16, 9, 1], 'hand', ['side'], { fn: ['Power'], color: '#111417' }),
    P('psu', 'Power supply', 'box', [12, 6, 16.5], [15, 9, 9], [42, 5, 32], 'driver', ['atx'], { sku: 'psu-pc', fn: ['Power'], color: '#30383e' }),
    P('ssd', 'Hard drive', 'drive', [17, 4, -12], [3, 7, 10], [40, 2, -28], 'driver', ['side'], { sku: 'ssd', fn: ['Storage'], data: true, color: '#7d878e' }),
    P('pcb', 'Motherboard', 'pcb', [-4, 2, -3], [26, 0.3, 24], [0, 2, 42], 'driver', ['gpu', 'cooler', 'ram', 'atx']),
    P('case', 'Case', 'box', [0, 0.6, 0], [42, 1.2, 44], [0, 0, 0], 'hand', ['__never'], { color: '#20262b' }),
  ],
  nets: { GND: N(0, 0), V12: N(12, 9000), V5: N(5, 1800), V3V3: N(3.3, 1500), VCORE: N(1.2, 6), SW: N(6, 9000, sq(400000, 12)), SPI: N(3.3, 9000, dat(25000, 3.3)), PWR: N(3.3, 10000), LAN: N(1.5, 90, dat(125000, 1)) },
  comps: [
    C('J1', 'ATX power connector', 'conn', 'fpc-conn', 10.5, 4.5, 'V12 V5 GND V3V3', 'Power', 'V12 V5'),
    C('Q3', 'VRM MOSFET', 'mosfet', 'mosfet', -8, -8, 'SW GND V12', 'Power', 'SW'),
    C('L3', 'VRM choke', 'ind', 'inductor', -4, -9.4, 'SW VCORE', 'Power', 'VCORE'),
    C('C33', 'VRM capacitor', 'elcap', 'cap-electro', 1, -9.4, 'VCORE GND', 'Stability'),
    C('C34', 'VRM capacitor', 'elcap', 'cap-electro', 4, -9.4, 'VCORE GND', 'Stability'),
    C('U1', '3V3 regulator', 'ic8', 'ic-reg', 4.7, 1.5, 'V5 V5 GND GND V3V3 V3V3 GND V12', 'Power', 'V3V3'),
    C('U2', 'Chipset', 'shield', 'ic-cpu', 6.4, 8.3, 'V3V3 GND SPI LAN V5 GND PWR SPI', 'USB ports,Boot', ''),
    C('U4', 'BIOS flash', 'ic8', 'ic-flash', -3, 10.2, 'V3V3 SPI GND SPI V3V3 SPI GND GND', 'Boot', 'SPI'),
    C('U6', 'Network controller', 'qfn', 'ic-mcu', -9.8, 5.5, 'V3V3 GND LAN LAN SPI GND V3V3 GND', 'Network', 'LAN'),
    C('SW1', 'Power button header', 'switch', 'tact-switch', 11.1, 10.2, 'PWR PWR GND GND', 'Power button'),
  ],
  fns: ['Power', 'Power button', 'Graphics', 'Memory', 'Storage', 'Boot', 'Cooling', 'Network', 'USB ports', 'Stability'],
  faults: [
    F('psu', 'Dead power supply', 'module', 1, 'psu', ['Nothing happens when I press the power button.', 'It clicked once and died.'], 'Power', 'Measure V12 at the ATX connector.', 'modules', { nets: { V12: { v: 0 }, V5: { v: 0 } }, log: 'No response from device' }),
    F('gpu', 'Failing graphics card', 'module', 2, 'gpu', ['Coloured squares all over the picture in games.', 'The screen goes black when I start a game.'], 'Graphics', 'Artefacts under load point at the graphics card. Check the log.', 'modules', { look: 'burn', visual: 'Brown heat marks around one memory chip of the graphics card.', log: 'GPU: VRAM error count 512, driver reset' }),
    F('ram', 'Loose memory', 'loose', 1, 'ram', ['It beeps and nothing appears after we moved house.'], 'Memory', 'Beep codes after a move: reseat the memory.', 'connectors', { visual: 'The memory module is lifted at one end.', log: 'POST: memory not detected, slot A2' }),
    F('caps', 'Bulging VRM capacitor', 'component', 3, 'c33', ['It crashes with a blue screen every hour.', 'It restarts randomly when it works hard.'], 'Stability', 'Look at the tops of the electrolytic capacitors near the CPU.', 'electrolytic', { nets: { VCORE: { v: 1.05, wave: { type: 'sine', f: 120, amp: 0.35 } } }, look: 'bulge', visual: 'C33 has a domed top with a rusty vent.', log: 'WHEA: VCORE ripple 350 mV (limit 50 mV)' }),
    F('fet', 'Shorted VRM MOSFET', 'component', 4, 'q3', ['It shuts down the instant I turn it on. I smelled something burning.'], 'Power', 'SW reads almost zero ohms to ground. Which part connects SW to ground?', 'mosfet,short-circuit', { nets: { SW: { v: 0, r: 0.9, wave: { type: 'dc', f: 0, amp: 0 } }, VCORE: { v: 0 } }, amps: 6, look: 'burn', visual: 'Q3 is charred.', log: 'No response from device' }),
    F('bios', 'Corrupt BIOS', 'firmware', 2, '', ['The fans spin but there is no picture since the update.'], 'Boot', 'Read the BIOS checksum in the diagnostics.', 'firmware', { log: 'BIOS checksum error at 0x1A2000' }),
    F('lan', 'Dead network controller', 'component', 3, 'u6', ['No internet by cable, but WiFi on the USB stick works.'], 'Network', 'Scope the LAN net. It should be busy with data.', 'signals', { nets: { LAN: { v: 0, wave: { type: 'dc', f: 0, amp: 0 } } }, look: 'burn', visual: 'A pin hole on the network chip, probably from a surge.', log: 'NET: PHY not responding' }),
    F('dust', 'Clogged cooler', 'module', 1, 'cooler', ['It sounds like a plane and then turns off.'], 'Cooling', 'Check the temperature in the log and look at the cooler.', 'thermal', { look: 'worn', visual: 'The heatsink fins are blocked by a felt of dust.', log: 'CPU 101 C, thermal throttling, fan 4100 RPM' }),
  ],
};

const consoleDev: DeviceDef = {
  id: 'console', name: 'Gaming console', models: ['PlayBox 5', 'Orbit One', 'PlayBox 5 Slim'], value: 450, labor: 80, cam: 54, unlock: 'consoles', volts: 12, amps: 1.6,
  boardSku: 'board-console', boardReq: ['cover', 'shield', 'fan'], scale: 1.9, usb: true, accent: '#e6e8ea', board: { w: 22, d: 14, color: '#10261a' },
  parts: [
    P('cover', 'Snap-on cover', 'panel', [0, 7.4, 0], [30, 0.8, 26], [-38, 0.5, 0], 'spudger', [], { color: '#e6e8ea', ghost: true }),
    ...screws('s', [[-12, -10], [12, -10], [-12, 10], [12, 10]], 6.9, ['cover'], 0.5, [-14, 21]),
    P('fan', 'Turbine fan', 'fan', [-8, 5, 5.5], [10, 3, 10], [-26, 1.6, 22], 'driver', ids('s', 4), { sku: 'fan', fn: ['Cooling'], color: '#1b1f23' }),
    P('psu', 'Internal power supply', 'box', [7, 4.4, 7.5], [13, 2.4, 8], [30, 1.4, 12], 'driver', ids('s', 4), { sku: 'psu-console', fn: ['Power'], color: '#22282d' }),
    P('drive', 'Optical drive', 'box', [8, 4.6, -6.5], [13, 2, 12], [31, 1.2, -8], 'driver', ids('s', 4), { sku: 'optical', fn: ['Disc drive'], color: '#8c969d' }),
    P('shield', 'Metal shield', 'panel', [0, 2.7, 0], [24, 0.2, 16], [0, 0.4, -26], 'driver', ['fan', 'psu', 'drive'], { color: '#a7b0b6' }),
    P('pcb', 'Main board', 'pcb', [0, 1.8, 0], [22, 0.2, 14], [0, 1, 26], 'hand', ['shield']),
    P('base', 'Base shell', 'box', [0, 0.6, 0], [30, 1.2, 26], [0, 0, 0], 'hand', ['__never'], { color: '#d8dbde' }),
  ],
  nets: { GND: N(0, 0), V12: N(12, 14000), V5: N(5, 3000), V3V3: N(3.3, 2100), VCORE: N(1, 5), HDMI: N(3.3, 50, dat(594000, 0.5)), HPD: N(5, 47000), VUSB: N(5, 30000), I2C: N(3.3, 2200, dat(100, 3.3)), SATA: N(0.9, 100, dat(300000, 0.6)), XO: N(1.1, 500000, sin(27000000, 1)) },
  comps: [
    C('J1', 'HDMI port', 'usb', 'hdmi-port', -7, -5.8, 'HDMI HDMI GND HPD I2C GND', 'HDMI output', 'HPD'),
    C('U5', 'HDMI encoder', 'qfn', 'ic-hdmi', -7, -2.2, 'HDMI HDMI GND I2C SATA V3V3 GND V3V3', 'HDMI output', 'HDMI'),
    C('U1', 'Main processor', 'shield', 'ic-cpu', 0, 1.6, 'VCORE GND V3V3 SATA I2C GND XO VCORE', 'Power,HDMI output', 'SATA'),
    C('U2', 'Power controller', 'ic8', 'ic-reg', 6.4, -4.4, 'V12 V12 GND GND V5 V3V3 GND I2C', 'Power', 'V5 V3V3'),
    C('Q2', 'Core MOSFET', 'mosfet', 'mosfet', 6.5, -0.6, 'VCORE GND V12', 'Power', 'VCORE'),
    C('C40', 'Core capacitor', 'elcap', 'cap-electro', 6.8, 3, 'VCORE GND', 'Stability'),
    C('U7', 'Flash storage', 'ic8', 'ic-flash', -6.2, 4.5, 'V3V3 SATA GND SATA V3V3 V3V3 GND GND', 'Storage', '', { data: true }),
    C('Y2', '27 MHz crystal', 'xtal', 'xtal', -2.2, -4.8, 'XO GND', 'Power', 'XO'),
    C('F1', 'USB fuse', 'fuse', 'fuse', 2, -5.6, 'V5 VUSB', 'USB ports', 'VUSB'),
  ],
  fns: ['Power', 'HDMI output', 'Disc drive', 'Storage', 'Cooling', 'USB ports', 'Stability'],
  faults: [
    F('hdmi', 'Damaged HDMI port', 'component', 3, 'j1', ['It turns on, but the TV says no signal.', 'Somebody yanked the HDMI cable out.'], 'HDMI output', 'Inspect the port pins, then check the HPD line.', 'signals,connectors', { nets: { HPD: { v: 0 } }, look: 'crack', visual: 'Two contacts inside the HDMI port are bent flat.', log: 'HDMI: hot-plug never asserted' }),
    F('enc', 'Dead HDMI encoder', 'component', 5, 'u5', ['No picture after a thunderstorm. The port looks fine.'], 'HDMI output', 'HPD is good but the HDMI pair is silent. What drives it?', 'signals', { nets: { HDMI: { v: 0.2, r: 7, wave: { type: 'dc', f: 0, amp: 0 } } }, amps: 0.6, look: 'burn', visual: 'A tiny blister on the encoder package.', log: 'HDMI: encoder I2C NACK' }),
    F('fan', 'Worn fan bearing', 'module', 1, 'fan', ['It is as loud as a hairdryer and then turns off.'], 'Cooling', 'Check the fan speed in the log.', 'thermal', { look: 'worn', visual: 'The fan is choked with dust and the bearing wobbles.', log: 'FAN 900 RPM of 3200 requested' }),
    F('psu', 'Failed power supply', 'module', 2, 'psu', ['No light, no beep, nothing.'], 'Power', 'Check V12 from the internal supply.', 'modules', { nets: { V12: { v: 0.3 } }, look: 'burn', visual: 'Burn mark on the power supply label.', log: 'No response from device' }),
    F('optical', 'Dead optical drive', 'module', 2, 'drive', ['It eats my discs and shows an error.'], 'Disc drive', 'The drive is one module.', 'modules', { log: 'ODD: laser focus error E3' }),
    F('fcap', 'Dried-out core capacitor', 'component', 3, 'c40', ['It crashes in every big game.'], 'Stability', 'Scope VCORE and look for ripple.', 'electrolytic', { nets: { VCORE: { v: 0.9, wave: { type: 'sine', f: 100, amp: 0.3 } } }, look: 'bulge', visual: 'C40 leaks at the base.', log: 'KERNEL: VCORE ripple 300 mV' }),
    F('fuse', 'Open USB fuse', 'component', 2, 'f1', ['The front USB ports stopped charging my controllers.'], 'USB ports', 'Compare both ends of F1.', 'fuse', { nets: { VUSB: { v: 0 } }, look: 'burn', visual: 'F1 has a tiny scorch mark.', log: 'USB: port power fault' }),
    F('fw', 'Corrupt system software', 'firmware', 2, '', ['It got stuck in the middle of an update.'], 'Power', 'The log tells you more than the meter this time.', 'firmware', { log: 'SYSTEM: update package signature invalid, safe mode' }),
  ],
};

const monitor: DeviceDef = {
  id: 'monitor', name: 'Monitor', models: ['ClearView 24', 'UltraPix 27'], value: 210, labor: 48, cam: 72, unlock: 'computers', volts: 19, amps: 1.1,
  boardSku: 'board-monitor', boardReq: ['back'], scale: 2.3, usb: false, accent: '#1c2126', board: { w: 24, d: 15, color: '#3b3a16' },
  parts: [
    P('stand', 'Stand', 'box', [0, 4.6, 9], [8, 1.4, 20], [38, 1, 6], 'driver', [], { color: '#30383e' }),
    ...screws('s', [[-22, -12], [22, -12], [-22, 12], [22, 12]], 4.4, ['stand'], 0.6, [-20, 25]),
    P('back', 'Back cover', 'panel', [0, 3.8, 0], [54, 0.9, 32], [-60, 0.5, 0], 'spudger', ids('s', 4), { color: '#1c2126', ghost: true }),
    P('lvds', 'Panel ribbon', 'cable', [-6, 2.8, -9], [6, 0.2, 2], [-6, 4.2, -12], 'spudger', ['back'], { fn: ['Picture'], color: '#c9762f' }),
    P('blcable', 'Backlight cable', 'cable', [10, 2.8, -9], [2, 0.6, 2], [12, 4.6, -12], 'hand', ['back'], { fn: ['Backlight'], color: '#e7e2d2' }),
    P('pcb', 'Power and scaler board', 'pcb', [0, 2.2, 0], [24, 0.25, 15], [0, 1, 27], 'driver', ['lvds', 'blcable']),
    P('panel', 'LCD panel', 'glass', [0, 0.8, 0], [54, 1.2, 32], [0, 0.6, -40], 'hand', ['pcb'], { sku: 'lcd-panel', fn: ['Picture'], color: '#0a0c0e' }),
  ],
  nets: { GND: N(0, 0), V19: N(19, 40000), V5: N(5, 2500), V3V3: N(3.3, 1900), BL: N(38, 120000, sq(200, 38)), LVDS: N(1.2, 100, dat(85000, 0.35)), HDMI: N(3.3, 50, dat(148000, 0.5)), BTN: N(3.3, 10000), PWMB: N(1.6, 8000, sq(200, 3.3)) },
  comps: [
    C('J1', 'DC input', 'conn', 'dc-jack', 10, 4.6, 'V19 V19 GND GND', 'Power', 'V19'),
    C('C1', 'Input capacitor', 'elcap', 'cap-electro', 6.2, 4.4, 'V19 GND', 'Power'),
    C('U1', 'Buck regulator', 'ic8', 'ic-reg', 2, 4, 'V19 V19 GND GND V5 V3V3 GND BTN', 'Power', 'V5 V3V3'),
    C('Q1', 'Backlight MOSFET', 'mosfet', 'mosfet', 8.8, -1.5, 'BL PWMB GND', 'Backlight', 'BL'),
    C('L1', 'Backlight inductor', 'ind', 'inductor', 4.6, -1.8, 'V19 BL', 'Backlight', 'BL'),
    C('U2', 'Scaler processor', 'shield', 'ic-mcu', -4, -0.4, 'V3V3 GND LVDS HDMI PWMB GND BTN V3V3', 'Picture,HDMI input', 'LVDS PWMB'),
    C('J3', 'HDMI port', 'usb', 'hdmi-port', -8.5, 5.6, 'HDMI HDMI GND V5 HDMI GND', 'HDMI input', 'HDMI'),
    C('J4', 'Panel connector', 'conn', 'fpc-conn', -5, -5.6, 'LVDS LVDS GND V3V3', 'Picture'),
    C('SW1', 'Menu button', 'switch', 'tact-switch', 0.5, -5.4, 'BTN BTN GND GND', 'Buttons'),
  ],
  fns: ['Power', 'Picture', 'Backlight', 'HDMI input', 'Buttons'],
  faults: [
    F('cap', 'Bulging input capacitor', 'component', 2, 'c1', ['It takes ten minutes to turn on, then flickers.'], 'Power', 'Scope V19 and look for heavy ripple.', 'electrolytic', { nets: { V19: { v: 15.2, wave: { type: 'sine', f: 100, amp: 4 } } }, look: 'bulge', visual: 'C1 is domed and leaking.' }),
    F('blfet', 'Dead backlight MOSFET', 'component', 3, 'q1', ['The picture is only visible with a torch.', 'The screen is dark, but the power light is on.'], 'Backlight', 'BL should be switching near 38 V.', 'mosfet,signals', { nets: { BL: { v: 19, wave: { type: 'dc', f: 0, amp: 0 } } }, look: 'burn', visual: 'Q1 has a hole in its package.' }),
    F('hdmi', 'Loose HDMI port joints', 'joint', 2, 'j3', ['The picture comes and goes when I touch the cable.'], 'HDMI input', 'Inspect the joints of the HDMI port.', 'cold-joint', { nets: { HDMI: { wave: noise(0.3) } }, look: 'crack', visual: 'Several HDMI port joints are cracked.' }),
    F('lvds', 'Loose panel ribbon', 'loose', 1, 'lvds', ['Vertical lines all over the picture since we moved the desk.'], 'Picture', 'Lines plus movement: check the ribbon.', 'connectors', { visual: 'The panel ribbon sits crooked in its connector.' }),
    F('panel', 'Cracked LCD panel', 'module', 2, 'panel', ['There is a huge black blot where a toy hit it.'], 'Picture', 'A blot in the glass cannot be repaired on the board.', 'modules', { look: 'crack', visual: 'The glass is cracked from one corner.' }),
    F('btn', 'Sticky menu button', 'dirt', 1, 'sw1', ['The menu keeps opening by itself.'], 'Buttons', 'Look at the button under the microscope.', 'corrosion', { nets: { BTN: { v: 0.9, r: 600 } }, look: 'corrosion', visual: 'Residue across the button contacts.' }),
    F('trace', 'Cracked backlight trace', 'trace', 3, '', ['No backlight. The last technician gave up.'], 'Backlight', 'PWMB should reach Q1. Check continuity from the scaler.', 'trace,continuity', { trace: ['u2', 4, 'q1', 1], look: 'crack', visual: 'A scratch crosses the PWMB track.' }),
  ],
};

const arduino: DeviceDef = {
  id: 'arduino', name: 'Arduino project box', models: ['Plant monitor', 'Scoreboard box', 'Aquarium timer'], value: 60, labor: 34, cam: 23, unlock: '', volts: 9, amps: 0.08,
  boardSku: 'board-arduino', boardReq: ['lid'], scale: 0.95, usb: true, accent: '#2b6f86', board: { w: 9, d: 6.4, color: '#0b5f73' },
  parts: [
    ...screws('s', [[-5.6, -3.8], [5.6, -3.8], [-5.6, 3.8], [5.6, 3.8]], 4.2, [], 0.28, [-7, 8]),
    P('lid', 'Enclosure lid', 'panel', [0, 3.8, 0], [12.6, 0.4, 9], [-16, 0.3, 0], 'hand', ids('s', 4), { color: '#2b6f86', ghost: true }),
    P('sensor', 'Sensor cable', 'cable', [3.4, 1.9, 2.6], [1.8, 0.7, 0.8], [4.4, 3, 5.6], 'hand', ['lid'], { fn: ['Sensor input'], color: '#d8b13a' }),
    P('lcd', 'Display cable', 'cable', [-2.6, 1.9, 2.6], [2.8, 0.7, 0.8], [-3.4, 3, 5.8], 'hand', ['lid'], { fn: ['Display'], color: '#6d7f8a' }),
    ...screws('p', [[-3.9, -2.5], [3.9, 2.4]], 1.6, ['sensor', 'lcd'], 0.22, [6, 8]),
    P('pcb', 'Controller board', 'pcb', [0, 1.2, 0], [9, 0.16, 6.4], [0, 0.8, 11], 'hand', ['p1', 'p2']),
    P('box', 'Enclosure', 'box', [0, 0.4, 0], [12.6, 0.8, 9], [0, 0, 0], 'hand', ['__never'], { color: '#235a6d' }),
  ],
  nets: { GND: N(0, 0), VIN: N(9, 60000), V5: N(5, 4100), D13: N(2.5, 1500, sq(1, 5)), RST: N(5, 10000), XO: N(2.2, 900000, sin(16000000, 2)), SDA: N(5, 4700, dat(100, 5)), A0: N(2.4, 10000), TX: N(5, 12000, dat(9.6, 5)) },
  comps: [
    C('J1', 'DC jack', 'conn', 'dc-jack', -3.5, -1.9, 'VIN VIN GND GND', 'Power', 'VIN'),
    C('U1', '5V regulator', 'mosfet', 'ic-reg', -3.4, 0.3, 'VIN GND V5', 'Power', 'V5'),
    C('C1', 'Input capacitor', 'elcap', 'cap-electro', -1.7, -2, 'VIN GND', 'Power'),
    C('U2', 'ATmega microcontroller', 'ic8', 'ic-mcu', 1.2, 0.6, 'RST TX A0 D13 GND XO SDA V5', 'Program,Sensor input,Display', 'D13 SDA TX'),
    C('Y1', '16 MHz crystal', 'xtal', 'xtal', -0.8, 0.4, 'XO GND', 'Program', 'XO'),
    C('R1', 'Reset pull-up', 'res', 'resistor', 0.2, -1.5, 'V5 RST', 'Program', 'RST'),
    C('D1', 'Status LED', 'led', 'led', 2.4, -2.1, 'D13 GND', 'Status light'),
    C('J2', 'USB port', 'usb', 'usb-c', 0.6, 2.4, 'V5 GND TX TX GND V5', 'USB upload'),
    C('R4', 'Sensor divider resistor', 'res', 'resistor', 3.6, -0.6, 'V5 A0', 'Sensor input', 'A0'),
  ],
  fns: ['Power', 'Program', 'USB upload', 'Sensor input', 'Display', 'Status light'],
  faults: [
    F('led', 'Burnt-out status LED', 'component', 1, 'd1', ['The status light does not blink any more.'], 'Status light', 'Scope D13. If it toggles, the LED itself is the suspect.', 'led,signals', { look: 'burn', visual: 'The LED die is black.' }),
    F('reg', 'Dead 5V regulator', 'component', 2, 'u1', ['I plugged in the wrong adapter and now it is dead.'], 'Power', 'Measure the regulator input and output.', 'regulator', { nets: { V5: { v: 0.1 } }, look: 'burn', visual: 'The regulator tab is discoloured.', log: 'No response from device' }),
    F('xtal', 'Dead crystal', 'component', 3, 'y1', ['It powers up but the program never starts.'], 'Program', 'Scope XO. No clock, no program.', 'clock', { nets: { XO: { v: 0.1, wave: { type: 'dc', f: 0, amp: 0 } }, D13: { v: 0, wave: { type: 'dc', f: 0, amp: 0 } } }, look: 'crack', visual: 'The crystal can is dented.', log: 'BOOTLOADER: no sync' }),
    F('r4', 'Wrong-value divider resistor', 'component', 2, 'r4', ['The sensor always shows the maximum value.'], 'Sensor input', 'A0 should sit near the middle of the range.', 'divider,adc', { nets: { A0: { v: 4.95, r: 90 } }, visual: 'R4 colour code reads 10 ohm, the schematic says 10k.', log: 'A0 = 1023 (saturated)' }),
    F('joint', 'Cold joint on DC jack', 'joint', 1, 'j1', ['It turns off when I move the box.'], 'Power', 'A dull, cracked joint loses contact when the plug moves.', 'cold-joint', { nets: { VIN: { v: 3, wave: noise(2.5) } }, look: 'crack', visual: 'The jack joint is dull and cracked.' }),
    F('fw', 'Erased firmware', 'firmware', 2, '', ['It stopped after I pressed upload by accident.'], 'Program', 'All voltages and the clock are fine. Read the firmware state.', 'firmware', { log: 'APP: flash empty (0xFF)' }),
    F('trace', 'Cut status trace', 'trace', 3, '', ['The status light stopped the day I drilled a hole for a cable.'], 'Status light', 'D13 toggles at the microcontroller. Does it reach the LED?', 'trace,continuity', { trace: ['u2', 3, 'd1', 0], look: 'crack', visual: 'A drill mark crosses the tracks near D1.' }),
    F('lcd', 'Loose display plug', 'loose', 1, 'lcd', ['The display is blank but everything else works.'], 'Display', 'Reseat plugs before reaching for the iron.', 'connectors', { visual: 'The display plug is shifted by one pin.' }),
  ],
};

const esp: DeviceDef = {
  id: 'esp32', name: 'ESP32 smart node', models: ['Garage door node', 'Heating controller', 'Air quality node'], value: 85, labor: 42, cam: 22, unlock: 'embedded', volts: 5, amps: 0.16,
  boardSku: 'board-esp32', boardReq: ['lid'], scale: 0.9, usb: true, accent: '#d9dcd6', board: { w: 8.4, d: 5.4, color: '#17191c' },
  parts: [
    P('lid', 'Snap-fit lid', 'panel', [0, 2.8, 0], [10.4, 0.4, 7.4], [-13, 0.3, 0], 'spudger', [], { color: '#d9dcd6', ghost: true }),
    P('ant', 'Antenna lead', 'cable', [3.4, 1.7, -1.8], [0.8, 0.4, 0.8], [5.4, 2.6, -4.6], 'spudger', ['lid'], { fn: ['WiFi'], color: '#101214' }),
    P('relay', 'Relay module', 'box', [2.6, 1.9, 1.7], [2.2, 1.4, 1.8], [11, 0.7, 3], 'hand', ['lid'], { sku: 'relay', fn: ['Relay'], color: '#2456a8' }),
    ...screws('p', [[-3.8, -2.2], [3.8, 0.2]], 1.4, ['relay', 'ant'], 0.22, [-5, 7]),
    P('pcb', 'Node board', 'pcb', [0, 1.0, 0], [8.4, 0.16, 5.4], [0, 0.8, 9.5], 'hand', ['p1', 'p2']),
    P('box', 'Enclosure base', 'box', [0, 0.35, 0], [10.4, 0.7, 7.4], [0, 0, 0], 'hand', ['__never'], { color: '#c6cac2' }),
  ],
  nets: { GND: N(0, 0), V5: N(5, 21000), V3V3: N(3.3, 3600), EN: N(3.3, 10000), SDA: N(3.3, 4700, dat(400, 3.3)), TX: N(3.3, 12000, dat(115.2, 3.3)), RLY: N(0, 11000), XO: N(1, 700000, sin(40000000, 0.9)) },
  comps: [
    C('J1', 'USB-C port', 'usb', 'usb-c', -3.2, 1.8, 'V5 GND TX TX GND V5', 'Power,USB upload', 'V5'),
    C('U1', '3V3 regulator', 'mosfet', 'ic-reg', -2.6, 0.0, 'V5 GND V3V3', 'Power', 'V3V3'),
    C('C3', '3V3 capacitor', 'cap', 'cap-ceramic', -1.3, 0.8, 'V3V3 GND', 'Power'),
    C('U2', 'ESP32 module', 'shield', 'ic-esp32', 0.8, -0.8, 'V3V3 GND EN SDA TX RLY XO GND', 'Program,WiFi', 'TX SDA'),
    C('R2', 'Enable pull-up', 'res', 'resistor', -1.6, -1.7, 'V3V3 EN', 'Program', 'EN'),
    C('U3', 'Climate sensor', 'sot6', 'sensor-env', 3.2, -1.2, 'V3V3 SDA GND GND SDA V3V3', 'Sensor input'),
    C('Q1', 'Relay transistor', 'mosfet', 'mosfet', 1.3, 1.7, 'RLY GND V5', 'Relay', ''),
    C('U4', 'USB-serial chip', 'ic8', 'ic-usbser', -0.6, 2.0, 'V5 TX TX GND V3V3 V3V3 GND GND', 'USB upload'),
  ],
  fns: ['Power', 'Program', 'USB upload', 'WiFi', 'Sensor input', 'Relay'],
  faults: [
    F('en', 'Missing enable pull-up', 'component', 2, 'r2', ['It never boots by itself, only when I touch the board.'], 'Program', 'EN must be pulled up to 3.3 V for the module to run.', 'pullup', { nets: { EN: { v: 0.7, r: 9e6 }, TX: { wave: { type: 'dc', f: 0, amp: 0 } } }, look: 'crack', visual: 'R2 is cracked in half.', log: 'BOOT: held in reset' }),
    F('cap', 'Shorted 3V3 capacitor', 'component', 3, 'c3', ['The adapter gets hot and nothing lights up.'], 'Power,Program,WiFi', 'V3V3 to ground reads almost zero.', 'short-circuit,decoupling', { nets: { V3V3: { v: 0.04, r: 0.6 } }, amps: 1.9, look: 'burn', visual: 'C3 is scorched.', log: 'No response from device' }),
    F('sens', 'Dead climate sensor', 'component', 2, 'u3', ['The temperature always shows minus forty.'], 'Sensor input', 'The bus is alive. Is anything answering?', 'i2c', { look: 'corrosion', visual: 'The sensor opening is flooded with glue.', log: 'I2C: no ACK at 0x76' }),
    F('fet', 'Dead relay transistor', 'component', 2, 'q1', ['The app says ON but the relay never clicks.'], 'Relay', 'Check the RLY line and the transistor behind it.', 'mosfet', { nets: { RLY: { v: 0, r: 4 } }, look: 'burn', visual: 'Q1 is split open.', log: 'GPIO26 driven high, reads low' }),
    F('ant', 'Loose antenna lead', 'loose', 1, 'ant', ['It loses WiFi unless it sits next to the router.'], 'WiFi', 'A weak signal can be purely mechanical.', 'antenna', { visual: 'The antenna plug hangs loose.', log: 'WIFI: RSSI -91 dBm' }),
    F('fw', 'Crashing firmware', 'firmware', 2, '', ['It reboots every few seconds since the last update.'], 'Program', 'Read the crash log.', 'firmware', { log: 'Guru Meditation Error: Core 1 panic, LoadProhibited' }),
    F('ser', 'Cold joints on USB-serial chip', 'joint', 3, 'u4', ['The computer does not find it any more.'], 'USB upload', 'Inspect the USB-serial chip pins.', 'cold-joint', { look: 'crack', visual: 'Several pins of U4 float above their pads.', log: 'USB: device descriptor request failed' }),
  ],
};

const speaker: DeviceDef = {
  id: 'speaker', name: 'Bluetooth speaker', models: ['BoomCan 2', 'SoundPill'], value: 95, labor: 34, cam: 30, unlock: '', volts: 3.7, amps: 0.2,
  boardSku: 'board-speaker', boardReq: ['cap', 'pcb'], scale: 1, usb: true, accent: '#a33b2e', board: { w: 9, d: 5, color: '#4a1d6b' },
  parts: [
    P('grille', 'Fabric grille', 'panel', [0, 7.6, 0], [18, 0.5, 8], [-22, 0.4, -4], 'spudger', [], { color: '#a33b2e', ghost: true }),
    ...screws('s', [[-7.6, -2.8], [7.6, -2.8], [-7.6, 2.8], [7.6, 2.8]], 7.2, ['grille'], 0.32, [-8, 10]),
    P('cap', 'Inner frame', 'panel', [0, 6.6, 0], [17, 0.5, 7.4], [-22, 0.4, 7], 'hand', ids('s', 4), { color: '#23282c' }),
    P('drv', 'Speaker driver', 'speaker', [-4.6, 4.4, 0], [6, 2.6, 6], [15, 1.4, -6], 'hand', ['cap'], { sku: 'speaker-drv', fn: ['Sound'], color: '#1a1e21' }),
    P('battplug', 'Battery connector', 'cable', [5.8, 3.6, 1.6], [1.4, 0.6, 1], [8, 5.2, 4.6], 'hand', ['cap'], { fn: ['Power'], color: '#e7e2d2' }),
    P('batt', 'Battery cell', 'battery', [4, 4.2, -1.6], [7, 1.8, 1.8], [15, 1, 2], 'hand', ['battplug'], { sku: 'batt-small', fn: ['Power'], color: '#2f6d8f' }),
    P('pcb', 'Audio board', 'pcb', [1, 2.6, 0], [9, 0.16, 5], [0, 0.9, 12], 'hand', ['drv', 'batt']),
    P('body', 'Body', 'box', [0, 1, 0], [18, 2, 8], [0, 0, 0], 'hand', ['__never'], { color: '#2b3034' }),
  ],
  nets: { GND: N(0, 0), VBUS: N(5, 40000), VBAT: N(3.7, 20000), V3V3: N(3.3, 5000), AUD: N(1.6, 20000, sin(1000, 0.8)), OUT: N(1.9, 4, sin(1000, 3)), BTN: N(3.3, 10000), XO: N(1, 700000, sin(26000000, 0.9)) },
  comps: [
    C('J1', 'USB-C port', 'usb', 'usb-c', -3.4, -1.7, 'VBUS GND GND GND GND VBUS', 'Charging', 'VBUS'),
    C('U1', 'Charger IC', 'ic8', 'ic-charger', -1.4, -1.4, 'VBUS VBUS GND GND VBAT VBAT GND GND', 'Charging'),
    C('U2', 'Regulator', 'mosfet', 'ic-reg', 0.8, -1.5, 'VBAT GND V3V3', 'Power', 'V3V3'),
    C('U3', 'Bluetooth chip', 'qfn', 'ic-mcu', -1.8, 0.9, 'V3V3 GND AUD BTN XO GND V3V3 AUD', 'Bluetooth,Buttons', 'AUD'),
    C('U4', 'Audio amplifier', 'ic8', 'ic-amp', 1.6, 0.9, 'VBAT AUD GND GND OUT OUT VBAT GND', 'Sound', 'OUT'),
    C('C7', 'Amplifier capacitor', 'elcap', 'cap-electro', 3.5, -1.3, 'VBAT GND', 'Sound'),
    C('SW1', 'Power button', 'switch', 'tact-switch', 3.5, 1.4, 'BTN BTN GND GND', 'Buttons,Power'),
    C('Y1', '26 MHz crystal', 'xtal', 'xtal', -3.6, 1.5, 'XO GND', 'Bluetooth', 'XO'),
  ],
  fns: ['Power', 'Charging', 'Bluetooth', 'Sound', 'Buttons'],
  faults: [
    F('amp', 'Blown amplifier', 'component', 2, 'u4', ['It connects, but there is no sound at all.'], 'Sound', 'AUD goes into the amplifier. Does OUT come out?', 'amplifier,signals', { nets: { OUT: { v: 0, wave: { type: 'dc', f: 0, amp: 0 } } }, look: 'burn', visual: 'The amplifier has a burnt pin.', log: 'AMP: over-current latch' }),
    F('drv', 'Torn speaker cone', 'module', 1, 'drv', ['It rattles and buzzes at any volume.'], 'Sound', 'The electrical signal is clean, so look at what makes the sound.', 'modules', { look: 'crack', visual: 'The speaker cone is torn at the edge.', log: 'AMP: load impedance 11.8 ohm (4 expected)' }),
    F('btn', 'Sand in the power button', 'dirt', 1, 'sw1', ['The button crunches since we went to the beach.'], 'Buttons,Power', 'Clean before replacing.', 'corrosion', { nets: { BTN: { v: 0.6, r: 500 } }, look: 'corrosion', visual: 'Sand and salt across the switch.', log: 'BUTTON power stuck' }),
    F('usb', 'Torn USB port joints', 'joint', 2, 'j1', ['The charging port moves inside the case.'], 'Charging', 'Check the USB port joints.', 'cold-joint', { nets: { VBUS: { v: 0.4, wave: noise(2) } }, look: 'crack', visual: 'All port anchors are cracked.', log: 'USB: no VBUS detected' }),
    F('batt', 'Dead battery cell', 'module', 1, 'batt', ['It plays five minutes, then it is gone.'], 'Power', 'Measure VBAT or read the battery health.', 'battery', { nets: { VBAT: { v: 2.6 } }, look: 'bulge', visual: 'The cell is swollen.', log: 'BATTERY health 17%' }),
    F('xtal', 'Dead radio crystal', 'component', 3, 'y1', ['My phone cannot find it any more, but the light is on.'], 'Bluetooth', 'The radio needs a clock. Scope XO.', 'clock', { nets: { XO: { v: 0, wave: { type: 'dc', f: 0, amp: 0 } } }, look: 'crack', visual: 'The crystal has a dent from the drop.', log: 'BT: radio init timeout' }),
  ],
};

export const DEVICES: Record<string, DeviceDef> = Object.fromEntries([controller, arduino, speaker, phone, esp, laptop, monitor, desktop, consoleDev, ...GEAR].map(d => [d.id, d]));
export const deviceDef = (id: string) => DEVICES[id];
