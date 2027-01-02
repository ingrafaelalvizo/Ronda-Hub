// Things on a deck that glow: displays, holograms, and the traffic and gunfire outside a hangar.
import * as T from 'three'
import { rng } from '../common/net'
import type { Plan, Theme } from './decks'
import { stillShip } from './ship'

// Live displays and force fields, all in one additive draw.
export const screenMaterial = (time: { value: number }, power: { value: number }) =>
  new T.ShaderMaterial({
    uniforms: { time, power },
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    vertexShader: `attribute vec3 kind; attribute vec3 color; varying vec2 u; varying vec3 k, c;
      void main(){ u = uv; k = kind; c = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
    fragmentShader: `uniform float time, power; varying vec2 u; varying vec3 k, c;
      float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float line(float d, float w){ float a = fwidth(d) + 1e-5; return 1. - smoothstep(w, w + a * 1.5, abs(d)); }
      void main(){
        vec2 p = u; float t = time + k.z * 3., a = 0.; vec2 m = (p - .5) * vec2(k.y, 1.); vec3 hue = c;
        if (k.x < .5) {
          vec2 g = vec2(p.x * 9. * k.y, p.y * 11.); float row = floor(g.y), l = .35 + .55 * h(vec2(row, floor(t * .25) + k.z));
          a = step(.3, fract(g.y)) * step(.08, p.x) * step(p.x, l) * step(.22, h(vec2(floor(g.x * 1.6), row + floor(t * .25)))) * .9;
          if (row > 8.5) { a = step(.25, fract(g.y)) * step(.06, p.x) * step(p.x, .6); hue = mix(c, vec3(1.), .4); }
          a *= step(1. - p.y, fract(t * .125) * 5.);
        } else if (k.x < 1.5) {
          float w = .5 + .2 * sin(p.x * 14. + t * 3.) * sin(p.x * 5. - t) + .1 * step(.86, fract(p.x * 1.5 - t * .4)) * sin(p.x * 90.);
          a = line(p.y - w, .012) + .18 * line(fract(p.x * 8.) - .5, .02) + .18 * line(fract(p.y * 5.) - .5, .02);
        } else if (k.x < 2.5) {
          float r = length(m), q = atan(m.y, m.x);
          a = line(r - .44, .008) + .6 * line(r - .3, .006) + .4 * line(r - .16, .005) + .25 * (line(m.x, .003) + line(m.y, .003)) * step(r, .46);
          a += step(r, .44) * pow(fract((q - t * .8) / 6.2832), 5.) * .55;
          for (int i = 0; i < 4; i++) { vec2 s = vec2(h(vec2(float(i), k.z)), h(vec2(k.z, float(i) + 3.))) - .5; a += smoothstep(.03, .012, length(m - s * .7)) * (.5 + .5 * sin(t * 2. + float(i))); }
        } else if (k.x < 3.5) {
          float n = floor(p.x * 12.), v = .2 + .6 * h(vec2(n, floor(t * 1.4))) * (.6 + .4 * sin(t + n));
          a = step(.18, fract(p.x * 12.)) * step(p.y, v) * step(.25, fract(p.y * 16.)); hue = mix(c, vec3(1., .5, .2), step(.66, p.y));
        } else if (k.x < 4.5) {
          vec2 q = vec2(p.x * k.y, p.y) * 9.; float e = min(min(p.x, 1. - p.x) * k.y, min(p.y, 1. - p.y));
          float w = sin(q.y * 2. + t * 1.5 + sin(q.x + t) * 1.2) * .5 + .5;
          a = .02 + .022 * pow(w, 4.) + .5 * exp(-e * 26.);
        } else if (k.x > 5.5) {
          // A column of light over a place where something can be done.
          float s = abs(p.x - .5) * 2.; a = (1. - p.y) * (1. - p.y) * (.16 * (1. - s * s) + .22 * smoothstep(.86, .97, s) * step(s, .995));
          a *= .8 + .2 * step(.5, fract(p.y * 7. - t * .5));
        } else {
          for (int i = 0; i < 16; i++) { float f = float(i); vec2 s = vec2(h(vec2(f, 1.7)), h(vec2(f, 5.1))) - .5; s.x *= k.y; s.x = sin(t * .15 + s.x * 9.) * .44 * k.y; s.y *= .82;
            a += smoothstep(.022, .008, length(m - s)) * 1.3 + .1 * line(length(m - s) - .035, .002); }
          float r = length(m / vec2(k.y * .48, .48)); a += .35 * line(length(m - vec2(0., .02)) - .13, .006) + smoothstep(.13, .05, length(m - vec2(0., .02))) * .5;
          a += .22 * line(length(m * vec2(1., 3.2)) - .3, .012) + .16 * line(length(m * vec2(1., 3.2)) - .48, .012); a *= smoothstep(1.15, .8, r);
        }
        if (k.x < 3.5) { a += .05; a *= .82 + .18 * sin(p.y * 260.); }
        a *= .93 + .07 * sin(time * 31. + k.z);
        gl_FragColor = vec4(hue * a * 1.5 * power, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
export const holoMaterial = (time: { value: number }, power: { value: number }) =>
  new T.ShaderMaterial({
    uniforms: { time, power },
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `attribute vec3 color; varying vec3 c, n, e; varying float y;
      void main(){ c = color; vec4 m = modelViewMatrix * vec4(position, 1.); y = position.y; n = normalMatrix * normal; e = -m.xyz; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform float time, power; varying vec3 c, n, e; varying float y;
      void main(){ float f = 1. - abs(dot(normalize(n), normalize(e))); float s = .72 + .28 * sin(y * 90. - time * 5.);
        gl_FragColor = vec4(c * (.16 + .8 * f * f) * s * (.94 + .06 * sin(time * 23.)) * power, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })

// The view out of a hangar: a fleet at anchor, lanes of small craft and guns far away. Two draws.
export class Sky {
  root = new T.Group()
  private own: { dispose(): void }[] = []
  constructor(time: { value: number }, at: NonNullable<Plan['mouth']>, theme: Theme) {
    const rand = rng(91),
      red = theme === 'synod',
      P: number[] = [],
      D: number[] = [],
      K: number[] = [],
      C: number[] = [],
      col = new T.Color(),
      add = (
        x: number,
        y: number,
        z: number,
        dx: number,
        dy: number,
        dz: number,
        size: number,
        kind: number,
        hue: number,
      ) => {
        P.push(x, y, z)
        D.push(dx, dy, dz)
        K.push(size, rand() * 50, kind)
        col.setHex(hue)
        C.push(col.r, col.g, col.b)
      }
    // Craft in lanes, in pairs of engine and warning light.
    for (let lane = 0; lane < 5; lane++)
      for (let i = 0; i < 16; i++) {
        const y = -60 + lane * 46 + rand() * 8,
          z = at.z - 260 - lane * 130 - rand() * 30,
          s = lane % 2 ? 1 : -1
        add(
          0,
          y,
          z,
          s * (1400 + lane * 300),
          0,
          0,
          2.6 + rand() * 2,
          0,
          lane % 2 ? 0xffd9a8 : red ? 0xff8a6a : 0xa8d4ff,
        )
      }
    for (let i = 0; i < 26; i++)
      add(
        (rand() - 0.5) * 2600,
        -180 + rand() * 520,
        at.z - 1500 - rand() * 900,
        0,
        0,
        0,
        30 + rand() * 50,
        1,
        i % 3 ? 0xffb070 : 0xff6a50,
      )
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(P, 3))
    g.setAttribute('way', new T.Float32BufferAttribute(D, 3))
    g.setAttribute('kind', new T.Float32BufferAttribute(K, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(C, 3))
    const m = new T.ShaderMaterial({
      uniforms: { time },
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `attribute vec3 way, kind, color; uniform float time; varying vec3 c; varying float b;
        void main(){ vec3 p = position; b = 1.;
          if (kind.z < .5) p += way * (fract(time * .012 + kind.y) - .5);
          else { float f = fract(time * .21 + kind.y); b = step(f, .09) * (1. - f / .09) * step(.5, fract(kind.y * 7.3 + floor(time * .21 + kind.y) * .618)); }
          c = color; vec4 v = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v;
          gl_PointSize = b > 0. ? clamp(kind.x * projectionMatrix[1][1] * 540. / -v.z, 1.6, 90.) : 0.; }`,
      fragmentShader: `varying vec3 c; varying float b; void main(){ float d = length(gl_PointCoord - .5) * 2.;
          gl_FragColor = vec4(c * b * (exp(-d * d * 7.) * 1.6 + .6 * smoothstep(.3, .1, d)) * step(d, 1.), 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    })
    const dots = new T.Points(g, m)
    dots.frustumCulled = false
    dots.renderOrder = 2
    this.root.add(dots)
    this.own.push(g, m)
    // Big ships as dark shapes with lit windows and a rim of planet light.
    const hull = red ? 'leviathan' : theme === 'concord' ? 'citadel' : 'liner',
      body = stillShip(
        hull,
        {
          base: red ? 0x2c2d31 : 0x66707a,
          second: 0x23272c,
          accent: red ? 0x7a1a14 : 0x2b4f86,
          glow: red ? 0xff5a30 : 0xa8d8ff,
          pattern: 'plain',
          wear: 0.5,
          decal: 0,
        },
        true,
      ),
      far = new T.ShaderMaterial({
        vertexShader: `attribute vec3 color, surf; varying vec3 c, n; varying float g;
          void main(){ c = color; g = surf.z; n = mat3(modelMatrix * instanceMatrix) * normal; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.); }`,
        fragmentShader: `varying vec3 c, n; varying float g; void main(){ vec3 N = normalize(n);
            float key = max(0., dot(N, normalize(vec3(-.7, .45, .5))));
            gl_FragColor = vec4(c * (.03 + key * .9) + c * g * .8, 1.);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      }),
      fleet = new T.InstancedMesh(body, far, 5),
      e = new T.Object3D()
    body.computeBoundingSphere()
    const k = 150 / body.boundingSphere!.radius
    ;[
      [-330, 70, 620, 1.1, 1],
      [420, 150, 900, -1.35, 1.3],
      [120, -130, 760, 1.5, 0.8],
      [-640, 210, 1300, 0.7, 1.5],
      [760, -60, 1500, -0.8, 1.6],
    ].forEach(([x, y, z, yaw, s], i) => {
      e.position.set(x, y, at.z - z)
      e.rotation.set(0, yaw, 0)
      e.scale.setScalar(s * k)
      e.updateMatrix()
      fleet.setMatrixAt(i, e.matrix)
    })
    fleet.frustumCulled = false
    this.root.add(fleet)
    this.own.push(body, far, fleet)
  }
  dispose() {
    for (const o of this.own) o.dispose()
  }
}
