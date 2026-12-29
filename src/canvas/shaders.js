import { Filter, GlProgram, UniformGroup, defaultFilterVert } from '../../vendor/pixi.min.mjs';

/**
 * TapMythos v3.6 自定义 GPU Shader 滤镜集（兼容 WebGL2 & WebGL1）
 * 约定：
 * - 不写 `#version 300 es`，交由 PixiJS v8 addProgramDefines 自动适配 WebGL2/WebGL1
 * - 所有 GlProgram 显式指定 highp，且片元 uniform uInputSize / uOutputFrame 标注 highp，避免与 defaultFilterVert 精度失配导致 linkProgram 失败
 * - 全部自定义 uniform 使用 float / vec2 / vec3（禁用 int / switch / 数组构造 / texelFetch），并用 Float32Array 初始化
 * - 采样统一使用 PixiJS 内建 uInputClamp 半纹素安全钳制
 * - 色彩计算前统一 un-premultiply alpha，输出前 re-premultiply alpha
 */

const ENEMY_EFFECT_FRAG = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uOutputFrame;
uniform vec4 uInputClamp;

uniform float uTime;
uniform float uFlash;
uniform float uRimStrength;
uniform float uEnraged;
uniform float uMidas;
uniform float uVariantEnabled;
uniform float uShadowMode;
uniform vec3 uPrimaryColor;
uniform vec3 uHighlightColor;
uniform vec3 uShadowColor;
uniform vec3 uRimColor;

void main() {
    vec2 maxUv = max(uOutputFrame.zw * uInputSize.zw, vec2(0.0001));
    vec4 c = texture(uTexture, clamp(vTextureCoord, uInputClamp.xy, uInputClamp.zw));

    vec2 stepUv = uInputSize.zw * 2.0;
    float aL = texture(uTexture, clamp(vTextureCoord + vec2(-stepUv.x, 0.0), uInputClamp.xy, uInputClamp.zw)).a;
    float aR = texture(uTexture, clamp(vTextureCoord + vec2(stepUv.x, 0.0), uInputClamp.xy, uInputClamp.zw)).a;
    float aU = texture(uTexture, clamp(vTextureCoord + vec2(0.0, -stepUv.y), uInputClamp.xy, uInputClamp.zw)).a;
    float aD = texture(uTexture, clamp(vTextureCoord + vec2(0.0, stepUv.y), uInputClamp.xy, uInputClamp.zw)).a;

    float minN = min(min(aL, aR), min(aU, aD));
    float maxN = max(max(aL, aR), max(aU, aD));
    float innerEdge = clamp(c.a * (1.0 - minN), 0.0, 1.0);
    float outerHalo = clamp((1.0 - c.a) * maxN, 0.0, 1.0);

    vec3 rgb = c.a > 0.001 ? c.rgb / c.a : vec3(0.0);
    float outA = c.a;

    // 1. 异色变种三段式 GPU 染色（保护 P5 曜黑描边不被染色）
    if (uVariantEnabled > 0.5 && c.a > 0.03) {
        float lum = dot(rgb, vec3(0.299, 0.587, 0.114));
        if (lum >= 0.133) {
            float maxC = max(rgb.r, max(rgb.g, rgb.b));
            float minC = min(rgb.r, min(rgb.g, rgb.b));
            float sat = maxC - minC;
            vec3 tr;
            if (uShadowMode > 0.5) {
                if ((sat > 0.215 && lum > 0.37) || lum > 0.77) {
                    float boost = min(1.25, 0.72 + lum * 0.58);
                    tr = uHighlightColor * boost;
                } else {
                    float dark = lum * 0.44;
                    tr = uPrimaryColor * (0.4 + dark) + vec3(0.086, 0.047, 0.141) * dark;
                }
            } else {
                float hiThr = 0.69;
                if (lum > hiThr) {
                    float ht = clamp((lum - hiThr) / (1.0 - hiThr), 0.0, 1.0);
                    float midBoost = 0.78 + lum * 0.34;
                    tr = mix(uPrimaryColor * midBoost, uHighlightColor, ht);
                } else {
                    float mt = clamp((lum - 0.133) / (hiThr - 0.133), 0.0, 1.0);
                    float satLift = 0.85 + sat * 0.25;
                    tr = mix(uShadowColor, uPrimaryColor, mt) * satLift;
                }
            }
            float blend = clamp((lum - 0.118) / 0.176, 0.0, 1.0) * 0.88;
            rgb = mix(rgb, clamp(tr, 0.0, 1.2), blend);
        }
    }

    // 2. 点金之手流动金属金辉
    if (uMidas > 0.01 && c.a > 0.03) {
        vec2 normUv = vTextureCoord / maxUv;
        float sweep = sin((normUv.x * 5.0 - normUv.y * 3.2) - uTime * 5.2) * 0.5 + 0.5;
        float sheen = smoothstep(0.65, 1.0, sweep) * 0.55;
        rgb = mix(rgb, vec3(1.0, 0.85, 0.24), uMidas * (0.20 + sheen * 0.45));
        rgb += vec3(1.0, 0.90, 0.42) * uMidas * sheen * 0.35;
    }

    // 3. 受击边缘高光与狂暴脉冲外发光轮廓
    float enragedPulse = uEnraged * (0.55 + 0.45 * sin(uTime * 12.0));
    float totalRim = max(uRimStrength, enragedPulse * 0.85);
    if (totalRim > 0.01) {
        vec3 rimCol = uEnraged > 0.5 ? mix(vec3(0.902, 0.0, 0.137), vec3(1.0, 0.816, 0.0), 0.35 + 0.35 * sin(uTime * 14.0)) : uRimColor;
        rgb += rimCol * innerEdge * totalRim * 1.15;
        if (outerHalo > 0.02) {
            float haloA = outerHalo * clamp(totalRim * 0.65, 0.0, 0.85);
            rgb = mix(rgb, rimCol * 1.25, haloA);
            outA = max(outA, haloA);
        }
    }

    // 4. 受击锐利白闪（#FFFDF8）
    if (uFlash > 0.01 && c.a > 0.03) {
        rgb = mix(rgb, vec3(1.0, 0.992, 0.973), clamp(uFlash, 0.0, 1.0));
    }

    finalColor = vec4(clamp(rgb, 0.0, 1.4) * outA, outA);
}
`;

const DISSOLVE_FRAG = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uOutputFrame;
uniform vec4 uInputClamp;

uniform float uProgress;
uniform float uSeed;
uniform vec3 uEdgeColorA;
uniform vec3 uEdgeColorB;

float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm2(vec2 p) {
    float v = 0.0;
    v += 0.65 * valueNoise(p);
    v += 0.35 * valueNoise(p * 2.13 + vec2(1.7, 9.2));
    return v;
}

void main() {
    vec2 maxUv = max(uOutputFrame.zw * uInputSize.zw, vec2(0.0001));
    vec2 normUv = clamp(vTextureCoord / maxUv, vec2(0.0), vec2(1.0));

    float n = fbm2(normUv * 9.5 + vec2(uSeed * 17.3, uSeed * 9.1));
    float field = n * 0.72 + (1.0 - normUv.y) * 0.28;
    float threshold = uProgress * 1.16;

    // 灼烧边缘伴随轻微向上飘散水墨偏移
    float smokeLift = smoothstep(threshold - 0.14, threshold + 0.08, field);
    vec2 driftUv = vTextureCoord + vec2(
        (n - 0.5) * uOutputFrame.z * uInputSize.z * 0.045 * uProgress,
        (1.0 - smokeLift) * uOutputFrame.w * uInputSize.w * 0.08 * uProgress
    );
    vec4 c = texture(uTexture, clamp(driftUv, uInputClamp.xy, uInputClamp.zw));
    if (c.a <= 0.004) {
        finalColor = vec4(0.0);
        return;
    }

    vec3 rgb = c.rgb / c.a;
    float edgeMask = field - threshold;
    if (edgeMask < 0.0) {
        finalColor = vec4(0.0);
        return;
    }

    // 三段燃烧边缘：炭黑水墨 -> 猩红余烬 -> 熔金高光
    float outA = c.a * clamp(smoothstep(0.0, 0.035, edgeMask), 0.0, 1.0);
    if (uProgress > 0.01 && edgeMask < 0.16) {
        float t = clamp(edgeMask / 0.16, 0.0, 1.0);
        vec3 charcoal = vec3(0.05, 0.05, 0.06);
        vec3 burn = mix(uEdgeColorB * 1.35, uEdgeColorA * 1.18, smoothstep(0.18, 0.58, t));
        burn = mix(burn, charcoal, smoothstep(0.58, 0.88, t));
        float burnWeight = 1.0 - smoothstep(0.75, 1.0, t);
        rgb = mix(rgb, burn, burnWeight);
    }

    finalColor = vec4(clamp(rgb, 0.0, 1.5) * outA, outA);
}
`;

const SLASH_GLOW_FRAG = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uOutputFrame;
uniform vec4 uInputClamp;

uniform float uIntensity;
uniform float uSpread;

vec3 brightSample(vec2 uv) {
    vec4 s = texture(uTexture, clamp(uv, uInputClamp.xy, uInputClamp.zw));
    float mx = max(s.r, max(s.g, s.b));
    float gate = smoothstep(0.28, 0.72, mx);
    return s.rgb * gate;
}

void main() {
    vec4 base = texture(uTexture, clamp(vTextureCoord, uInputClamp.xy, uInputClamp.zw));

    vec2 px = uInputSize.zw * max(0.5, uSpread);
    vec2 px2 = px * 2.25;
    vec3 glow = vec3(0.0);

    // 4 点内圈采样
    glow += brightSample(vTextureCoord + vec2(px.x, 0.0)) * 0.14;
    glow += brightSample(vTextureCoord + vec2(-px.x, 0.0)) * 0.14;
    glow += brightSample(vTextureCoord + vec2(0.0, px.y)) * 0.14;
    glow += brightSample(vTextureCoord + vec2(0.0, -px.y)) * 0.14;

    // 8 点外圈采样
    glow += brightSample(vTextureCoord + vec2(px2.x, 0.0)) * 0.055;
    glow += brightSample(vTextureCoord + vec2(-px2.x, 0.0)) * 0.055;
    glow += brightSample(vTextureCoord + vec2(0.0, px2.y)) * 0.055;
    glow += brightSample(vTextureCoord + vec2(0.0, -px2.y)) * 0.055;
    vec2 d = px2 * 0.7071;
    glow += brightSample(vTextureCoord + vec2(d.x, d.y)) * 0.055;
    glow += brightSample(vTextureCoord + vec2(-d.x, d.y)) * 0.055;
    glow += brightSample(vTextureCoord + vec2(d.x, -d.y)) * 0.055;
    glow += brightSample(vTextureCoord + vec2(-d.x, -d.y)) * 0.055;

    vec3 outRgb = base.rgb + glow * uIntensity;
    float glowAlpha = clamp(max(glow.r, max(glow.g, glow.b)) * uIntensity * 0.9, 0.0, 1.0);
    float outA = clamp(max(base.a, glowAlpha), 0.0, 1.0);
    finalColor = vec4(outRgb, outA);
}
`;

const HIT_DISTORTION_FRAG = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform highp vec4 uInputSize;
uniform highp vec4 uOutputFrame;
uniform vec4 uInputClamp;

uniform vec2 uCenter;
uniform float uWaveRadius;
uniform float uWaveWidth;
uniform float uDistortStrength;
uniform float uChromaStrength;
uniform float uFever;
uniform float uTime;

void main() {
    vec2 maxUv = max(uOutputFrame.zw * uInputSize.zw, vec2(0.0001));
    vec2 normUv = vTextureCoord / maxUv;

    float aspect = max(0.25, uOutputFrame.z / max(uOutputFrame.w, 1.0));
    vec2 delta = normUv - uCenter;
    vec2 scaledDelta = vec2(delta.x * aspect, delta.y);
    float dist = length(scaledDelta);
    vec2 dir = dist > 0.0001 ? normalize(scaledDelta) : vec2(1.0, 0.0);
    vec2 dirUv = vec2(dir.x / aspect, dir.y);

    vec2 offsetNorm = vec2(0.0);
    float waveMask = 0.0;

    if (uDistortStrength > 0.001) {
        float diff = dist - uWaveRadius;
        float w = max(0.02, uWaveWidth);
        waveMask = exp(-(diff * diff) / (2.0 * w * w));
        float wavePush = sin((diff / w) * 2.2) * waveMask * uDistortStrength;
        offsetNorm += dirUv * (wavePush / max(uOutputFrame.zw, vec2(1.0)));
    }

    // FEVER 边缘轻度热浪折射（保持战斗中心锐利）
    if (uFever > 0.01) {
        float edgeX = abs(normUv.x - 0.5) * 2.0;
        float edgeY = abs(normUv.y - 0.5) * 2.0;
        float edge = smoothstep(0.66, 1.0, max(edgeX, edgeY));
        float shimmer = sin(normUv.y * 42.0 - uTime * 15.0) * 0.0032 * edge * uFever;
        offsetNorm.x += shimmer;
    }

    vec2 baseCoord = clamp((normUv + offsetNorm) * maxUv, uInputClamp.xy, uInputClamp.zw);
    vec4 col = texture(uTexture, baseCoord);

    if (uChromaStrength > 0.001) {
        float chromaFactor = max(waveMask * 1.15, 0.25);
        vec2 chromaShift = dir * uInputSize.zw * uChromaStrength * chromaFactor;
        float r = texture(uTexture, clamp(baseCoord + chromaShift, uInputClamp.xy, uInputClamp.zw)).r;
        float b = texture(uTexture, clamp(baseCoord - chromaShift, uInputClamp.xy, uInputClamp.zw)).b;
        col.r = mix(col.r, r, 0.85);
        col.b = mix(col.b, b, 0.85);
    }

    finalColor = col;
}
`;

const SILHOUETTE_FRAG = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec3 uTintColor;

void main() {
    vec4 c = texture(uTexture, vTextureCoord);
    finalColor = vec4(uTintColor * c.a, c.a);
}
`;

let sharedEnemyProgram = null;
let sharedDissolveProgram = null;
let sharedGlowProgram = null;
let sharedDistortProgram = null;
let sharedSilhouetteProgram = null;

function createFilterProgram(fragment, name) {
  return GlProgram.from({
    vertex: defaultFilterVert,
    fragment,
    name,
    preferredVertexPrecision: 'highp',
    preferredFragmentPrecision: 'highp',
  });
}

function getEnemyProgram() {
  if (!sharedEnemyProgram) {
    sharedEnemyProgram = createFilterProgram(ENEMY_EFFECT_FRAG, 'tapmythos-enemy-effect');
  }
  return sharedEnemyProgram;
}

function getDissolveProgram() {
  if (!sharedDissolveProgram) {
    sharedDissolveProgram = createFilterProgram(DISSOLVE_FRAG, 'tapmythos-dissolve');
  }
  return sharedDissolveProgram;
}

function getGlowProgram() {
  if (!sharedGlowProgram) {
    sharedGlowProgram = createFilterProgram(SLASH_GLOW_FRAG, 'tapmythos-slash-glow');
  }
  return sharedGlowProgram;
}

function getDistortProgram() {
  if (!sharedDistortProgram) {
    sharedDistortProgram = createFilterProgram(HIT_DISTORTION_FRAG, 'tapmythos-hit-distortion');
  }
  return sharedDistortProgram;
}

function getSilhouetteProgram() {
  if (!sharedSilhouetteProgram) {
    sharedSilhouetteProgram = createFilterProgram(SILHOUETTE_FRAG, 'tapmythos-silhouette');
  }
  return sharedSilhouetteProgram;
}

function rgbBytesToUnit(arr) {
  return [
    (arr?.[0] ?? 255) / 255,
    (arr?.[1] ?? 255) / 255,
    (arr?.[2] ?? 255) / 255,
  ];
}

export class EnemyEffectFilter extends Filter {
  constructor() {
    const enemyUniforms = new UniformGroup({
      uTime: { value: 0, type: 'f32' },
      uFlash: { value: 0, type: 'f32' },
      uRimStrength: { value: 0, type: 'f32' },
      uEnraged: { value: 0, type: 'f32' },
      uMidas: { value: 0, type: 'f32' },
      uVariantEnabled: { value: 0, type: 'f32' },
      uShadowMode: { value: 0, type: 'f32' },
      uPrimaryColor: { value: new Float32Array([1, 1, 1]), type: 'vec3<f32>' },
      uHighlightColor: { value: new Float32Array([1, 1, 1]), type: 'vec3<f32>' },
      uShadowColor: { value: new Float32Array([0.1, 0.1, 0.12]), type: 'vec3<f32>' },
      uRimColor: { value: new Float32Array([1, 0.816, 0.0]), type: 'vec3<f32>' },
    });
    super({
      glProgram: getEnemyProgram(),
      resources: { enemyUniforms },
      padding: 8,
    });
    this._lastVariant = 'normal';
  }

  get u() {
    return this.resources.enemyUniforms.uniforms;
  }

  setVariant(variantId, stylesMap) {
    const safeId = variantId && stylesMap?.[variantId] ? variantId : 'normal';
    if (safeId === this._lastVariant) return;
    this._lastVariant = safeId;
    const u = this.u;
    if (safeId === 'normal') {
      u.uVariantEnabled = 0;
      u.uShadowMode = 0;
      return;
    }
    const style = stylesMap[safeId];
    u.uVariantEnabled = 1;
    u.uShadowMode = safeId === 'shadow' ? 1 : 0;
    const p = rgbBytesToUnit(style.primary);
    const h = rgbBytesToUnit(style.highlight);
    const s = rgbBytesToUnit(style.shadow);
    u.uPrimaryColor[0] = p[0]; u.uPrimaryColor[1] = p[1]; u.uPrimaryColor[2] = p[2];
    u.uHighlightColor[0] = h[0]; u.uHighlightColor[1] = h[1]; u.uHighlightColor[2] = h[2];
    u.uShadowColor[0] = s[0]; u.uShadowColor[1] = s[1]; u.uShadowColor[2] = s[2];
  }
}

export class DissolveFilter extends Filter {
  constructor() {
    const dissolveUniforms = new UniformGroup({
      uProgress: { value: 0, type: 'f32' },
      uSeed: { value: 0.37, type: 'f32' },
      uEdgeColorA: { value: new Float32Array([0.902, 0.0, 0.137]), type: 'vec3<f32>' },
      uEdgeColorB: { value: new Float32Array([1.0, 0.816, 0.0]), type: 'vec3<f32>' },
    });
    super({
      glProgram: getDissolveProgram(),
      resources: { dissolveUniforms },
      padding: 10,
    });
  }

  get u() {
    return this.resources.dissolveUniforms.uniforms;
  }
}

export class SlashGlowFilter extends Filter {
  constructor(intensity = 0.88, spread = 2.0) {
    const glowUniforms = new UniformGroup({
      uIntensity: { value: intensity, type: 'f32' },
      uSpread: { value: spread, type: 'f32' },
    });
    super({
      glProgram: getGlowProgram(),
      resources: { glowUniforms },
      padding: 18,
    });
  }

  get u() {
    return this.resources.glowUniforms.uniforms;
  }
}

export class HitDistortionFilter extends Filter {
  constructor() {
    const distortUniforms = new UniformGroup({
      uCenter: { value: new Float32Array([0.5, 0.44]), type: 'vec2<f32>' },
      uWaveRadius: { value: 0.05, type: 'f32' },
      uWaveWidth: { value: 0.06, type: 'f32' },
      uDistortStrength: { value: 0, type: 'f32' },
      uChromaStrength: { value: 0, type: 'f32' },
      uFever: { value: 0, type: 'f32' },
      uTime: { value: 0, type: 'f32' },
    });
    super({
      glProgram: getDistortProgram(),
      resources: { distortUniforms },
      padding: 0,
      clipToViewport: true,
    });
  }

  get u() {
    return this.resources.distortUniforms.uniforms;
  }
}

export class SilhouetteFilter extends Filter {
  constructor(rgbUnit = [0.902, 0.0, 0.137]) {
    const silUniforms = new UniformGroup({
      uTintColor: { value: new Float32Array(rgbUnit), type: 'vec3<f32>' },
    });
    super({
      glProgram: getSilhouetteProgram(),
      resources: { silUniforms },
      padding: 2,
    });
  }

  get u() {
    return this.resources.silUniforms.uniforms;
  }

  setTint(rgbUnit) {
    const u = this.u;
    u.uTintColor[0] = rgbUnit[0];
    u.uTintColor[1] = rgbUnit[1];
    u.uTintColor[2] = rgbUnit[2];
  }
}
