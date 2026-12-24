import { City } from '../src/sim/citizens.ts';

const city = new City();
const citizens = city.citizens.map(c => ({
  citizenId: 'citizen_' + String(c.id + 1).padStart(3, '0'),
  agentId: 'agent_' + String(c.id + 1).padStart(3, '0'),
  id: c.id,
  name: c.name,
  x: c.x,
  z: c.z,
  yaw: c.yaw,
  phase: c.phase,
  walk: c.walk,
  speed: c.speed,
  scale: c.scale,
  cower: c.cower,
  activity: c.activity,
  goal: c.goal,
  doing: c.doing,
  vendor: c.vendor,
  job: c.job,
  home: c.home,
  place: c.place,
  traits: { ...c.traits },
  needs: { ...c.needs },
  trust: c.trust,
  wary: c.wary,
  friends: [...c.friends],
  alarm: c.alarm ? { ...c.alarm } : null,
  afraidUntil: c.afraidUntil,
  appearanceSeed: (913 + c.id * 104729) >>> 0,
  revision: 1
}));

process.stdout.write(JSON.stringify(citizens));
