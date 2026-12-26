import { GEAR_SKUS } from './gear';
import { BOARDS } from '../firmware/boards';
import type { Grade } from './types';
export type Cat = 'component' | 'module' | 'consumable' | 'electronics' | 'filament';
export interface Sku { id: string; name: string; cat: Cat; price: number; note?: string }
const s = (id: string, name: string, cat: Cat, price: number, note?: string): Sku => ({ id, name, cat, price, note });
export const SKUS: Record<string, Sku> = Object.fromEntries([
  s('stick-module', 'Analog stick module', 'component', 6), s('usb-c', 'USB-C port', 'component', 4), s('hdmi-port', 'HDMI port', 'component', 7), s('dc-jack', 'DC jack', 'component', 5), s('fpc-conn', 'Board connector', 'component', 4),
  s('cap-ceramic', 'Ceramic capacitor', 'component', 1), s('cap-electro', 'Electrolytic capacitor', 'component', 2), s('resistor', 'Resistor', 'component', 1), s('fuse', 'SMD fuse', 'component', 1), s('inductor', 'Power inductor', 'component', 3), s('xtal', 'Crystal', 'component', 2), s('led', 'LED', 'component', 1), s('tact-switch', 'Tactile switch', 'component', 1), s('mosfet', 'MOSFET / transistor', 'component', 3),
  s('ic-charger', 'Charger IC', 'component', 8), s('ic-reg', 'Regulator / PMIC', 'component', 6), s('ic-mcu', 'Controller IC', 'component', 14), s('ic-flash', 'Flash memory', 'component', 9), s('ic-cpu', 'Processor', 'component', 85), s('ic-hdmi', 'HDMI encoder', 'component', 16), s('ic-amp', 'Audio amplifier', 'component', 6), s('ic-usbser', 'USB-serial IC', 'component', 5), s('ic-esp32', 'ESP32 module chip', 'component', 9), s('sensor-env', 'Climate sensor IC', 'component', 6),
  s('batt-small', 'Small Li-ion battery', 'module', 11), s('batt-phone', 'Phone battery', 'module', 24), s('batt-laptop', 'Laptop battery', 'module', 58), s('screen-phone', 'Phone display', 'module', 95), s('fan', 'Cooling fan', 'module', 16), s('ssd', 'SSD drive', 'module', 48), s('ram', 'Memory module', 'module', 38), s('gpu', 'Graphics card', 'module', 260), s('cooler', 'CPU cooler', 'module', 28), s('psu-pc', 'PC power supply', 'module', 62), s('psu-console', 'Console power supply', 'module', 45), s('optical', 'Optical drive', 'module', 52), s('lcd-panel', 'LCD panel', 'module', 88), s('speaker-drv', 'Speaker driver', 'module', 9), s('relay', 'Relay module', 'module', 4),
  s('board-controller', 'Controller main board', 'module', 32), s('board-phone', 'Phone logic board', 'module', 190), s('board-laptop', 'Laptop motherboard', 'module', 240), s('board-desktop', 'PC motherboard', 'module', 130), s('board-console', 'Console main board', 'module', 210), s('board-monitor', 'Monitor board', 'module', 70), s('board-arduino', 'Arduino control board', 'module', 26), s('board-esp32', 'ESP32 node board', 'module', 34), s('board-speaker', 'Speaker audio board', 'module', 30),
  s('solder', 'Solder (10 joints)', 'consumable', 2, 'One unit covers ten joints'), s('flux', 'Flux', 'consumable', 3, 'Improves wetting'), s('ipa', 'Isopropyl cleaner', 'consumable', 2), s('wire', 'Repair wire', 'consumable', 2), s('screws', 'Screw kit', 'consumable', 3),
  s('uno', 'Arduino Uno board', 'electronics', 14), s('esp32', 'ESP32 DevKit', 'electronics', 9), ...Object.values(BOARDS).filter(b => b.id !== 'uno' && b.id !== 'esp32').map(b => s(b.sku, b.name, 'electronics', b.price, b.chip)), s('breadboard', 'Breadboard', 'electronics', 4), s('jumpers', 'Jumper wire set', 'electronics', 3), s('pcb-blank', 'PCB blank', 'electronics', 6, 'For permanent assembly'), s('header', 'Pin headers and connectors', 'electronics', 2),
  s('p-led', 'LED (project)', 'electronics', 1), s('p-res', 'Resistor kit', 'electronics', 1), s('p-cap', 'Capacitor kit', 'electronics', 1), s('p-button', 'Push button', 'electronics', 1), s('p-pot', 'Potentiometer', 'electronics', 2), s('p-ldr', 'Light sensor (LDR)', 'electronics', 1), s('p-dht', 'DHT22 climate sensor', 'electronics', 6), s('p-sonar', 'HC-SR04 distance sensor', 'electronics', 4), s('p-pir', 'PIR motion sensor', 'electronics', 3), s('p-soil', 'Soil moisture sensor', 'electronics', 3), s('p-lcd', 'I2C LCD 16x2', 'electronics', 7), s('p-servo', 'Servo motor', 'electronics', 5), s('p-motor', 'DC gear motor', 'electronics', 5), s('p-driver', 'L298N motor driver', 'electronics', 6), s('p-relay', 'Relay module (project)', 'electronics', 4), s('p-buzzer', 'Buzzer', 'electronics', 2), s('p-batt', 'Battery pack 7.4 V', 'electronics', 12), s('p-pump', 'Water pump 5 V', 'electronics', 6),
  s('fil-pla', 'PLA filament (1 kg)', 'filament', 18), s('fil-petg', 'PETG filament (1 kg)', 'filament', 23), s('fil-abs', 'ABS filament (1 kg)', 'filament', 21), s('fil-tpu', 'TPU filament (1 kg)', 'filament', 32), s('fil-cf', 'Carbon-fibre nylon (1 kg)', 'filament', 58),
  ...GEAR_SKUS.map(x => s(x.id, x.name, 'module', x.price)),
].map(x => [x.id, x]));

export const GRADES: Record<Grade, { label: string; price: number; rel: number; cond: number }> = {
  original: { label: 'Original', price: 1, rel: 0.86, cond: 100 },
  economy: { label: 'Economy', price: 0.62, rel: 0.62, cond: 82 },
  oem: { label: 'OEM', price: 1, rel: 0.9, cond: 96 },
  premium: { label: 'Premium', price: 1.55, rel: 0.99, cond: 100 },
};
export const stockKey = (sku: string, g: Grade = 'oem') => `${sku}:${g}`;

export interface Supplier { id: string; name: string; blurb: string; grade: Grade; mult: number; days: number; stock: number; fee: number }
export const SUPPLIERS: Supplier[] = [
  { id: 'corner', name: 'Corner Electronics', blurb: 'Around the block. Same-day pickup, higher prices.', grade: 'oem', mult: 1.35, days: 0, stock: 6, fee: 0 },
  { id: 'partsline', name: 'PartsLine Direct', blurb: 'Solid OEM stock, arrives next morning.', grade: 'oem', mult: 1, days: 1, stock: 30, fee: 4 },
  { id: 'bulkbay', name: 'BulkBay', blurb: 'Cheap and slow. Economy grade, some duds.', grade: 'economy', mult: 1, days: 3, stock: 99, fee: 2 },
  { id: 'precision', name: 'Precision Components', blurb: 'Tested premium parts for critical work.', grade: 'premium', mult: 1, days: 2, stock: 14, fee: 8 },
];

export interface Equip { id: string; name: string; price: number; desc: string; needs?: string; upkeep: number; start?: boolean; station?: string; replaces?: string }
export const EQUIPMENT: Equip[] = [
  { id: 'toolkit', name: 'Hand tool kit', price: 0, desc: 'Screwdrivers, spudgers and tweezers.', upkeep: 6, start: true },
  { id: 'meter', name: 'Digital multimeter', price: 0, desc: 'Voltage, resistance and continuity.', upkeep: 8, start: true, station: 'meterStation' },
  { id: 'iron', name: 'Basic soldering iron', price: 0, desc: 'Slow recovery and a bit shaky.', upkeep: 8, start: true, station: 'solderStation' },
  { id: 'loupe', name: 'Inspection loupe', price: 0, desc: 'Reveals obvious visual defects. 4x zoom.', upkeep: 2, start: true },
  { id: 'pc', name: 'Workshop computer', price: 0, desc: 'Business software and firmware IDE.', upkeep: 10, start: true, station: 'computer' },
  { id: 'psu', name: 'Bench power supply', price: 140, desc: 'Power boards safely with a current limit.', upkeep: 10, station: 'psuStation' },
  { id: 'diag', name: 'Diagnostic interface', price: 120, desc: 'Reads device logs, calibrates and flashes firmware.', upkeep: 8, station: 'computer' },
  { id: 'microscope', name: 'Stereo microscope', price: 260, desc: 'Finds every visual defect. 20x zoom.', upkeep: 12, station: 'scopeStation' },
  { id: 'iron2', name: 'Temperature-controlled station', price: 220, desc: 'Fast recovery, steady tip, better joints.', upkeep: 14, needs: 'solder2', station: 'solderStation' },
  { id: 'hotair', name: 'Hot-air rework station', price: 280, desc: 'Lifts multi-pin chips without tearing pads.', upkeep: 16, needs: 'smd', station: 'hotairStation' },
  { id: 'scope', name: 'Digital oscilloscope', price: 420, desc: 'Waveforms, frequency and amplitude.', upkeep: 18, needs: 'signals', station: 'oscStation' },
  { id: 'printer', name: 'FDM 3D printer', price: 320, desc: '220 mm bed, PLA, PETG and TPU.', upkeep: 20, needs: 'fdm', station: 'printerStation' },
  { id: 'proprinter', name: 'Professional 3D printer', price: 2400, desc: '300 mm bed, heated chamber, 250 mm/s, every filament. Replaces the small printer.', upkeep: 60, needs: 'printpro' },
  { id: 'hotend', name: 'All-metal hot end', price: 150, desc: 'Prints ABS and carbon-fibre nylon.', upkeep: 10, needs: 'printpro' },
  { id: 'coreXY', name: 'High-speed motion kit', price: 260, desc: 'Prints cleanly at up to 250 mm/s.', upkeep: 14, needs: 'printpro' },
  { id: 'enclosure', name: 'Heated printer enclosure', price: 190, desc: 'Stops warping. Raises print quality.', upkeep: 8, needs: 'printpro' },
  { id: 'assembly', name: 'Project assembly bench', price: 180, desc: 'Lets you build engineering projects.', upkeep: 10, station: 'projectBench' },
];
export const equip = (id: string) => EQUIPMENT.find(e => e.id === id)!;

export interface Research { id: string; name: string; cost: number; level: number; desc: string; req?: string }
export const RESEARCH: Research[] = [
  { id: 'solder2', name: 'Controlled soldering', cost: 1, level: 2, desc: 'Unlocks the temperature-controlled station.' },
  { id: 'embedded', name: 'Embedded systems', cost: 1, level: 2, desc: 'ESP32 nodes, Raspberry Pi boxes, security cameras and ESP32 student projects.' },
  { id: 'mobile', name: 'Mobile repair', cost: 1, level: 3, desc: 'Accept phones, tablets, watches and cameras.' },
  { id: 'smd', name: 'SMD rework', cost: 1, level: 3, desc: 'Unlocks hot-air rework.', req: 'solder2' },
  { id: 'signals', name: 'Signal analysis', cost: 1, level: 3, desc: 'Unlocks the oscilloscope.' },
  { id: 'fdm', name: '3D printing', cost: 1, level: 3, desc: 'Unlocks the FDM printer and enclosure jobs.' },
  { id: 'computers', name: 'Computer repair', cost: 2, level: 4, desc: 'Accept laptops, PCs, monitors, graphics cards, TVs and projectors.', req: 'mobile' },
  { id: 'robotics', name: 'Robotics', cost: 2, level: 5, desc: 'Drones, robot vacuums, and robot projects.', req: 'embedded' },
  { id: 'consoles', name: 'Console repair', cost: 2, level: 5, desc: 'Accept gaming consoles and VR headsets.', req: 'smd' },
  { id: 'printpro', name: 'Advanced printing', cost: 2, level: 6, desc: 'Printer upgrades and engineering filaments.', req: 'fdm' },
  { id: 'staff', name: 'Team management', cost: 2, level: 6, desc: 'Hire technicians.' },
  { id: 'contracts', name: 'Business contracts', cost: 2, level: 5, desc: 'Bulk, school and business contracts.' },
  { id: 'premium', name: 'Premium clients', cost: 3, level: 8, desc: 'Customers with bigger budgets and tougher faults.', req: 'contracts' },
];

export interface Tier { name: string; cost: number; level: number; rep: number; size: [number, number]; rent: number }
export const TIERS: Tier[] = [
  { name: 'Beginner repair desk', cost: 0, level: 1, rep: 0, size: [11, 9], rent: 12 },
  { name: 'Small electronics workshop', cost: 450, level: 3, rep: 30, size: [12, 9.5], rent: 22 },
  { name: 'Professional repair laboratory', cost: 1200, level: 5, rep: 45, size: [13.5, 10], rent: 38 },
  { name: 'PCB repair and manufacturing lab', cost: 2600, level: 7, rep: 55, size: [14.5, 10.5], rent: 60 },
  { name: '3D printing and engineering workshop', cost: 4800, level: 9, rep: 62, size: [15.5, 11], rent: 85 },
  { name: 'Advanced electronics and robotics lab', cost: 8500, level: 12, rep: 70, size: [17, 11.5], rent: 120 },
  { name: 'Established engineering business', cost: 15000, level: 15, rep: 80, size: [18.5, 12.5], rent: 170 },
];
export const xpFor = (level: number) => Math.round(90 * Math.pow(level, 1.45));

export interface Filament { id: string; name: string; nozzle: [number, number]; bed: [number, number]; density: number; color: string; warp: number; needs?: string; maxSpeed: number; blurb: string }
export const FILAMENTS: Filament[] = [
  { id: 'fil-pla', name: 'PLA', nozzle: [195, 220], bed: [50, 65], density: 1.24, color: '#e0793a', warp: 0.05, maxSpeed: 180, blurb: 'Easy and stiff. Good for enclosures.' },
  { id: 'fil-petg', name: 'PETG', nozzle: [225, 250], bed: [70, 85], density: 1.27, color: '#3f8fb5', warp: 0.12, maxSpeed: 120, blurb: 'Tough, handles heat.' },
  { id: 'fil-tpu', name: 'TPU', nozzle: [215, 235], bed: [40, 60], density: 1.21, color: '#b8c24a', warp: 0.08, maxSpeed: 45, blurb: 'Flexible. Print it slowly.' },
  { id: 'fil-abs', name: 'ABS', nozzle: [235, 255], bed: [90, 110], density: 1.04, color: '#d8d8d2', warp: 0.38, needs: 'hotend', maxSpeed: 150, blurb: 'Strong but warps without an enclosure.' },
  { id: 'fil-cf', name: 'CF nylon', nozzle: [260, 285], bed: [80, 100], density: 1.17, color: '#2c2f32', warp: 0.3, needs: 'hotend', maxSpeed: 120, blurb: 'Very stiff, premium parts.' },
];
export const MILESTONES: { id: string; name: string; desc: string; xp: number }[] = [
  { id: 'repair', name: 'First successful repair', desc: 'Return a device that passes inspection.', xp: 40 },
  { id: 'pcb', name: 'First PCB-level repair', desc: 'Replace or resolder a component on a board.', xp: 60 },
  { id: 'excellent', name: 'Flawless work', desc: 'Score 95 or more on a repair.', xp: 60 },
  { id: 'project', name: 'First engineering project', desc: 'Deliver a working student project.', xp: 80 },
  { id: 'print', name: 'First successful 3D print', desc: 'Collect a finished part from the printer.', xp: 50 },
  { id: 'hire', name: 'First employee', desc: 'Hire a technician.', xp: 60 },
  { id: 'contract', name: 'Contractor', desc: 'Complete a contract.', xp: 120 },
  { id: 'served10', name: 'Ten customers', desc: 'Serve 10 customers.', xp: 80 },
  { id: 'served100', name: 'First 100 customers', desc: 'Serve 100 customers.', xp: 500 },
  { id: 'tier3', name: 'Professional workshop', desc: 'Reach the professional repair laboratory.', xp: 200 },
  { id: 'tier6', name: 'Advanced engineering laboratory', desc: 'Reach the robotics lab.', xp: 500 },
];
export const JOURNAL: Record<string, { title: string; text: string }> = {
  potentiometer: { title: 'Potentiometers', text: 'A stick axis is a voltage divider: a wiper slides over a resistive track. At rest it sits near half the supply. When the track wears, the resting voltage shifts and the signal gets noisy.' },
  adc: { title: 'Analog inputs', text: 'A microcontroller turns a voltage into a number. On a 10-bit input, 0 to 5 V becomes 0 to 1023. A shifted voltage becomes a shifted number.' },
  'cold-joint': { title: 'Cold and cracked joints', text: 'A good joint is smooth and concave. A dull or ring-cracked joint makes intermittent contact, often only when the board flexes.' },
  continuity: { title: 'Continuity', text: 'Two points on the same net should read close to zero ohms. An open reading where a connection should exist means a broken joint or track.' },
  'usb-power': { title: 'USB power path', text: 'Power enters at the port as VBUS, passes the charger IC and reaches the battery. Measure each stage and you find where it stops.' },
  'short-circuit': { title: 'Short circuits', text: 'A shorted part pulls its rail towards ground. Resistance to ground drops to near zero and a bench supply hits its current limit.' },
  decoupling: { title: 'Decoupling capacitors', text: 'Small capacitors across the supply rails smooth fast current spikes. They are also the usual suspects when a rail is shorted.' },
  battery: { title: 'Battery health', text: 'Lithium cells lose capacity with cycles and age. Low resting voltage and swelling both mean it is time for a new one.' },
  corrosion: { title: 'Contamination', text: 'Residue conducts a little and corrodes a lot. Cleaning often fixes a fault without any new part.' },
  firmware: { title: 'Firmware faults', text: 'If every rail and clock is healthy, the program may be the problem. Logs and checksums tell you more than a meter.' },
  modules: { title: 'Module replacement', text: 'Some assemblies are cheaper to swap than to repair. Weigh part price against labour and reliability.' },
  connectors: { title: 'Connectors', text: 'Many dead devices only have a plug that worked loose. Reseating is free, so do it first.' },
  thermal: { title: 'Heat', text: 'Dust and dead fans cause shutdowns. A chip that is hot at idle is often failing.' },
  inductor: { title: 'Inductors', text: 'Boost converters store energy in an inductor to raise voltage. An open winding means no output at all.' },
  fuse: { title: 'Fuses', text: 'A good fuse reads near zero ohms and the same voltage on both ends. If only one side has voltage, it is open.' },
  storage: { title: 'Storage health', text: 'Drives count their own failures. Rising reallocated sectors mean the drive is on its way out.' },
  mosfet: { title: 'MOSFETs', text: 'Transistors used as switches. When they fail they usually short, taking the rail with them.' },
  electrolytic: { title: 'Electrolytic capacitors', text: 'They dry out with heat. A domed top or ripple on the supply gives them away.' },
  signals: { title: 'Reading signals', text: 'A multimeter shows averages. An oscilloscope shows whether a line is actually moving, how fast and how far.' },
  trace: { title: 'Broken tracks', text: 'A cut copper track can be bridged with fine wire. Prove it with continuity before and after.' },
  led: { title: 'LEDs', text: 'An LED needs a series resistor to limit current, and it only conducts one way round.' },
  regulator: { title: 'Voltage regulators', text: 'They turn a higher input into a steady lower output. Good input with no output means a dead regulator or a short after it.' },
  clock: { title: 'Clocks', text: 'Digital chips need a heartbeat. A crystal gives a clean sine wave. No clock, no program.' },
  divider: { title: 'Voltage dividers', text: 'Two resistors in series split a voltage in proportion to their values.' },
  pullup: { title: 'Pull-up resistors', text: 'A pull-up gives a line a defined level when nobody drives it. Without it, inputs float.' },
  i2c: { title: 'I2C bus', text: 'Two wires, many devices, each with an address. No ACK means nobody answered at that address.' },
  antenna: { title: 'Antennas', text: 'A radio without its antenna still works, just barely. Signal strength in dBm tells the story.' },
  amplifier: { title: 'Amplifiers', text: 'Follow the signal from input to output. The stage where it disappears is the faulty one.' },
};
