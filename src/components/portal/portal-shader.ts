/**
 * Hero portal shader'ı · GLSL ES 3.0 (WebGL2).
 *
 * Uniform'lar:
 *   uProgress  0→1 scroll ilerlemesi (ScrollTrigger scrub → Lenis)
 *   uBack      0→1 girdaptan geri çıkış; halkalar merkeze doğru uzaklaşır
 *   uAnchorScr portalın ekrandaki yeri (uv, 0..1, yukarı)
 *   uAnchorTex portalın dokudaki yeri (uv, 0..1, yukarı)
 *
 * Aşamalar: cover kırpım → merkeze zoom + swirl → radyal blur →
 * chromatic aberration → prosedürel tünel karışımı → vignette.
 */

export const PORTAL_VERTEX = /* glsl */ `
out vec2 vUv;
void main() {
  // three ShaderMaterial vertex prefix'i \`position\` attribute'unu enjekte eder.
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const PORTAL_FRAGMENT = /* glsl */ `
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTex;
uniform vec2  uRes;
uniform float uProgress;
uniform float uBack;
uniform float uTime;
uniform vec2  uPointer;
uniform vec2  uAnchorScr;
uniform vec2  uAnchorTex;
uniform float uTexAspect;
uniform float uHasTex;

const float PI = 3.14159265359;
const vec3 AMBER  = vec3(0.910, 0.725, 0.408);
const vec3 VIOLET = vec3(0.430, 0.610, 0.740);
const vec3 DEEP   = vec3(0.047, 0.067, 0.086);

float easeInCubic(float t) { return t * t * t; }
float easeInOut(float t) { return t * t * (3.0 - 2.0 * t); }

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
    mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * vnoise(p);
    p = p * 2.02 + 17.0;
    a *= 0.5;
  }
  return v;
}

vec3 sampleTex(vec2 uv) {
  if (uHasTex < 0.5) return DEEP;
  vec2 edge = min(uv, 1.0 - uv);
  float inside = smoothstep(0.0, 0.012, min(edge.x, edge.y));
  return mix(DEEP, texture(uTex, uv).rgb, inside);
}

/**
 * Bitmap aşaması: cover kırpım → zoom → swirl → radyal blur → aberration.
 *
 * Ekran uv'si önce dokuyla aynı en-boy oranına sıkıştırılır: böylece doku
 * hiçbir eksende gerilmez, daire daire kalır. Cover ölçeği her iki eksende
 * aynıdır (tekdüze büyütme), kenarlarda bant/gerilme oluşmaz.
 */
float coverScale(float screenAspect) {
  return max(screenAspect / uTexAspect, 1.0);
}

vec3 bitmapStage(vec2 s, float p, float screenAspect, out float radial) {
  float scale = coverScale(screenAspect);

  float zoom = mix(1.0, 15.0, easeInCubic(p));

  vec2 d = s - uAnchorScr;
  vec2 da = d * vec2(screenAspect, 1.0);
  radial = length(da);

  float swirlAmt = mix(0.0, 3.6, smoothstep(0.03, 0.72, p));
  float falloff = 1.0 - smoothstep(0.0, 1.05, radial);
  float ang = atan(da.y, da.x) + swirlAmt * falloff * falloff + uTime * 0.05 * p;
  da = vec2(cos(ang), sin(ang)) * radial;
  vec2 dsw = da / vec2(screenAspect, 1.0);

  vec2 drift = uPointer * 0.012 * (1.0 - p);

  // Cover kırpımını ekran ve doku en-boy oranlarıyla aynı ölçekte tut.
  vec2 crop = vec2(screenAspect / uTexAspect, 1.0) / scale;
  vec2 base = uAnchorTex + (dsw + drift) * crop / (zoom * 1.085);

  float blurAmt = mix(0.0006, 0.11, easeInCubic(p)) * smoothstep(0.02, 0.55, radial);
  vec3 acc = vec3(0.0);
  float wsum = 0.0;
  vec2 dir = normalize(dsw + 1e-5);
  vec2 toTex = crop / (zoom * 1.085);
  for (int i = 0; i < 10; i++) {
    float k = float(i) / 9.0;
    float w = 1.0 - k * 0.55;
    acc += sampleTex(base + dir * k * blurAmt * toTex) * w;
    wsum += w;
  }
  vec3 col = acc / max(wsum, 0.0001);

  float ab = (0.0009 + p * 0.0042) * smoothstep(0.05, 0.75, radial);
  vec2 abOff = normalize(dsw + 1e-5) * ab * toTex;
  vec3 shifted = vec3(
    sampleTex(base + abOff).r,
    col.g,
    sampleTex(base - abOff).b
  );
  col = mix(col, shifted, smoothstep(0.12, 0.85, radial) * 0.7);

  float halo = exp(-pow(abs(radial - 0.30) * 7.0, 2.0));
  col += AMBER * halo * 0.20 * (1.0 - easeInCubic(p));

  float heat = smoothstep(0.25, 0.9, p);
  col = mix(col, col * 0.55 + VIOLET * 0.22 + AMBER * 0.10, heat * 0.7);

  return col;
}

/**
 * Gürültü açıya göre periyodik değildir; atan() ±π'de sarınca solda yatay bir
 * dikiş kalırdı. Yalnızca dikişe yaklaşan dilimde (seam > 0) değer, bir tur
 * önceki açının değerine kaydırılır. Diğer açılarda görüntü aynı kalır.
 */
float seamlessFbm(vec2 at, float turn, float seam) {
  float value = fbm(at);
  return seam > 0.0 ? mix(value, fbm(vec2(at.x - turn, at.y)), seam) : value;
}

/** Prosedürel tünel: halkalar + girdap noise, amber/mor. */
vec3 tunnelStage(vec2 s, float p, float screenAspect, float radial) {
  float depth = easeInCubic(clamp((p - 0.28) / 0.72, 0.0, 1.0));

  vec2 d = (s - uAnchorScr) * vec2(screenAspect, 1.0);
  float r = max(radial, 0.0008);
  // Geri çıkarken desen, uzaklaşan bir tünel gibi merkeze doğru küçülür
  float far = r * exp(uBack * 2.6);
  float ang = atan(d.y, d.x);

  float spin = ang + uTime * 0.10 + depth * 1.5 - uBack * 1.8;
  float seam = smoothstep(PI - 0.9, PI, ang);

  float ringPhase = log(far) * 7.5 + depth * 14.0 + seamlessFbm(vec2(spin * 0.9, depth * 2.2), PI * 1.8, seam) * 3.2;
  float rings = smoothstep(-0.15, 0.95, sin(ringPhase));

  float n = seamlessFbm(vec2(spin * 2.1 + far * 4.0, far * 5.5 - depth * 6.0), PI * 4.2, seam);
  float n2 = seamlessFbm(vec2(spin * 1.2 - far * 7.0, depth * 3.0), PI * 2.4, seam);

  float core = 1.0 - smoothstep(0.0, 0.34, r);
  float edge = smoothstep(0.02, 0.55, r);

  vec3 tint = mix(VIOLET, AMBER, smoothstep(0.15, 0.85, n * 0.7 + n2 * 0.5));
  // Toplam parlaklık 1.0 civarında tutulur; beyaza doyum engellenir.
  vec3 col = tint * (rings * 0.42 + n * 0.50) * (0.28 + edge * 0.85);
  col += AMBER * core * 0.62 * (0.6 + depth * 0.4);
  col += VIOLET * n2 * 0.26;
  col += AMBER * pow(rings, 5.0) * 0.30 * edge;
  col += VIOLET * pow(1.0 - rings, 6.0) * 0.12 * edge;
  col = min(col, vec3(1.06));

  col *= mix(1.0, 0.94, depth);
  return col;
}

void main() {
  // Pin'li hero: ScrollTrigger ilerlemesini 0.92'ye sıkıştır, son %8'i
  // "merkezde erime" geçişine bırak. Böylece son evre okunur kalır.
  float p = clamp(uProgress, 0.0, 1.0);
  float screenAspect = uRes.x / uRes.y;

  vec2 s = vUv;
  vec2 sFlip = vec2(s.x, 1.0 - s.y);

  float radial = 0.0;
  vec3 bitmap = bitmapStage(s, p, screenAspect, radial);

  float procMix = smoothstep(0.42, 0.98, p);
  vec3 tunnel = tunnelStage(s, p, screenAspect, radial);

  // Portal her zaman DAİRE: shader yalnızca yuvarlak açıklığın içini çizer,
  // dışarısı özgün görüntü olarak kalır. Açıklık scroll ile büyür.
  float apertureRadius = mix(0.34, 1.45, easeInOut(clamp(p * 1.05, 0.0, 1.0)));
  float portalMask = 1.0 - smoothstep(apertureRadius - 0.035, apertureRadius + 0.035, radial);
  vec3 portalImage = mix(bitmap, tunnel, procMix);
  vec3 col = mix(bitmap, portalImage, portalMask);

  vec2 v = (s - uAnchorScr) * vec2(screenAspect, 1.0);
  float vig = 1.0 - smoothstep(0.45, 1.9, length(v));
  col *= mix(0.52, 1.0, vig);

  float grain = hash(floor(sFlip * uRes * 0.5) + fract(uTime) * 91.0) - 0.5;
  col += grain * 0.028;

  // Son evre: portal merkezi içeri doğru erir; halkalar görünür kalır,
  // sonraki bölüme kesintisiz geçiş için kenarda koyulaşma yok.
  float dissolve = smoothstep(0.9, 1.0, p);
  float core = 1.0 - smoothstep(0.0, 0.5, radial);
  col = mix(col, col * 0.94 + AMBER * 0.18 * core, dissolve);

  fragColor = vec4(col, 1.0);
}
`;
