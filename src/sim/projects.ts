import { clamp, irange, pick, range, uid, type Rng } from '../core/rng';
import { LED_COLORS, newPart, PART_TYPES } from '../firmware/circuit';
import { boardOf, ledByColor, simulate, world, type Scenario, type Simulation, type World } from '../firmware/simulator';
import type { Diag } from '../firmware/compiler';
import { count, take, has, owns, pay, addRep, addXp, milestone, log, dequeue, abs, grng, toast, finishContract } from './game';
import { SKUS } from './catalog';
import type { Circuit, Customer, GameState, PlacedPart, ProjectState, Wire } from './types';

export interface Requirement { text: string; q: string; a: string; optional?: boolean }
export interface TestSpec { name: string; optional?: boolean; seconds: number; world?: Partial<World>; scenario?: Scenario; check: (s: Simulation, c: Circuit) => string | true }
export interface ProjectDef {
  id: string; name: string; needs?: string; diff: number; budget: number; board: 'uno' | 'esp32' | ''; idea: string; brief: string; reqs: Requirement[]; parts: Record<string, number>;
  box?: [number, number, number]; printOnly?: boolean; tests: TestSpec[]; solution: () => Circuit; code: string; starter: string; lesson: string; arena?: boolean;
}
const avg = (s: Simulation, id: string | undefined, a: number, b: number) => { const f = s.frames.filter(x => x.t >= a && x.t <= b); return id && f.length ? f.reduce((q, x) => q + (x.parts[id] ?? 0), 0) / f.length : 0; };
const share = (s: Simulation, a: number, b: number, fn: (p: Record<string, number>) => boolean) => { const f = s.frames.filter(x => x.t >= a && x.t <= b); return f.length ? f.filter(x => fn(x.parts)).length / f.length : 0; };
const first = (c: Circuit, t: string) => c.parts.find(p => p.type === t)?.id;
let auto = 0;
const W = (s: string): Wire[] => s.trim().split(/\s+/).map(p => { const i = p.indexOf('-'), a = p.slice(0, i), b = p.slice(i + 1); const col = /GND/.test(p) ? '#30363b' : /5V|3V3|VCC|12V/.test(p) ? '#c8402f' : ['#d9a520', '#3a8f5c', '#3b78b8', '#8a5bb0', '#d07a2d'][auto++ % 5]; return { a, b, color: col }; });
const uno = () => newPart('uno', 40, 250, 'mcu'), esp = () => newPart('esp32', 40, 250, 'mcu');
const STD = 'void setup() {\n  // Runs once at power-up\n  Serial.begin(115200);\n}\n\nvoid loop() {\n  // Runs forever\n  delay(10);\n}\n';

export const PROJECTS: ProjectDef[] = [
  {
    id: 'traffic', name: 'Model traffic light', diff: 1, budget: 62, board: 'uno', idea: 'I want a little traffic light for my model railway.', brief: 'Physics homework: a model traffic light with red, green and yellow LEDs that runs the full cycle by itself.',
    reqs: [{ text: 'Red, yellow and green LEDs', q: 'Which colours do you need?', a: 'All three: red, yellow and green.' }, { text: 'Cycle red, green, yellow, then red again', q: 'In what order should they light up?', a: 'Red, then green, then yellow, then red again.' }, { text: 'Red and green never on together', q: 'Anything that must never happen?', a: 'Red and green at the same time would be a disaster.' }, { text: 'No LED or pin overloaded', q: 'Should it run for months?', a: 'Yes, so please look after the LEDs.', optional: true }],
    parts: { uno: 1, led: 3, resistor: 3 }, box: [75, 60, 30], lesson: 'digitalWrite() switches a pin, delay() holds the state. Every LED needs its own resistor.',
    tests: [
      { name: 'Every light comes on during the cycle', seconds: 30, check: (s, c) => { const miss = ['red', 'yellow', 'green'].filter(k => { const id = ledByColor(c, k); return !id || !s.frames.some(f => f.parts[id] > 0.15); }); return miss.length ? `Never lit: ${miss.join(', ')}` : true; } },
      { name: 'Order is red, green, yellow', seconds: 40, check: (s, c) => { const ids = { r: ledByColor(c, 'red'), g: ledByColor(c, 'green'), y: ledByColor(c, 'yellow') }; let seq = ''; for (const f of s.frames) { const on = (Object.entries(ids) as [string, string][]).filter(([, id]) => id && f.parts[id] > 0.15).map(([k]) => k); if (on.length === 1 && seq[seq.length - 1] !== on[0]) seq += on[0]; } return /rgyrg/.test(seq) || /gyrgy/.test(seq) || /yrgyr/.test(seq) ? true : `Observed order: ${seq.slice(0, 9).split('').join(' ') || 'none'}`; } },
      { name: 'Red and green are never on together', seconds: 30, check: (s, c) => { const r = ledByColor(c, 'red'), g = ledByColor(c, 'green'); if (!r || !g) return 'Red or green LED missing'; return share(s, 0, 30, p => p[r] > 0.15 && p[g] > 0.15) > 0 ? 'Both were lit at the same time' : true; } },
      { name: 'Electrically safe', optional: true, seconds: 20, check: s => s.issues.find(i => /burnt|overload|Short/.test(i)) ?? true },
    ],
    solution: () => ({ parts: [uno(), ...['red', 'yellow', 'green'].flatMap((k, i) => [newPart('led', 70 + i * 90, 40, `led${i + 1}`, { color: LED_COLORS.indexOf(k) }), newPart('resistor', 60 + i * 90, 130, `r${i + 1}`)])], wires: W('mcu.D10-r1.1 r1.2-led1.A led1.K-mcu.GND2 mcu.D9-r2.1 r2.2-led2.A led2.K-mcu.GND2 mcu.D8-r3.1 r3.2-led3.A led3.K-mcu.GND2') }),
    code: 'const int RED = 10;\nconst int YELLOW = 9;\nconst int GREEN = 8;\n\nvoid show(int pin, unsigned long ms) {\n  digitalWrite(pin, HIGH);\n  delay(ms);\n  digitalWrite(pin, LOW);\n}\n\nvoid setup() {\n  pinMode(RED, OUTPUT);\n  pinMode(YELLOW, OUTPUT);\n  pinMode(GREEN, OUTPUT);\n}\n\nvoid loop() {\n  show(RED, 4000);\n  show(GREEN, 4000);\n  show(YELLOW, 1000);\n}\n',
    starter: 'const int RED = 10;\nconst int YELLOW = 9;\nconst int GREEN = 8;\n\nvoid setup() {\n  pinMode(RED, OUTPUT);\n  // TODO: configure the other two pins\n}\n\nvoid loop() {\n  digitalWrite(RED, HIGH);\n  delay(4000);\n  digitalWrite(RED, LOW);\n  // TODO: green, then yellow\n}\n',
  },
  {
    id: 'night', name: 'Automatic night light', diff: 1, budget: 58, board: 'uno', idea: 'Can you make a lamp for my little sister that knows when it is dark?', brief: 'Electronics class: a light sensor controls an LED. The LED is on in the dark and off in daylight.',
    reqs: [{ text: 'LED on when the room is dark', q: 'When should it switch on?', a: 'As soon as the room gets dark.' }, { text: 'LED off in daylight', q: 'Should it stay on in the morning?', a: 'No, off in daylight please.' }, { text: 'No flicker at dusk', q: 'What about dusk?', a: 'It should not flicker while the light changes.', optional: true }],
    parts: { uno: 1, led: 1, resistor: 2, ldr: 1 }, box: [75, 60, 35], lesson: 'An LDR and a fixed resistor form a voltage divider. analogRead() turns its midpoint into a number from 0 to 1023.',
    tests: [
      { name: 'Lights up in the dark', seconds: 4, world: { light: 6 }, check: (s, c) => avg(s, first(c, 'led'), 2, 4) > 0.15 ? true : 'LED stays dark at 6% light' },
      { name: 'Off in daylight', seconds: 4, world: { light: 90 }, check: (s, c) => first(c, 'led') && avg(s, first(c, 'led'), 2, 4) < 0.05 ? true : 'LED is on at 90% light' },
      { name: 'No flicker at dusk', optional: true, seconds: 12, world: { light: 80 }, scenario: (t, w) => { w.light = clamp(80 - t * 7 + (Math.floor(t * 10) % 2 ? 2.5 : -2.5), 2, 100); }, check: (s, c) => { const id = first(c, 'led'); let n = 0, l = false; for (const f of s.frames) { const on = (f.parts[id!] ?? 0) > 0.1; if (on !== l) n++; l = on; } return n === 0 ? 'Never switched on' : n <= 1 ? true : `Switched ${n} times`; } },
    ],
    solution: () => ({ parts: [uno(), newPart('led', 70, 40, 'led1', { color: 4 }), newPart('resistor', 60, 130, 'r1'), newPart('ldr', 360, 260, 'ldr1'), newPart('resistor', 340, 340, 'r2', { ohms: 10000 })], wires: W('mcu.D9-r1.1 r1.2-led1.A led1.K-mcu.GND2 mcu.5V-ldr1.1 ldr1.2-mcu.A0 r2.1-mcu.A0 r2.2-mcu.GND') }),
    code: 'const int LED = 9;\nbool on = false;\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n}\n\nvoid loop() {\n  int light = analogRead(A0);\n  // Two thresholds stop the lamp from flickering\n  if (light < 220) on = true;\n  if (light > 500) on = false;\n  digitalWrite(LED, on ? HIGH : LOW);\n  delay(50);\n}\n',
    starter: 'const int LED = 9;\n\nvoid setup() {\n  pinMode(LED, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  int light = analogRead(A0);\n  Serial.println(light);\n  // TODO: switch the LED depending on the light level\n  delay(100);\n}\n',
  },
  {
    id: 'parking', name: 'Parking distance alarm', diff: 2, budget: 88, board: 'uno', idea: 'My dad keeps hitting the garage wall. Can you help him?', brief: 'Technology course: measure distance with ultrasound. Warn with a buzzer and a red LED under 20 cm, show green when there is space.',
    reqs: [{ text: 'Buzzer and red LED below 20 cm', q: 'When should it warn?', a: 'Closer than 20 centimetres, with a loud beep and a red light.' }, { text: 'Green LED above 60 cm', q: 'What should it show when there is space?', a: 'A green light, from about 60 centimetres.' }, { text: 'Silent when there is space', q: 'Can it beep all the time?', a: 'Please no. Quiet when there is space.' }],
    parts: { uno: 1, sonar: 1, buzzer: 1, led: 2, resistor: 2 }, box: [80, 62, 40], lesson: 'Send a 10 microsecond pulse on TRIG, then pulseIn() on ECHO gives the travel time. Divide by 58 for centimetres.',
    tests: [
      { name: 'Warns at 12 cm', seconds: 4, world: { distance: 12 }, check: (s, c) => share(s, 1.5, 4, p => p[first(c, 'buzzer')!] > 0) < 0.2 ? 'The buzzer is silent' : share(s, 1.5, 4, p => p[ledByColor(c, 'red')!] > 0.15) < 0.2 ? 'The red LED is off' : true },
      { name: 'Quiet and green at 120 cm', seconds: 4, world: { distance: 120 }, check: (s, c) => share(s, 1.5, 4, p => p[first(c, 'buzzer')!] > 0) > 0.02 ? 'The buzzer is on' : share(s, 1.5, 4, p => p[ledByColor(c, 'green')!] > 0.15) < 0.8 ? 'The green LED is off' : true },
      { name: 'Reacts while the car approaches', seconds: 10, world: { distance: 150 }, scenario: (t, w) => { w.distance = Math.max(8, 150 - t * 18); }, check: (s, c) => share(s, 0, 4, p => p[ledByColor(c, 'red')!] > 0.15) > 0.05 ? 'Red came on too early' : share(s, 8.6, 10, p => p[ledByColor(c, 'red')!] > 0.15) < 0.2 ? 'Red did not come on in time' : true },
    ],
    solution: () => ({ parts: [uno(), newPart('sonar', 340, 60, 'sonar1'), newPart('buzzer', 460, 60, 'bz1'), newPart('led', 60, 40, 'led1', { color: 0 }), newPart('resistor', 50, 130, 'r1'), newPart('led', 160, 40, 'led2', { color: 2 }), newPart('resistor', 150, 130, 'r2')], wires: W('sonar1.VCC-mcu.5V sonar1.GND-mcu.GND sonar1.TRIG-mcu.D7 sonar1.ECHO-mcu.D6 bz1.+-mcu.D5 mcu.GND-bz1.- mcu.D10-r1.1 r1.2-led1.A led1.K-mcu.GND2 mcu.D9-r2.1 r2.2-led2.A led2.K-mcu.GND2') }),
    code: '#define TRIG 7\n#define ECHO 6\n#define BUZZER 5\n#define RED 10\n#define GREEN 9\n\nlong readCm() {\n  digitalWrite(TRIG, LOW);\n  delayMicroseconds(2);\n  digitalWrite(TRIG, HIGH);\n  delayMicroseconds(10);\n  digitalWrite(TRIG, LOW);\n  long us = pulseIn(ECHO, HIGH, 30000);\n  return us == 0 ? 400 : us / 58;\n}\n\nvoid setup() {\n  pinMode(TRIG, OUTPUT);\n  pinMode(ECHO, INPUT);\n  pinMode(BUZZER, OUTPUT);\n  pinMode(RED, OUTPUT);\n  pinMode(GREEN, OUTPUT);\n}\n\nvoid loop() {\n  long cm = readCm();\n  digitalWrite(GREEN, cm > 60);\n  digitalWrite(RED, cm < 20);\n  if (cm < 20) tone(BUZZER, 1800); else noTone(BUZZER);\n  delay(60);\n}\n',
    starter: '#define TRIG 7\n#define ECHO 6\n\nlong readCm() {\n  digitalWrite(TRIG, HIGH);\n  delayMicroseconds(10);\n  digitalWrite(TRIG, LOW);\n  return pulseIn(ECHO, HIGH, 30000) / 58;\n}\n\nvoid setup() {\n  Serial.begin(9600);\n  pinMode(TRIG, OUTPUT);\n  pinMode(ECHO, INPUT);\n}\n\nvoid loop() {\n  Serial.println(readCm());\n  // TODO: LEDs and buzzer\n  delay(100);\n}\n',
  },
  {
    id: 'plant', name: 'Self-watering plant', diff: 2, budget: 105, board: 'uno', idea: 'My plants always die when I visit my parents. Any ideas?', brief: 'Biology project: keep soil moisture in range by switching a small pump through a relay.',
    reqs: [{ text: 'Pump runs when moisture drops below 30%', q: 'When should it water?', a: 'When the soil gets dry, below about 30 percent.' }, { text: 'Pump stops before 70%', q: 'When should it stop?', a: 'Do not drown them. Stop well before 70 percent.' }, { text: 'Pump never powered by a GPIO pin', q: 'How long does it need to last?', a: 'All summer, so do not burn anything.' }],
    parts: { uno: 1, soil: 1, relay: 1, pump: 1 }, box: [90, 65, 40], lesson: 'A GPIO pin cannot feed a pump. The relay lets a small signal switch a large load.',
    tests: [
      { name: 'Waters dry soil', seconds: 6, world: { moisture: 15 }, check: (s, c) => share(s, 1, 3, p => p[first(c, 'pump')!] > 0) > 0.5 ? true : 'The pump does not run at 15% moisture' },
      { name: 'Leaves wet soil alone', seconds: 4, world: { moisture: 80 }, check: (s, c) => share(s, 1, 4, p => p[first(c, 'pump')!] > 0) > 0.02 ? 'The pump runs at 80% moisture' : first(c, 'pump') ? true : 'No pump in the circuit' },
      { name: 'Stops before 70%', seconds: 25, world: { moisture: 20 }, check: s => { const m = s.frames[s.frames.length - 1]?.world.moisture ?? 0; return m < 35 ? `Only reached ${m.toFixed(0)}%` : m > 70 ? `Overwatered to ${m.toFixed(0)}%` : true; } },
      { name: 'Electrically safe', seconds: 6, world: { moisture: 15 }, check: s => s.issues.find(i => /overload|Short|destroyed/.test(i)) ?? true },
    ],
    solution: () => ({ parts: [uno(), newPart('soil', 60, 60, 's1'), newPart('relay', 340, 80, 'rl1'), newPart('pump', 460, 220, 'pump1')], wires: W('s1.VCC-mcu.5V s1.GND-mcu.GND s1.AO-mcu.A0 rl1.VCC-mcu.5V rl1.GND-mcu.GND rl1.IN-mcu.D7 rl1.COM-mcu.5V rl1.NO-pump1.+ mcu.GND-pump1.-') }),
    code: 'const int RELAY = 7;\nbool watering = false;\n\nvoid setup() {\n  pinMode(RELAY, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  int percent = map(analogRead(A0), 0, 980, 0, 100);\n  if (percent < 30) watering = true;\n  if (percent > 50) watering = false;\n  digitalWrite(RELAY, watering);\n  Serial.println(percent);\n  delay(200);\n}\n',
    starter: 'const int RELAY = 7;\n\nvoid setup() {\n  pinMode(RELAY, OUTPUT);\n  Serial.begin(9600);\n}\n\nvoid loop() {\n  int percent = map(analogRead(A0), 0, 980, 0, 100);\n  Serial.println(percent);\n  // TODO: start and stop the pump\n  delay(200);\n}\n',
  },
  {
    id: 'weather', name: 'ESP32 weather station', needs: 'embedded', diff: 3, budget: 135, board: 'esp32', idea: 'I would love to see the weather on my desk without opening my phone.', brief: 'University lab: an ESP32 reads temperature and humidity, shows both on an LCD and reports over WiFi.',
    reqs: [{ text: 'LCD shows the current temperature', q: 'What should the display show?', a: 'The temperature, up to date.' }, { text: 'LCD shows humidity', q: 'Anything besides temperature?', a: 'Humidity too, please.' }, { text: 'Connects to WiFi and logs readings', q: 'Should it talk to anything?', a: 'It would be great if it connected to WiFi and logged the values.', optional: true }],
    parts: { esp32: 1, dht: 1, lcd: 1 }, box: [95, 62, 38], lesson: 'I2C needs only SDA and SCL. On the ESP32 those are GPIO 21 and 22. Watch out: the LCD needs 5 V.',
    tests: [
      { name: 'Displays 22 degrees', seconds: 7, world: { temp: 22.4, hum: 48 }, check: s => /2[123](\.|\D|$)/.test(s.frames[s.frames.length - 1]?.lcd.join(' ') ?? '') ? true : `LCD shows "${s.frames[s.frames.length - 1]?.lcd.join(' / ') || 'nothing'}"` },
      { name: 'Follows a temperature change', seconds: 14, world: { temp: 20, hum: 48 }, scenario: (t, w) => { w.temp = t < 5 ? 20 : 31; }, check: s => /3[012](\.|\D|$)/.test(s.frames[s.frames.length - 1]?.lcd.join(' ') ?? '') ? true : 'The reading is not updated' },
      { name: 'Displays humidity', seconds: 7, world: { temp: 22, hum: 67 }, check: s => /6[678](\.|\D|$)/.test(s.frames[s.frames.length - 1]?.lcd.join(' ') ?? '') ? true : 'No humidity value on the LCD' },
      { name: 'WiFi log', optional: true, seconds: 10, world: { temp: 25 }, check: s => /192\.168|onnected/.test(s.serialOut) && /2[456]/.test(s.serialOut) ? true : 'No connection message and reading in the serial log' },
    ],
    solution: () => ({ parts: [esp(), newPart('dht', 60, 60, 'dht1'), newPart('lcd', 340, 60, 'lcd1')], wires: W('dht1.VCC-mcu.3V3 dht1.GND-mcu.GND dht1.DATA-mcu.D4 lcd1.VCC-mcu.5V lcd1.GND-mcu.GND2 lcd1.SDA-mcu.D21 lcd1.SCL-mcu.D22') }),
    code: '#include <WiFi.h>\n#include <DHT.h>\n#include <LiquidCrystal_I2C.h>\n\nDHT dht(4, DHT22);\nLiquidCrystal_I2C lcd(0x27, 16, 2);\nbool reported = false;\n\nvoid setup() {\n  Serial.begin(115200);\n  WiFi.begin("workshop", "password");\n  dht.begin();\n  lcd.init();\n  lcd.backlight();\n}\n\nvoid loop() {\n  if (!reported && WiFi.status() == WL_CONNECTED) {\n    Serial.print("Connected: ");\n    Serial.println(WiFi.localIP());\n    reported = true;\n  }\n  float t = dht.readTemperature();\n  float h = dht.readHumidity();\n  if (!isnan(t)) {\n    lcd.setCursor(0, 0);\n    lcd.print("Temp: " + String(t, 1) + " C  ");\n    lcd.setCursor(0, 1);\n    lcd.print("Hum:  " + String(h, 0) + " %  ");\n    Serial.println(t);\n  }\n  delay(1000);\n}\n',
    starter: '#include <DHT.h>\n#include <LiquidCrystal_I2C.h>\n\nDHT dht(4, DHT22);\nLiquidCrystal_I2C lcd(0x27, 16, 2);\n\nvoid setup() {\n  Serial.begin(115200);\n  dht.begin();\n  lcd.init();\n  lcd.backlight();\n}\n\nvoid loop() {\n  float t = dht.readTemperature();\n  Serial.println(t);\n  // TODO: show temperature and humidity on the LCD\n  delay(1000);\n}\n',
  },
  {
    id: 'smarthome', name: 'Smart home controller', needs: 'embedded', diff: 3, budget: 150, board: 'esp32', idea: 'Can you build me a smart home system? Something with a light that just knows I am there.', brief: 'Final project: an ESP32 switches a hallway light with motion and a fan indicator with temperature.',
    reqs: [{ text: 'Relay (light) on within one second of motion', q: 'What should happen when you walk in?', a: 'The hallway light comes on right away.' }, { text: 'Light off again 5 to 15 seconds after motion ends', q: 'How long should the light stay on?', a: 'Around ten seconds after I am gone.' }, { text: 'Blue LED (fan) on above 28 degrees', q: 'Anything about the climate?', a: 'Turn on the fan above 28 degrees. A blue light is enough for the demo.' }, { text: 'Status messages on serial', q: 'Do you want to see what it is doing?', a: 'A status log would be nice.', optional: true }],
    parts: { esp32: 1, pir: 1, relay: 1, dht: 1, led: 1, resistor: 1 }, box: [105, 70, 40], lesson: 'Do not block with long delays. Remember when motion was last seen with millis() and compare.',
    tests: [
      { name: 'Light reacts to motion', seconds: 8, scenario: (t, w) => { w.motion = t > 3 && t < 5; }, check: (s, c) => { const r = first(c, 'relay')!; return share(s, 1, 2.9, p => p[r] > 0) > 0.05 ? 'The light is on without motion' : share(s, 4, 5, p => p[r] > 0) < 0.9 ? 'The light is not on within a second' : true; } },
      { name: 'Light times out', seconds: 24, scenario: (t, w) => { w.motion = t > 1 && t < 3; }, check: (s, c) => { const r = first(c, 'relay')!; return share(s, 5, 7.5, p => p[r] > 0) < 0.9 ? 'The light went off too early' : share(s, 19, 24, p => p[r] > 0) > 0.05 ? 'The light never goes off' : true; } },
      { name: 'Fan follows temperature', seconds: 16, world: { temp: 23 }, scenario: (t, w) => { w.temp = t < 7 ? 23 : 32; }, check: (s, c) => { const l = ledByColor(c, 'blue'); return !l ? 'No blue LED found' : share(s, 2, 6.9, p => p[l] > 0.05) > 0.05 ? 'The fan runs at 23 degrees' : share(s, 11, 16, p => p[l] > 0.05) < 0.8 ? 'The fan is off at 32 degrees' : true; } },
      { name: 'Status log', optional: true, seconds: 8, scenario: (t, w) => { w.motion = t > 2; }, check: s => s.serialOut.length > 20 ? true : 'Nothing on the serial port' },
    ],
    solution: () => ({ parts: [esp(), newPart('pir', 60, 50, 'pir1'), newPart('dht', 150, 50, 'dht1'), newPart('relay', 340, 70, 'rl1'), newPart('led', 480, 60, 'led1', { color: 3 }), newPart('resistor', 460, 150, 'r1', { ohms: 100 })], wires: W('pir1.VCC-mcu.5V pir1.GND-mcu.GND2 pir1.OUT-mcu.D18 dht1.VCC-mcu.3V3 dht1.GND-mcu.GND2 dht1.DATA-mcu.D4 rl1.VCC-mcu.5V rl1.GND-mcu.GND rl1.IN-mcu.D26 mcu.D27-r1.1 r1.2-led1.A led1.K-mcu.GND') }),
    code: '#include <DHT.h>\n\nconst int PIR = 18;\nconst int LIGHT = 26;\nconst int FAN = 27;\nconst unsigned long HOLD = 10000;\n\nDHT dht(4, DHT22);\nunsigned long lastMotion = 0;\nunsigned long lastRead = 0;\nbool seen = false;\n\nvoid setup() {\n  Serial.begin(115200);\n  pinMode(PIR, INPUT);\n  pinMode(LIGHT, OUTPUT);\n  pinMode(FAN, OUTPUT);\n  dht.begin();\n}\n\nvoid loop() {\n  unsigned long now = millis();\n  if (digitalRead(PIR) == HIGH) {\n    lastMotion = now;\n    seen = true;\n  }\n  digitalWrite(LIGHT, seen && now - lastMotion < HOLD);\n\n  if (now - lastRead > 2000) {\n    lastRead = now;\n    float t = dht.readTemperature();\n    digitalWrite(FAN, t > 28.0);\n    Serial.print("temp=");\n    Serial.println(t);\n  }\n  delay(20);\n}\n',
    starter: '#include <DHT.h>\n\nconst int PIR = 18;\nconst int LIGHT = 26;\nconst int FAN = 27;\nDHT dht(4, DHT22);\nunsigned long lastMotion = 0;\n\nvoid setup() {\n  Serial.begin(115200);\n  pinMode(PIR, INPUT);\n  pinMode(LIGHT, OUTPUT);\n  pinMode(FAN, OUTPUT);\n  dht.begin();\n}\n\nvoid loop() {\n  if (digitalRead(PIR) == HIGH) lastMotion = millis();\n  // TODO: light for 10 s after motion, fan above 28 degrees\n  delay(20);\n}\n',
  },
  {
    id: 'robot', name: 'Obstacle-avoiding robot', needs: 'robotics', diff: 4, budget: 230, board: 'uno', arena: true, idea: 'I need an obstacle-avoiding robot. It should explore my room by itself.', brief: 'Robotics course: a two-wheel robot that drives by itself and never touches an obstacle.',
    reqs: [{ text: 'Drives forward on its own', q: 'How should it move?', a: 'By itself. It should cover at least a metre and a half.' }, { text: 'Never touches an obstacle', q: 'What is around it?', a: 'Walls and boxes. It must not touch them.' }, { text: 'Keeps exploring for 30 seconds', q: 'How long should it run?', a: 'The demo takes half a minute.' }, { text: 'Covers more than 4 metres', q: 'Is speed important?', a: 'More than four metres in the demo would impress my professor.', optional: true }],
    parts: { uno: 1, l298n: 1, motor: 2, sonar: 1, battery: 1 }, box: [110, 90, 45], lesson: 'The L298N drives each motor with two inputs. Swap A and B and the wheel turns backwards. Battery and board must share ground.',
    tests: [
      { name: 'Drives forward', seconds: 5, check: s => { const a = s.world.arena!; return a.travelled > 25 ? true : `Moved ${a.travelled.toFixed(0)} cm`; } },
      { name: 'Avoids obstacles for 30 seconds', seconds: 30, check: s => { const a = s.world.arena!; const hit = s.frames.find(f => f.robot?.crashed); return hit ? `Collision after ${hit.t.toFixed(1)} s` : a.travelled < 150 ? `Only covered ${a.travelled.toFixed(0)} cm` : true; } },
      { name: 'Covers 4 metres', optional: true, seconds: 30, check: s => s.world.arena!.travelled > 400 && !s.world.arena!.crashed ? true : `Covered ${(s.world.arena!.travelled / 100).toFixed(1)} m` },
    ],
    solution: () => ({ parts: [uno(), newPart('sonar', 60, 60, 'sonar1'), newPart('l298n', 340, 150, 'drv'), newPart('motor', 330, 50, 'm1', { side: 0 }), newPart('motor', 430, 50, 'm2', { side: 1 }), newPart('battery', 360, 330, 'bat')], wires: W('sonar1.VCC-mcu.5V sonar1.GND-mcu.GND sonar1.TRIG-mcu.D7 sonar1.ECHO-mcu.D6 drv.OUT1-m1.A drv.OUT2-m1.B drv.OUT3-m2.A drv.OUT4-m2.B bat.+-drv.12V drv.GND-bat.- drv.GND-mcu.GND drv.ENA-mcu.D5 drv.ENB-mcu.D3 drv.IN1-mcu.D11 drv.IN2-mcu.D10 drv.IN3-mcu.D9 drv.IN4-mcu.D8') }),
    code: '#define TRIG 7\n#define ECHO 6\n#define ENA 5\n#define IN1 11\n#define IN2 10\n#define IN3 9\n#define IN4 8\n#define ENB 3\n\nlong readCm() {\n  digitalWrite(TRIG, HIGH);\n  delayMicroseconds(10);\n  digitalWrite(TRIG, LOW);\n  long us = pulseIn(ECHO, HIGH, 30000);\n  return us == 0 ? 400 : us / 58;\n}\n\nvoid drive(bool left, bool right, int speed) {\n  digitalWrite(IN1, left);\n  digitalWrite(IN2, !left);\n  digitalWrite(IN3, right);\n  digitalWrite(IN4, !right);\n  analogWrite(ENA, speed);\n  analogWrite(ENB, speed);\n}\n\nvoid setup() {\n  int outs[] = {TRIG, IN1, IN2, IN3, IN4, ENA, ENB};\n  for (int i = 0; i < 7; i++) pinMode(outs[i], OUTPUT);\n  pinMode(ECHO, INPUT);\n}\n\nvoid loop() {\n  if (readCm() < 34) {\n    drive(true, false, 150);   // spin on the spot\n    delay(180);\n  } else {\n    drive(true, true, 210);\n    delay(30);\n  }\n}\n',
    starter: '#define TRIG 7\n#define ECHO 6\n#define ENA 5\n#define IN1 11\n#define IN2 10\n#define IN3 9\n#define IN4 8\n#define ENB 3\n\nlong readCm() {\n  digitalWrite(TRIG, HIGH);\n  delayMicroseconds(10);\n  digitalWrite(TRIG, LOW);\n  return pulseIn(ECHO, HIGH, 30000) / 58;\n}\n\nvoid setup() {\n  int outs[] = {TRIG, IN1, IN2, IN3, IN4, ENA, ENB};\n  for (int i = 0; i < 7; i++) pinMode(outs[i], OUTPUT);\n  pinMode(ECHO, INPUT);\n}\n\nvoid loop() {\n  // TODO: drive forward, turn when readCm() is small\n}\n',
  },
  {
    id: 'arm', name: 'Robotic arm', needs: 'robotics', diff: 4, budget: 260, board: 'uno', idea: 'I want a robotic arm I can control with knobs.', brief: 'Mechatronics: three servos follow three potentiometers, joint by joint.',
    reqs: [{ text: 'Three servo joints: base, shoulder, elbow', q: 'How many joints?', a: 'Three: base, shoulder and elbow.' }, { text: 'Each joint follows its own knob', q: 'How do you want to control it?', a: 'One knob per joint, over the full range.' }, { text: 'Fast response', q: 'How quick should it be?', a: 'It should not lag behind my hand.', optional: true }],
    parts: { uno: 1, servo: 3, pot: 3 }, box: [100, 80, 45], lesson: 'map() converts 0 to 1023 into 0 to 180 degrees. One Servo object per joint.',
    tests: [
      { name: 'Joints follow their knobs', seconds: 5, scenario: (_t, w) => { setPots(w, [20, 50, 85]); }, check: (s, c) => armErr(s, c, [20, 50, 85], 12) },
      { name: 'Full range works', seconds: 8, scenario: (t, w) => { setPots(w, t < 4 ? [2, 98, 2] : [98, 2, 98]); }, check: (s, c) => armErr(s, c, [98, 2, 98], 14) },
      { name: 'Fast response', optional: true, seconds: 3, scenario: (t, w) => { setPots(w, t < 2 ? [50, 50, 50] : [80, 20, 70]); }, check: (s, c) => armErr(s, c, [80, 20, 70], 14) },
    ],
    solution: () => ({ parts: [uno(), ...[0, 1, 2].flatMap(i => [newPart('servo', 320 + i * 80, 60, `sv${i + 1}`, { joint: i }), newPart('pot', 320 + i * 70, 300, `pot${i + 1}`, { ch: i })])], wires: W([1, 2, 3].map(i => `sv${i}.VCC-mcu.5V sv${i}.GND-mcu.GND sv${i}.SIG-mcu.D${[9, 10, 11][i - 1]} pot${i}.VCC-mcu.5V pot${i}.GND-mcu.GND pot${i}.OUT-mcu.A${i - 1}`).join(' ')) }),
    code: '#include <Servo.h>\n\nServo base;\nServo shoulder;\nServo elbow;\n\nvoid setup() {\n  base.attach(9);\n  shoulder.attach(10);\n  elbow.attach(11);\n}\n\nvoid loop() {\n  base.write(map(analogRead(A0), 0, 1023, 0, 180));\n  shoulder.write(map(analogRead(A1), 0, 1023, 0, 180));\n  elbow.write(map(analogRead(A2), 0, 1023, 0, 180));\n  delay(15);\n}\n',
    starter: '#include <Servo.h>\n\nServo base;\n\nvoid setup() {\n  base.attach(9);\n}\n\nvoid loop() {\n  base.write(map(analogRead(A0), 0, 1023, 0, 180));\n  // TODO: shoulder and elbow\n  delay(15);\n}\n',
  },
  {
    id: 'case', name: 'Custom project enclosure', needs: 'fdm', diff: 2, budget: 78, board: '', printOnly: true, idea: 'My circuit is a mess of wires. Can you design a custom enclosure for my project?', brief: 'I have a finished circuit on a board of 82 x 56 x 24 mm and need a printed enclosure for the exhibition.',
    reqs: [{ text: 'Inside at least 82 x 56 x 24 mm', q: 'How big is your circuit?', a: 'The board is 82 by 56 millimetres, and 24 high.' }, { text: 'Print quality of 70 or better', q: 'Does it have to look good?', a: 'It is for an exhibition, so yes.' }], parts: {}, box: [82, 56, 24], tests: [], solution: () => ({ parts: [], wires: [] }), code: '', starter: '', lesson: 'Leave a few millimetres of clearance inside. Print the open side up so nothing needs supports.',
  },
];
function setPots(w: World, v: number[]) { const ids = (w as World & { potIds?: string[] }).potIds ?? []; ids.forEach((id, i) => { if (id) w.pots[id] = v[i]; }); }
function armErr(s: Simulation, c: Circuit, want: number[], tol: number): string | true { const l = s.frames[s.frames.length - 1]; for (let j = 0; j < 3; j++) { const id = c.parts.find(p => p.type === 'servo' && p.props.joint === j)?.id; if (!id) return `Joint ${j + 1} has no servo`; const a = l?.parts[id] ?? -99, t = want[j] * 1.8; if (Math.abs(a - t) > tol) return `Joint ${j + 1} is at ${a.toFixed(0)} degrees, expected ${t.toFixed(0)}`; } return true; }
export const project = (id: string) => PROJECTS.find(p => p.id === id)!;
export const projectUnlocked = (g: GameState, p: ProjectDef) => !p.needs || has(g, p.needs);
export const newArena = () => ({ w: 200, h: 140, x: 26, y: 70, a: 0.12, crashed: false, travelled: 0, walls: [{ x: 95, y: 52, w: 22, h: 26 }, { x: 150, y: 0, w: 18, h: 38 }, { x: 40, y: 112, w: 30, h: 28 }] });
export function testWorld(def: ProjectDef, c: Circuit, o: Partial<World> = {}): World { const w = world(o); (w as World & { potIds?: string[] }).potIds = [0, 1, 2].map(i => c.parts.find(p => p.type === 'pot' && p.props.ch === i)?.id ?? ''); if (def.arena) w.arena = newArena(); return w; }

export function runProjectTests(def: ProjectDef, files: Record<string, string>, c: Circuit): { tests: ProjectState['tests']; diags: Diag[]; issues: string[] } {
  const issues = new Set<string>(); let diags: Diag[] = [];
  const need = def.board && boardOf(c) !== def.board ? `This project needs an ${def.board === 'uno' ? 'Arduino Uno' : 'ESP32'}.` : '';
  const tests = def.tests.map(t => {
    if (need) return { name: t.name, ok: false, note: need, optional: !!t.optional };
    const { sim, diags: d } = simulate(files, c, t.seconds, testWorld(def, c, t.world), t.scenario); diags = d;
    if (!sim) return { name: t.name, ok: false, note: d.find(x => x.sev === 'error')?.msg ?? 'Compile error', optional: !!t.optional };
    sim.issues.forEach(i => issues.add(i)); if (sim.fault) return { name: t.name, ok: false, note: sim.fault, optional: !!t.optional };
    const r = t.check(sim, c); return { name: t.name, ok: r === true, note: r === true ? 'Passed' : r, optional: !!t.optional };
  });
  return { tests, diags, issues: [...issues] };
}

/* ---------- Business side ---------- */
export function makeProject(g: GameState, c: Customer, r: Rng, force?: string): ProjectState {
  const pool = PROJECTS.filter(p => projectUnlocked(g, p) && (!p.printOnly || owns(g, 'printer') || owns(g, 'proprinter')) && p.diff <= 1 + Math.ceil(g.level / 2)), fresh = pool.filter(p => !g.projects.some(q => q.template === p.id && q.status === 'active'));
  const d = force ? project(force) : pick(r, fresh.length ? fresh : pool), idea = !force && r() < 0.5;
  return { id: uid('prj'), template: d.id, name: d.name, customer: c.id, idea, budget: Math.round(d.budget * range(r, 0.92, 1.25) * (0.9 + g.rep / 400)), deadline: abs(g) + (3 + d.diff + irange(r, 0, 2)) * 1440, stage: 0, created: abs(g), asked: idea ? [] : d.reqs.map(q => q.text), circuit: { parts: [], wires: [] }, files: { 'main.ino': STD }, compiled: false, tests: [], assembled: false, status: 'offered', spent: 0, partsUsed: [], helped: false, needBox: !!d.printOnly || (owns(g, 'printer') && r() < 0.6) };
}
export function sandboxProject(g: GameState, id: string): ProjectState { const d = project(id); const p: ProjectState = { id: uid('prj'), template: id, name: d.name, idea: false, budget: 0, deadline: Infinity, stage: 0, created: abs(g), asked: d.reqs.map(q => q.text), circuit: { parts: [], wires: [] }, files: { 'main.ino': STD }, compiled: false, tests: [], assembled: false, status: 'active', spent: 0, partsUsed: [], helped: false, needBox: false }; g.projects.push(p); return p; }
export function acceptProject(g: GameState, id: string) { const p = g.projects.find(x => x.id === id)!; p.status = 'active'; if (p.customer) dequeue(g, p.customer); if (g.difficulty === 'learning') p.files['main.ino'] = project(p.template).starter || STD; toast(g, `Project accepted: ${p.name}`, 'good'); }
export function declineProject(g: GameState, id: string) { const p = g.projects.find(x => x.id === id)!; p.status = 'declined'; if (p.customer) dequeue(g, p.customer); addRep(g, -0.3); }
/** Parts the assembled project will consume, by sku. */
export function bom(p: ProjectState): Record<string, number> { const b: Record<string, number> = {}; for (const q of p.circuit.parts) { const s = PART_TYPES[q.type].sku; b[s] = (b[s] ?? 0) + 1; } if (p.circuit.parts.length) { b['pcb-blank'] = 1; b.header = 1; } return b; }
export function assemble(g: GameState, id: string): string | null {
  const p = g.projects.find(x => x.id === id)!; if (p.assembled) return 'Already assembled.'; if (!p.circuit.parts.length) return 'Design the circuit first.';
  const b = bom(p), miss = Object.entries(b).filter(([s, n]) => count(g, s) < n); if (miss.length) return `Missing parts: ${miss.map(([s, n]) => `${SKUS[s].name} x${n - count(g, s)}`).join(', ')}`;
  for (const [s, n] of Object.entries(b)) { take(g, s, n); p.spent += SKUS[s].price * n; p.partsUsed.push(`${SKUS[s].name} x${n}`); } p.assembled = true; return null;
}
export function boxFits(p: ProjectState, part?: { inner?: [number, number, number]; dims: [number, number, number] }): boolean { const need = project(p.template).box; if (!need || !part?.inner) return false; const a = [...part.inner].slice(0, 2).sort((x, y) => y - x), n = [need[0], need[1]].sort((x, y) => y - x); return a[0] >= n[0] && a[1] >= n[1] && part.inner[2] >= need[2]; }
export function projectReady(g: GameState, p: ProjectState): string | null {
  const d = project(p.template), box = g.printed.find(x => x.id === p.enclosure);
  if (!d.printOnly) { if (!p.assembled) return 'Assemble the project first.'; if (!p.tests.length) return 'Run the final tests first.'; }
  if (p.needBox && !box) return 'The customer expects a printed enclosure.'; return null;
}
export function deliverProject(g: GameState, id: string): { text: string; stars: number; paid: number } {
  const p = g.projects.find(x => x.id === id)!, d = project(p.template), box = g.printed.find(x => x.id === p.enclosure);
  const must = p.tests.filter(t => !t.optional), opt = p.tests.filter(t => t.optional), fits = boxFits(p, box);
  const func = d.printOnly ? (fits ? 1 : 0) : must.length ? must.filter(t => t.ok).length / must.length : 0, extra = opt.length ? opt.filter(t => t.ok).length / opt.length : 0.5;
  const boxQ = p.needBox ? (box ? (fits ? box.quality / 100 : 0.2) : 0) : box && fits ? 1 : 0.8, late = Math.max(0, Math.ceil((abs(g) - p.deadline) / 1440));
  const score = Math.round(clamp(func * (func === 1 ? 0.7 : 0.45) + extra * 0.12 + boxQ * 0.18 - late * 0.08 - (p.helped ? 0.03 : 0)) * 100), ok = func === 1 && score >= 60;
  const paid = ok ? Math.round(p.budget * (score >= 95 ? 1.12 : score >= 80 ? 1 : 0.85) * Math.max(0.5, 1 - late * 0.1)) : 0, stars = !ok ? (func > 0.5 ? 2 : 1) : score >= 92 ? 5 : score >= 78 ? 4 : 3;
  const c = p.customer ? g.customers[p.customer] : undefined; p.status = 'delivered'; const con = p.contract ? g.contracts.find(x => x.id === p.contract) : undefined;
  if (con) { if (ok) con.done++; else con.failed++; finishContract(g, con); } else if (paid) pay(g, paid, 'Projects', p.name);
  if (ok) { g.stats.projects++; milestone(g, 'project'); addXp(g, 30 + d.diff * 28); } else g.stats.failed++;
  if (g.mode !== 'sandbox') { addRep(g, (stars - 2.5) * 1.8); g.stats.served++; g.stats.satisfaction.push(score / 100); }
  const bad = must.find(t => !t.ok), text = ok ? (stars === 5 ? 'This is better than I imagined! My professor will love it.' : 'It does everything I asked for. Thank you!') : d.printOnly ? 'My circuit does not fit inside this.' : `It fails the demo: ${bad?.note ?? 'not working'}.`;
  if (c) { c.visits++; c.mood = score / 100; c.history.push({ day: g.day, what: p.name, score }); dequeue(g, c.id); g.reviews.unshift({ id: uid('rv'), name: c.name, stars, day: g.day, text: ok ? `They built my ${p.name.toLowerCase()} and explained how it works.` : `My ${p.name.toLowerCase()} did not work at the presentation.` }); }
  if (box) g.printed = g.printed.filter(x => x.id !== box.id);
  log(g, { kind: 'project', title: p.name, who: c?.name ?? 'Sandbox', faults: [], work: p.tests.map(t => `${t.ok ? 'Pass' : 'Fail'}: ${t.name}`), score, income: paid, expense: p.spent, feedback: text }); if (g.mode !== 'sandbox') void grng(g);
  return { text, stars, paid };
}
export const partsFor = (d: ProjectDef): [string, number][] => Object.entries(d.parts);
export type { PlacedPart };
