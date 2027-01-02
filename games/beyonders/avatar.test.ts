import { describe, expect, it } from 'vitest'
import * as T from 'three'
import { Avatar, Hands, idle, sculpt, stature, weaponShape, type Act, type Pose } from './avatar'
import { blades, cleanLook, colorSlots, partKeys, partOptions, presets, presetsFor, type Look } from './look'
import { powers, roles, type Role, type Side, type Tool } from './data'
import { npcLook } from './npc'
import { pieces } from './outfit-gear'
import { limpBodies } from './ragdoll'
import { fitKit, fromHex, fromHsv, hex, randomLook, toHsv } from './wardrobe-state'

const roleIds = Object.keys(roles) as Role[],
  tools: Tool[] = ['rifle', 'pistols', 'repeater', 'sniper', 'scatter', 'saber']
const triangles = (g: T.BufferGeometry) => g.index!.count / 3
function sound(g: T.BufferGeometry) {
  for (const [name, a] of Object.entries(g.attributes)) {
    const bad = (a.array as Float32Array).findIndex((v) => !Number.isFinite(v))
    expect(bad, name).toBe(-1)
  }
  g.computeBoundingBox()
  const s = g.boundingBox!.getSize(new T.Vector3())
  expect(s.y).toBeLessThan(3)
  expect(s.x).toBeLessThan(2.6)
}
const meshes = (a: { root: T.Object3D }) => {
  const list: T.Mesh[] = []
  a.root.traverseVisible((o) => o instanceof T.Mesh && list.push(o))
  return list
}
function valid(l: Look) {
  for (const k of partKeys) expect(partOptions(k)).toContain(l[k])
  for (const k of colorSlots)
    expect(Number.isInteger(l.colors[k]) && l.colors[k] >= 0 && l.colors[k] <= 0xffffff).toBe(true)
  for (const k of ['height', 'build', 'wear'] as const) expect(Number.isFinite(l[k])).toBe(true)
}

describe('looks', () => {
  it('turns hostile input into a valid look', () => {
    const junk: unknown[] = [
      null,
      7,
      'x',
      [],
      {
        species: 'dragon',
        hilt: {},
        torso: 3,
        height: Infinity,
        build: NaN,
        wear: '1',
        colors: 'red',
        blade: -1,
      },
      {
        height: 99,
        build: -5,
        wear: 1e9,
        colors: { skin: -1, hair: 1.5, eyes: 0x1000000, cape: '0', visor: null },
      },
      JSON.parse('{"__proto__":{"species":"droid"},"constructor":1,"helmet":"__proto__"}'),
    ]
    for (const role of roleIds)
      for (const v of junk) {
        const f = roles[role].faction,
          l = cleanLook(v, role, f)
        valid(l)
        expect(l.height).toBeGreaterThanOrEqual(0.85)
        expect(l.height).toBeLessThanOrEqual(1.15)
        if (blades[f].length) expect(blades[f].map((b) => b.color)).toContain(l.blade)
      }
  })
  it('makes outfits that fit the role from anything', () => {
    for (const role of roleIds)
      for (const v of [null, { tool: 'spoon', powers: ['choke', 'choke', 'push'] }, { powers: 4 }]) {
        const k = fitKit(v, role, roles[role].faction)
        expect(roles[role].tools).toContain(k.tool)
        expect(new Set(k.powers).size).toBe(2)
        for (const p of k.powers) expect(roles[role].powers).toContain(p)
      }
  })
  it('randomizes within the rules', () => {
    let n = 1
    const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647
    for (const role of roleIds) for (let i = 0; i < 60; i++) valid(randomLook(role, roles[role].faction, rnd))
  })
  it('converts colors both ways', () => {
    for (const c of [0, 0xffffff, 0x123456, 0xff8000, 0x00ff7f, 0x7f0010]) {
      expect(fromHsv(...toHsv(c))).toBe(c)
      expect(fromHex(hex(c))).toBe(c)
    }
    expect(fromHex('#abc')).toBe(0xaabbcc)
    expect(fromHex('nope')).toBe(null)
  })
})

describe('characters', () => {
  it('builds every option of every part, in full and for crowds', () => {
    for (const k of partKeys)
      for (const o of partOptions(k))
        for (const lite of [false, true]) {
          const { g } = sculpt(
            {
              ...presetsFor(k === 'hilt' ? 'seer' : 'trooper')[0].look,
              helmet: k === 'hair' || k === 'face' || k === 'beard' || k === 'species' ? 'none' : 'hood',
              [k]: o,
            } as Look,
            k === 'hilt' ? 'saber' : null,
            lite,
          )
          sound(g)
          expect(triangles(g), `${k} ${o} ${lite}`).toBeLessThan(lite ? 5000 : 23500)
          g.dispose()
        }
  }, 90000)
  it('keeps the presets inside the triangle budget', () => {
    for (const p of presets) {
      const tool = roles[p.roles[0]].tools[0],
        full = sculpt(p.look, tool).g,
        lite = sculpt(p.look, tool, true).g
      sound(full)
      sound(lite)
      // An open face with hair is the heaviest kind. Crowds draw about a dozen full models at most.
      expect(triangles(full), p.id).toBeLessThan(25000)
      expect(triangles(lite), p.id).toBeLessThan(5000)
    }
  }, 60000)
  it('draws one mesh, and a second one only for light', () => {
    const look = presetsFor('seer')[0].look,
      a = new Avatar(look, 'saber', { lite: true })
    expect(meshes(a)).toHaveLength(1)
    expect(a.blades).toHaveLength(0)
    for (let i = 0; i < 60; i++) a.pose({ ...idle, drawn: true }, 1 / 60, i / 60)
    expect(meshes(a)).toHaveLength(2)
    expect(a.blades).toHaveLength(1)
    expect(a.blades[0].base.distanceTo(a.blades[0].tip)).toBeGreaterThan(0.7)
    a.dispose()
  })
  it('shares geometry between equal silhouettes and recolors without a rebuild', () => {
    const look = presetsFor('trooper')[0].look,
      a = new Avatar(look, 'rifle', { lite: true }),
      b = new Avatar({ ...look, height: 1.1, colors: { ...look.colors, primary: 0xff0000 } }, 'rifle', {
        lite: true,
      }),
      shape = (v: Avatar) => meshes(v)[0].geometry
    expect(shape(a)).toBe(shape(b))
    const before = shape(a)
    a.set({ ...look, wear: 1, colors: { ...look.colors, accent: 0x00ff00 } }, 'rifle')
    expect(shape(a)).toBe(before)
    a.set({ ...look, helmet: 'none' }, 'rifle')
    expect(shape(a)).not.toBe(before)
    expect(b.height).toBeCloseTo(1.8 * stature({ ...look, height: 1.1 }))
    a.dispose()
    b.dispose()
  })
  it('stays finite through every act, state and weapon', () => {
    const acts: Act[] = [
        'none',
        'swing1',
        'swing2',
        'swing3',
        'block',
        'push',
        'freeze',
        'lightning',
        'choke',
        'throw',
        'reload',
        'rocket',
        'flame',
        'whip',
        'stim',
        'interact',
        'hail',
        'cheer',
        'wave',
        'dance',
        'talk',
        'beam',
      ],
      states: Partial<Pose>[] = [
        { speed: 6, dx: 0.7, dz: -0.7 },
        { speed: 3, dz: 1 },
        { speed: 4, dx: 0, dz: 0 },
        { air: true, vy: 12 },
        { air: true, vy: -30, jet: true },
        { crouch: true, aim: true, kick: 1, pitch: 1.5 },
        { pitch: -1.5 },
        { sit: 'chair' },
        { sit: 'bike' },
        { sit: 'turret' },
        { down: true },
        { held: 'choke' },
        { held: 'freeze' },
        { held: 'whip' },
        { held: 'cuffed' },
        { hurt: 1 },
        { down: true, aid: 0.5 },
        { down: true, speed: 1 },
        { down: true, dead: true },
        { rest: 'bench', seatY: 0.6 },
        { rest: 'floor' },
        { bare: true },
        { empty: true, bare: true },
        { act: 'interact', stoop: 'kneel' },
        { act: 'interact', stoop: 'low' },
        { heat: 1, act: 'reload' },
        { seeYaw: 1, seePitch: 0.3, calm: true },
      ]
    const out = new T.Vector3()
    for (const tool of [...tools, null]) {
      const look = { ...presetsFor('dread')[0].look, hilt: 'twin' as const },
        a = new Avatar(look, tool, { lite: true }),
        h = new Hands(look, tool)
      for (const s of [...acts.map((act) => ({ act })), ...states])
        for (let i = 0; i < 12; i++) {
          const p = { ...idle, drawn: true, ...s, actT: i * 0.06 }
          a.pose(p, i % 5 ? 1 / 60 : 0.3, i / 10)
          h.pose(p, 1 / 60, i / 10)
          for (const v of [a.muzzle(out), a.hand(-1, out), a.hand(1, out), h.muzzle(out)])
            expect(v.toArray().every(Number.isFinite), JSON.stringify([tool, s, i])).toBe(true)
          for (const b of (meshes(a)[0] as T.SkinnedMesh).skeleton.bones)
            if (!b.matrixWorld.elements.every(Number.isFinite))
              throw new Error(`not finite in ${JSON.stringify([tool, s, i])}`)
        }
      a.dispose()
      h.dispose()
    }
  }, 60000)
  it('models every weapon within its budget', () => {
    const look = presets[0].look
    for (const t of tools) {
      const g = weaponShape(look, t)
      sound(g)
      // Pistols come as a pair.
      expect(triangles(g) / (t === 'pistols' ? 2 : 1), t).toBeLessThan(2500)
    }
  })
  // Plays a list of states and reports the worst frames.
  function play(look: Look, tool: Tool | null, list: [number, Partial<Pose>][]) {
    const a = new Avatar(look, tool, { lite: true }),
      k = stature(look),
      bones = (meshes(a)[0] as T.SkinnedMesh).skeleton.bones,
      last = bones.map(() => new T.Vector3()),
      at = new T.Vector3()
    let t = 0,
      low = 9,
      jump = 0,
      hips = 0
    for (const [secs, s] of list)
      for (let i = 0; i < secs * 60; i++) {
        a.pose({ ...idle, ...s, actT: i / 60 }, 1 / 60, (t += 1 / 60))
        for (let b = 0; b < 16; b++) {
          at.setFromMatrixPosition(bones[b].matrixWorld)
          expect(at.toArray().every(Number.isFinite)).toBe(true)
          low = Math.min(low, at.y)
          if (t > 0.1) jump = Math.max(jump, at.distanceTo(last[b]))
          last[b].copy(at)
        }
        hips = last[0].y
      }
    a.dispose()
    return { low, jump, hips, k }
  }
  it('sits, kneels, falls and gets up again without a jump or a sunken limb', () => {
    for (const p of presets)
      for (const tool of [roles[p.roles[0]].tools[0], null]) {
        for (const s of [
          { rest: 'bench' },
          { rest: 'floor' },
          { act: 'interact', stoop: 'kneel' },
          { act: 'interact', stoop: 'low' },
          { bare: true },
          { down: true },
          { down: true, aid: 0.4 },
          { down: true, speed: 0.8 },
        ] as Partial<Pose>[]) {
          const r = play(p.look, tool, [
            [0.5, { drawn: true }],
            [2, s],
            [2, { drawn: true }],
          ])
          expect(r.low, JSON.stringify([p.id, s])).toBeGreaterThan(0)
          // No joint travels faster than about 15 m/s.
          expect(r.jump, JSON.stringify([p.id, s])).toBeLessThan(0.25)
          expect(r.hips).toBeGreaterThan(0.8)
        }
      }
  }, 90000)
  it('lies down when it dies, with or without a ragdoll, and stands after a respawn', () => {
    for (let n = 0; n < 14; n++) {
      const look = presets[n % presets.length].look,
        dead = { down: true, dead: true }
      const r = play(look, 'rifle', [
        [0.4, { drawn: true, speed: n % 2 ? 6 : 0 }],
        [6, dead],
      ])
      // The middle of a hand may sink a little into soft ground, never more.
      expect(r.low).toBeGreaterThan(-0.05)
      expect(r.hips).toBeLessThan(0.5)
    }
    // More bodies than ragdolls.
    const many = Array.from({ length: 16 }, () => new Avatar(presets[0].look, 'rifle', { lite: true }))
    for (let i = 0; i < 30; i++) for (const a of many) a.pose({ ...idle, drawn: true }, 1 / 60, i / 60)
    for (let i = 0; i < 400; i++)
      for (const a of many) a.pose({ ...idle, down: true, dead: true }, 1 / 60, 1 + i / 60)
    expect(limpBodies()).toBe(0)
    for (const a of many) {
      expect(a.asleep).toBe(true)
      a.pose(idle, 1 / 60, 9)
      expect(a.asleep).toBe(false)
      a.dispose()
    }
  }, 60000)
  it('keeps the face of everybody who can take a helmet off', () => {
    for (const p of presets)
      for (const lite of [false, true]) {
        const g = sculpt(p.look, null, lite, false, true).g
        sound(g)
        expect(triangles(g), p.id).toBeLessThan(lite ? 6000 : 25500)
        g.dispose()
      }
  }, 60000)
  it('brings the sight of every gun to the middle of the screen', () => {
    for (const t of tools) {
      if (t === 'saber') continue
      const h = new Hands(presets[0].look, t),
        a = new T.Vector3(),
        m = new T.Vector3()
      for (let i = 0; i < 120; i++) h.pose({ ...idle, drawn: true, aim: true }, 1 / 60, i / 60)
      const gun = h.weapon()
      a.fromArray(pieces[t].sight).applyMatrix4(gun)
      m.set(pieces[t].sight[0], pieces[t].sight[1], -20).applyMatrix4(gun)
      expect(Math.hypot(a.x, a.y), t).toBeLessThan(0.002)
      expect(Math.hypot(m.x, m.y), t).toBeLessThan(0.12)
      h.dispose()
    }
  })
})

describe('crowd', () => {
  it('dresses every kind for every side', () => {
    const kinds = [
      'trooper',
      'cyborg',
      'thug',
      'citizen',
      'bot',
      'sentry',
      'captain',
      'seer',
      'dread',
      'hunter',
      'keeper',
    ] as Parameters<typeof npcLook>[0][]
    for (const kind of kinds)
      for (const side of ['republic', 'separatist', 'hunter', 'free', 'pirate'] as Side[])
        for (let seed = 0; seed < 12; seed++) {
          const n = npcLook(kind, seed * 977, side)
          valid(n.look)
          expect(n.name.length).toBeGreaterThan(1)
          expect(n.tool === null || tools.includes(n.tool)).toBe(true)
          expect(npcLook(kind, seed * 977, side)).toEqual(n)
        }
  })
  it('knows every power', () => {
    for (const r of roleIds) for (const p of roles[r].powers) expect(powers[p]).toBeTruthy()
  })
})
