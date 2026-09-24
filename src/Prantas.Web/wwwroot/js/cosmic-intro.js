import * as THREE from '../lib/three/three.module.js';
import { EffectComposer } from '../lib/three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from '../lib/three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from '../lib/three/addons/postprocessing/UnrealBloomPass.js';
import { AfterimagePass } from '../lib/three/addons/postprocessing/AfterimagePass.js';

const DEG2RAD = Math.PI / 180;
const TEX_BASE = 'assets/textures/planets/';
const LOGO_SRC = 'assets/img/logo.2021.png';
const CAM_FOV = 50;
// The logo (and the galaxy) live flat in the world XZ plane; Y is depth/height.
// This must match the scaleUnit target in generateLogoPoints().
const LOGO_WORLD_SIZE = 150;

// Timeline boundaries, in seconds. Whole intro is capped at 5s.
// The camera does exactly one movement: a linear dolly-away-and-pivot from
// Earth (t=0) to the final top-down shot, completing at T_ARRIVE. Everything
// else (sun/planet reveal, galaxy fade, icon morph, wordmark reveal) is keyed
// off the same clock but doesn't drive the camera.
const T_ARRIVE = 4.2;
const T_SUN_IN_START = 0.2;
const T_SUN_IN_END = 1.0;
const T_PLANETS_IN_START = 0.7;
const T_PLANETS_IN_END = 1.6;
const T_SOLAR_OUT_START = 1.6;
const T_SOLAR_OUT_END = 2.4;
const T_GALAXY_IN_START = 1.3;
const T_GALAXY_IN_END = 2.2;
const T_MARKER_IN_START = 1.8;
const T_MARKER_IN_END = 2.4;
const T_ICON_START = 2.0;
const T_ICON_END = 3.6;
const T_WORD_START = 3.3;
const T_WORD_END = 4.4;
const T_SETTLE = 4.5;
// The real logo image fades in over the finished particle logo here, so the
// animation ends on the actual logo rather than just aligned stars.
const T_LOGO_IN = 4.4;
const T_TOTAL = 4.4;
// After T_TOTAL the scene keeps rendering (static, aligned with the real logo, see
// animate) through the CSS crossfade, held perfectly still so it stays under
// the fading-in image, then torn down once the fade is done.
const FADE_TAIL = 1.3;

// Single-movement camera: start close on Earth, nearly level with the
// galactic plane; end at the exact distance/pan that frames the logo like
// the real page. Both radius and pitch (theta) interpolate LINEARLY together
// over [0, T_ARRIVE] - one continuous, constant-rate move away and up.
const R_START = 3.0;
const THETA_START = 0.05;
const PHI_FIXED = 0.4;
const UP_TOPDOWN = new THREE.Vector3(0, 0, -1);

// Precise final framing so the morphed logo lands at the exact screen
// position/size of the real <img id="mainLogo"> behind it. Computed from the
// live DOM once layout is known (see computeFinalFraming()).
let finalDistance = 220;
let finalTargetX = 0;
let finalTargetZ = 0;

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (t) => { const x = clamp01(t); return x * x * (3 - 2 * x); };
// remap [a,b] -> [0,1], clamped
const remap = (t, a, b) => clamp01((t - a) / (b - a));

let raf = null;
let disposed = false;
let resizeObserver = null;
let skipRequested = false;
let finished = false;

/** @type {HTMLCanvasElement|null} */
let canvasEl = null;
let stageEl = null;
let skipBtn = null;

let renderer, composer, bloomPass, afterimagePass, scene, camera, clock;

const earth = {};
const sun = {};
const planets = [];
let solarSystemGroup, sunGroup;
let homeStarMarker;
let deepStars, midStars;
let galaxyPoints, galaxyGeometry, galaxyMaterial;
let galaxyPositions, logoPositions, currentPositions, galaxyColors, logoColors, currentColors, morphDelays, logoIsWordmark;
const PARTICLE_COUNT_DESKTOP = 9000;
const PARTICLE_COUNT_MOBILE = 4200;
let PARTICLE_COUNT = PARTICLE_COUNT_DESKTOP;

const tmpV1 = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const camLook = new THREE.Vector3();

function isLowPower() {
    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    const weak = (navigator.hardwareConcurrency || 4) <= 4;
    return small || weak;
}

function setGroupOpacity(group, value) {
    if (!group) return;
    group.visible = value > 0.001;
    group.traverse((obj) => {
        if (obj.material) {
            const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
            for (const m of mats) {
                m.transparent = true;
                m.opacity = value;
            }
        }
    });
}

async function loadTexture(loader, name) {
    return new Promise((resolve) => {
        loader.load(
            TEX_BASE + name,
            (tex) => { tex.colorSpace = THREE.SRGBColorSpace; resolve(tex); },
            undefined,
            () => resolve(null)
        );
    });
}

let dotTexture = null;
function getDotTexture() {
    if (dotTexture) return dotTexture;
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.6)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    dotTexture = new THREE.CanvasTexture(canvas);
    return dotTexture;
}

function buildStarfield(count, radius, size, opacity) {
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
        const r = radius * (0.6 + 0.4 * Math.random());
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
        positions[i * 3 + 1] = r * Math.sin(phi) * Math.sin(theta);
        positions[i * 3 + 2] = r * Math.cos(phi);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
        color: 0xffffff, size, sizeAttenuation: true, map: getDotTexture(),
        transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    return new THREE.Points(geo, mat);
}

function buildEarth() {
    const group = new THREE.Group();
    group.rotation.z = 23.4 * DEG2RAD;

    const geo = new THREE.SphereGeometry(1, 64, 64);
    const material = new THREE.ShaderMaterial({
        uniforms: {
            dayTexture: { value: null },
            nightTexture: { value: null },
            specularTexture: { value: null },
            sunDirection: { value: new THREE.Vector3(1, 0, 0) },
        },
        vertexShader: `
            varying vec2 vUv;
            varying vec3 vNormalW;
            void main() {
                vUv = uv;
                vNormalW = normalize(mat3(modelMatrix) * normal);
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform sampler2D dayTexture;
            uniform sampler2D nightTexture;
            uniform sampler2D specularTexture;
            uniform vec3 sunDirection;
            varying vec2 vUv;
            varying vec3 vNormalW;
            void main() {
                float intensity = dot(normalize(vNormalW), normalize(sunDirection));
                float dayMix = smoothstep(-0.18, 0.22, intensity);
                vec3 dayColor = texture2D(dayTexture, vUv).rgb;
                vec3 nightColor = texture2D(nightTexture, vUv).rgb * vec3(1.0, 0.85, 0.55);
                float spec = texture2D(specularTexture, vUv).r;
                vec3 color = mix(nightColor * 0.9, dayColor, dayMix);
                float specStrength = pow(max(intensity, 0.0), 24.0) * spec * 0.6;
                color += specStrength;
                gl_FragColor = vec4(color, 1.0);
            }
        `,
    });
    const mesh = new THREE.Mesh(geo, material);
    group.add(mesh);

    const cloudsGeo = new THREE.SphereGeometry(1.012, 64, 64);
    const cloudsMat = new THREE.MeshStandardMaterial({
        color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false,
    });
    const clouds = new THREE.Mesh(cloudsGeo, cloudsMat);
    group.add(clouds);

    const atmoGeo = new THREE.SphereGeometry(1.05, 48, 48);
    const atmoMat = new THREE.ShaderMaterial({
        uniforms: { glowColor: { value: new THREE.Color(0x4fa8ff) } },
        vertexShader: `
            varying float vFresnel;
            void main() {
                vec3 n = normalize(normalMatrix * normal);
                vec3 viewDir = normalize(-(modelViewMatrix * vec4(position, 1.0)).xyz);
                vFresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 2.6);
                gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
        `,
        fragmentShader: `
            uniform vec3 glowColor;
            varying float vFresnel;
            void main() { gl_FragColor = vec4(glowColor, vFresnel * 0.9); }
        `,
        transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.FrontSide,
    });
    const atmo = new THREE.Mesh(atmoGeo, atmoMat);
    group.add(atmo);

    const moonGeo = new THREE.SphereGeometry(0.27, 32, 32);
    const moonMat = new THREE.MeshStandardMaterial({ color: 0xcfcfcf, roughness: 1 });
    const moonPivot = new THREE.Group();
    const moon = new THREE.Mesh(moonGeo, moonMat);
    moon.position.set(3.4, 0.15, 0);
    moonPivot.add(moon);
    group.add(moonPivot);

    earth.group = group;
    earth.mesh = mesh;
    earth.material = material;
    earth.clouds = clouds;
    earth.atmo = atmo;
    earth.moonPivot = moonPivot;
    earth.moon = moon;
    return group;
}

function glowSpriteTexture(inner, outer) {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, inner);
    grad.addColorStop(0.4, outer);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(canvas);
    return tex;
}

function buildSun() {
    const group = new THREE.Group();
    const geo = new THREE.SphereGeometry(5, 48, 48);
    const mat = new THREE.ShaderMaterial({
        uniforms: { time: { value: 0 } },
        vertexShader: `
            varying vec3 vPos;
            void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }
        `,
        fragmentShader: `
            uniform float time;
            varying vec3 vPos;
            float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,37.719)))*43758.5453); }
            void main(){
                vec3 n = normalize(vPos);
                float turbulence = hash(n * 6.0 + time * 0.05) * 0.15;
                vec3 core = vec3(1.0, 0.82, 0.35);
                vec3 edge = vec3(1.0, 0.45, 0.08);
                float d = length(n.xy);
                vec3 color = mix(core, edge, clamp(d * 0.7 + turbulence, 0.0, 1.0));
                gl_FragColor = vec4(color, 1.0);
            }
        `,
    });
    const mesh = new THREE.Mesh(geo, mat);
    group.add(mesh);

    const glowTex = glowSpriteTexture('rgba(255,214,140,0.9)', 'rgba(255,120,40,0.35)');
    const glowMat = new THREE.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const glow = new THREE.Sprite(glowMat);
    glow.scale.set(26, 26, 1);
    group.add(glow);

    const light = new THREE.PointLight(0xfff2d0, 3.2, 0, 0);
    group.add(light);

    sun.group = group;
    sun.material = mat;
    sun.light = light;
    return group;
}

function buildPlanet({ name, radius, color, orbitRadius, orbitSpeed, spinSpeed, ring }) {
    const pivot = new THREE.Group();
    const geo = new THREE.SphereGeometry(radius, 32, 32);
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0.05 });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.x = orbitRadius;
    pivot.add(mesh);

    if (ring) {
        const ringGeo = new THREE.RingGeometry(radius * 1.4, radius * 2.2, 64);
        const pos = ringGeo.attributes.position;
        const uv = ringGeo.attributes.uv;
        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i), y = pos.getY(i);
            const d = Math.sqrt(x * x + y * y) / (radius * 2.2);
            uv.setXY(i, d, 0.5);
        }
        const ringMat = new THREE.MeshBasicMaterial({ color: 0xd9c8a3, side: THREE.DoubleSide, transparent: true, opacity: 0.75 });
        const ringMesh = new THREE.Mesh(ringGeo, ringMat);
        ringMesh.rotation.x = Math.PI / 2.4;
        ringMesh.position.x = orbitRadius;
        pivot.add(ringMesh);
    }

    planets.push({ pivot, mesh, orbitSpeed, spinSpeed, angle: Math.random() * Math.PI * 2 });
    return { pivot };
}

function buildSolarSystem() {
    solarSystemGroup = new THREE.Group();
    sunGroup = buildSun();
    solarSystemGroup.add(sunGroup);

    const earthGroup = buildEarth();
    const earthOrbitPivot = new THREE.Group();
    earthGroup.position.x = 18;
    earthOrbitPivot.add(earthGroup);
    earth.orbitPivot = earthOrbitPivot;
    earth.orbitRadius = 18;
    earth.angle = 0.4;
    solarSystemGroup.add(earthOrbitPivot);

    const specs = [
        { name: 'mercury', radius: 0.35, color: 0x9c9184, orbitRadius: 9, orbitSpeed: 1.6, spinSpeed: 0.3 },
        { name: 'venus', radius: 0.55, color: 0xd8b672, orbitRadius: 13, orbitSpeed: 1.1, spinSpeed: 0.15 },
        { name: 'mars', radius: 0.4, color: 0xc1552c, orbitRadius: 24, orbitSpeed: 0.55, spinSpeed: 0.9 },
        { name: 'jupiter', radius: 1.9, color: 0xd2a679, orbitRadius: 34, orbitSpeed: 0.24, spinSpeed: 2.2 },
        { name: 'saturn', radius: 1.6, color: 0xe3c98f, orbitRadius: 44, orbitSpeed: 0.16, spinSpeed: 2.0, ring: true },
        { name: 'uranus', radius: 1.1, color: 0x9fd6e0, orbitRadius: 53, orbitSpeed: 0.1, spinSpeed: 1.2 },
        { name: 'neptune', radius: 1.05, color: 0x5b7fe0, orbitRadius: 61, orbitSpeed: 0.075, spinSpeed: 1.1 },
    ];
    for (const s of specs) {
        const { pivot } = buildPlanet(s);
        solarSystemGroup.add(pivot);
    }
    setGroupOpacity(sunGroup, 0);
    for (const p of planets) setGroupOpacity(p.pivot, 0);
    return solarSystemGroup;
}

// Icon particles start life as a blurred/scattered version of their own icon
// target position - so the "galaxy" already reads as the Prantas spiral from
// the moment it fades in, and the morph is a sharpening-into-focus rather
// than a reshape. Wordmark particles keep a generic spiral scatter instead,
// so the text stays a surprise until its own reveal.
function generateGalaxy(count, radius, iconPositions, isWordmarkArr) {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const inside = new THREE.Color(0xffb27a);
    const outside = new THREE.Color(0x4f8fff);
    const branches = 4;
    const spin = 1.15;
    const randomness = 0.35;
    const randomnessPower = 3.2;
    const maxIconRadius = LOGO_WORLD_SIZE * 0.5;

    for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        if (isWordmarkArr && isWordmarkArr[i]) {
            const r = Math.pow(Math.random(), 1.5) * radius;
            const branchAngle = ((i % branches) / branches) * Math.PI * 2;
            const spinAngle = r * spin;
            const rand = () => Math.pow(Math.random(), randomnessPower) * (Math.random() < 0.5 ? 1 : -1) * randomness * r;
            const rx = rand(), ry = rand() * 0.4, rz = rand();
            positions[i3] = Math.cos(branchAngle + spinAngle) * r + rx;
            positions[i3 + 1] = ry;
            positions[i3 + 2] = Math.sin(branchAngle + spinAngle) * r + rz;

            const mixed = inside.clone().lerp(outside, clamp01(r / radius));
            colors[i3] = mixed.r; colors[i3 + 1] = mixed.g; colors[i3 + 2] = mixed.b;
        } else {
            const ix = iconPositions[i3], iz = iconPositions[i3 + 2];
            const rFromCenter = Math.sqrt(ix * ix + iz * iz);
            const blur = Math.pow(Math.random(), 2.2) * 55;
            const blurAngle = Math.random() * Math.PI * 2;
            positions[i3] = ix + Math.cos(blurAngle) * blur;
            positions[i3 + 1] = (Math.random() - 0.5) * lerp(3, 14, clamp01(blur / 55));
            positions[i3 + 2] = iz + Math.sin(blurAngle) * blur;

            const mixed = inside.clone().lerp(outside, clamp01(rFromCenter / maxIconRadius));
            colors[i3] = mixed.r; colors[i3 + 1] = mixed.g; colors[i3 + 2] = mixed.b;
        }
    }
    return { positions, colors };
}

async function generateLogoPoints(count) {
    const img = new Image();
    img.src = LOGO_SRC;
    await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
    }).catch(() => null);

    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const isWordmark = new Uint8Array(count);
    const baseColor = new THREE.Color(0xe4e4e8);

    if (!img.width) {
        // fallback: simple ring if the image failed to load (flat in XZ, like the logo)
        for (let i = 0; i < count; i++) {
            const a = (i / count) * Math.PI * 2;
            positions[i * 3] = Math.cos(a) * 60;
            positions[i * 3 + 1] = 0;
            positions[i * 3 + 2] = Math.sin(a) * 60;
            colors[i * 3] = baseColor.r; colors[i * 3 + 1] = baseColor.g; colors[i * 3 + 2] = baseColor.b;
        }
        return { positions, colors, isWordmark };
    }

    const sampleW = 200;
    const sampleH = Math.round((img.height / img.width) * sampleW);
    const canvas = document.createElement('canvas');
    canvas.width = sampleW;
    canvas.height = sampleH;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, sampleW, sampleH);
    const data = ctx.getImageData(0, 0, sampleW, sampleH).data;

    const bgR = data[0], bgG = data[1], bgB = data[2];
    const fg = [];
    for (let y = 0; y < sampleH; y++) {
        for (let x = 0; x < sampleW; x++) {
            const idx = (y * sampleW + x) * 4;
            const a = data[idx + 3];
            if (a < 10) continue;
            const dr = data[idx] - bgR, dg = data[idx + 1] - bgG, db = data[idx + 2] - bgB;
            const dist = Math.sqrt(dr * dr + dg * dg + db * db);
            if (a < 255 || dist > 18) fg.push(x, y);
        }
    }

    const scaleUnit = LOGO_WORLD_SIZE / Math.max(sampleW, sampleH);
    const pairCount = fg.length / 2;

    // Find the gap between the icon mark and the "Prantas" wordmark below it,
    // so the two can be revealed as separate waves (icon first, then text).
    const rowCounts = new Array(sampleH).fill(0);
    for (let k = 0; k < fg.length; k += 2) rowCounts[fg[k + 1]]++;
    let bestGapStart = -1, bestGapLen = 0, curStart = -1, curLen = 0;
    for (let y = Math.floor(sampleH * 0.4); y < sampleH; y++) {
        if (rowCounts[y] <= 1) {
            if (curStart === -1) curStart = y;
            curLen++;
        } else {
            if (curLen > bestGapLen) { bestGapLen = curLen; bestGapStart = curStart; }
            curStart = -1; curLen = 0;
        }
    }
    if (curLen > bestGapLen) { bestGapLen = curLen; bestGapStart = curStart; }
    const splitY = bestGapLen > 2 ? bestGapStart + bestGapLen / 2 : sampleH * 0.65;

    // Logo lies flat in XZ (the same plane as the galaxy) so it reads correctly
    // from the final top-down camera: screen-right = +X, screen-up = -Z.
    for (let i = 0; i < count; i++) {
        let px, py;
        if (pairCount > 0) {
            const idx = Math.floor(Math.random() * pairCount) * 2;
            px = fg[idx] + (Math.random() - 0.5);
            py = fg[idx + 1] + (Math.random() - 0.5);
        } else {
            px = sampleW / 2; py = sampleH / 2;
        }
        positions[i * 3] = (px - sampleW / 2) * scaleUnit;
        positions[i * 3 + 1] = (Math.random() - 0.5) * 4;
        positions[i * 3 + 2] = (py - sampleH / 2) * scaleUnit;
        isWordmark[i] = py >= splitY ? 1 : 0;

        const shade = baseColor.clone().multiplyScalar(0.92 + Math.random() * 0.16);
        colors[i * 3] = shade.r; colors[i * 3 + 1] = shade.g; colors[i * 3 + 2] = shade.b;
    }
    return { positions, colors, isWordmark };
}

function buildGalaxyPoints() {
    galaxyGeometry = new THREE.BufferGeometry();
    currentPositions = new Float32Array(galaxyPositions);
    currentColors = new Float32Array(galaxyColors);
    galaxyGeometry.setAttribute('position', new THREE.BufferAttribute(currentPositions, 3));
    galaxyGeometry.setAttribute('color', new THREE.BufferAttribute(currentColors, 3));

    galaxyMaterial = new THREE.PointsMaterial({
        size: 1.6, sizeAttenuation: true, vertexColors: true, map: getDotTexture(),
        transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    galaxyPoints = new THREE.Points(galaxyGeometry, galaxyMaterial);
    return galaxyPoints;
}

function buildHomeStarMarker(radius) {
    const armAngle = (0 / 4) * Math.PI * 2 + radius * 0.72 * 1.15;
    const r = radius * 0.72;
    const x = Math.cos(armAngle) * r;
    const z = Math.sin(armAngle) * r;
    const tex = glowSpriteTexture('rgba(255,255,255,1)', 'rgba(255,220,150,0.6)');
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 });
    const sprite = new THREE.Sprite(mat);
    sprite.scale.set(6, 6, 1);
    sprite.position.set(x, 0.5, z);
    return sprite;
}

function getEarthWorldPos(out) {
    if (earth.group) return earth.group.getWorldPosition(out);
    return out.set(0, 0, 0);
}

// Measures the real, laid-out <img id="mainLogo"> and derives the exact
// camera distance + horizontal pan so the final top-down shot projects the
// logo point cloud onto that same screen rect (same size, same position) as
// the static page behind it - the crossfade at the end is then seamless.
function computeFinalFraming() {
    const mainLogoEl = document.getElementById('mainLogo');
    if (!mainLogoEl || !stageEl) return;
    const canvasW = stageEl.clientWidth;
    const canvasH = stageEl.clientHeight;
    const rect = mainLogoEl.getBoundingClientRect();
    if (!canvasW || !canvasH || !rect.height) return;

    const fovRad = CAM_FOV * DEG2RAD;
    finalDistance = (canvasH * LOGO_WORLD_SIZE) / (2 * rect.height * Math.tan(fovRad / 2));
    const pixelsPerWorldUnit = canvasH / (2 * finalDistance * Math.tan(fovRad / 2));
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const pixDX = cx - canvasW / 2;
    const pixDY = cy - canvasH / 2;
    // screen-right = +worldX, screen-down = +worldZ (given UP_TOPDOWN = (0,0,-1))
    finalTargetX = -pixDX / pixelsPerWorldUnit;
    finalTargetZ = -pixDY / pixelsPerWorldUnit;
}

function updateCamera(t) {
    // One movement: away from Earth and up, pivoting to look at the center,
    // all driven by a single progress value - no separate stages. Eased
    // in (not constant-rate) so the viewer has a moment to register Earth
    // before the flight accelerates into the back half of the move.
    const linear = clamp01(t / T_ARRIVE);
    const p = linear * linear;

    getEarthWorldPos(tmpV1);
    camLook.set(lerp(tmpV1.x, finalTargetX, p), 0, lerp(tmpV1.z, finalTargetZ, p));

    const radius = lerp(R_START, finalDistance, p);
    const theta = lerp(THETA_START, Math.PI / 2, p);
    const phi = PHI_FIXED;

    const cosT = Math.cos(theta), sinT = Math.sin(theta);
    camera.position.set(
        camLook.x + radius * cosT * Math.sin(phi),
        camLook.y + radius * sinT,
        camLook.z + radius * cosT * Math.cos(phi)
    );

    // Blend the up-vector from vertical (near-level start) to horizontal
    // (top-down) in step with theta, avoiding the lookAt() singularity at
    // theta = 90 deg while landing exactly on UP_TOPDOWN at the very end.
    const upBlend = smoothstep(theta / (Math.PI / 2));
    tmpV2.set(0, 1, 0).lerp(UP_TOPDOWN, upBlend).normalize();
    camera.up.copy(tmpV2);

    camera.fov = CAM_FOV;
    camera.updateProjectionMatrix();
    camera.lookAt(camLook);
}

function updateOpacities(t) {
    const sunOpacity = smoothstep(remap(t, T_SUN_IN_START, T_SUN_IN_END));
    const planetOpacity = smoothstep(remap(t, T_PLANETS_IN_START, T_PLANETS_IN_END));
    const solarFadeOut = 1 - smoothstep(remap(t, T_SOLAR_OUT_START, T_SOLAR_OUT_END));
    setGroupOpacity(sunGroup, sunOpacity * solarFadeOut);
    for (const p of planets) setGroupOpacity(p.pivot, planetOpacity * solarFadeOut);
    earth.group.traverse((o) => { if (o.material) { o.material.transparent = true; o.material.opacity = solarFadeOut; } });
    earth.group.visible = solarFadeOut > 0.001;

    const markerIn = smoothstep(remap(t, T_MARKER_IN_START, T_MARKER_IN_END));
    const markerOut = 1 - smoothstep(remap(t, T_ICON_START, T_ICON_END));
    if (homeStarMarker) homeStarMarker.material.opacity = markerIn * markerOut;

    galaxyMaterial.opacity = smoothstep(remap(t, T_GALAXY_IN_START, T_GALAXY_IN_END));

    const deepFade = 1 - 0.7 * smoothstep(remap(t, T_ICON_START, T_ICON_END));
    if (deepStars) deepStars.material.opacity = 0.5 * deepFade;
    if (midStars) midStars.material.opacity = 0.3 * deepFade;

    if (bloomPass) {
        const settleFade = smoothstep(remap(t, T_WORD_END, T_SETTLE));
        bloomPass.strength = lerp(1.15, 0.55, settleFade);
    }
}

function updateMorph(t) {
    for (let i = 0; i < PARTICLE_COUNT; i++) {
        // Icon particles resolve first; wordmark particles start once the
        // icon is nearly done, so the "Prantas" text appears right after.
        const winStart = logoIsWordmark[i] ? T_WORD_START : T_ICON_START;
        const winEnd = logoIsWordmark[i] ? T_WORD_END : T_ICON_END;
        const f = remap(t, winStart, winEnd);
        const local = clamp01((f - morphDelays[i]) / (1 - morphDelays[i] * 0.9));
        const a = smoothstep(local);
        const i3 = i * 3;
        currentPositions[i3] = lerp(galaxyPositions[i3], logoPositions[i3], a);
        currentPositions[i3 + 1] = lerp(galaxyPositions[i3 + 1], logoPositions[i3 + 1], a);
        currentPositions[i3 + 2] = lerp(galaxyPositions[i3 + 2], logoPositions[i3 + 2], a);
        currentColors[i3] = lerp(galaxyColors[i3], logoColors[i3], a);
        currentColors[i3 + 1] = lerp(galaxyColors[i3 + 1], logoColors[i3 + 1], a);
        currentColors[i3 + 2] = lerp(galaxyColors[i3 + 2], logoColors[i3 + 2], a);
    }
    galaxyGeometry.attributes.position.needsUpdate = true;
    galaxyGeometry.attributes.color.needsUpdate = true;
    galaxyMaterial.size = lerp(1.6, 1.1, smoothstep(remap(t, T_ICON_START, T_WORD_END)));
}

function updateScene(t, dt) {
    earth.group.rotation.y += dt * 0.25;
    earth.clouds.rotation.y += dt * 0.32;
    earth.moonPivot.rotation.y += dt * 0.4;
    if (earth.orbitPivot) {
        earth.angle += dt * 0.05;
        earth.orbitPivot.rotation.y = earth.angle;
    }
    sun.material.uniforms.time.value += dt;
    getEarthWorldPos(tmpV1);
    earth.material.uniforms.sunDirection.value.copy(tmpV1).multiplyScalar(-1).normalize();

    for (const p of planets) {
        p.angle += dt * p.orbitSpeed * 0.15;
        p.pivot.rotation.y = p.angle;
        p.mesh.rotation.y += dt * p.spinSpeed;
    }


    if (afterimagePass) {
        // p = (t/T_ARRIVE)^2 means the camera is fastest right before T_ARRIVE,
        // so the blur should persist through nearly the whole flight and only
        // cut in the last instant, not fade out early where it's needed most.
        const blurIn = smoothstep(remap(t, 0.5, 1.5));
        const blurOut = 1 - smoothstep(remap(t, T_ARRIVE - 0.15, T_ARRIVE));
        afterimagePass.uniforms['damp'].value = 0.78 * blurIn * blurOut;
    }

    updateOpacities(t);
    updateMorph(t);
    updateCamera(t);
}

function onResize() {
    if (!canvasEl || !renderer) return;
    const w = stageEl.clientWidth || window.innerWidth;
    const h = stageEl.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    composer.setSize(w, h);
    if (bloomPass) bloomPass.resolution.set(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    computeFinalFraming();
}

let fadeSceneTime = 0;
let fadeStartElapsed = 0;

function reachEnd() {
    if (finished) return;
    finished = true;
    fadeStartElapsed = clock.elapsedTime;
    stageEl.classList.remove('active');
    skipBtn.classList.remove('visible');
    document.body.classList.remove('cosmic-active');
    document.body.classList.add('cosmic-show-content');
}

function animate() {
    if (disposed) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;

    if (finished) {
        // Keep rendering the settled frame (no drift, so it stays aligned) through the CSS
        // crossfade instead of freezing on the last frame, so the ending
        // never reads as stuck; teardown lands right as the fade completes.
        updateScene(fadeSceneTime, dt);
        composer.render();
        if (elapsed - fadeStartElapsed >= FADE_TAIL) { teardown(); return; }
        raf = requestAnimationFrame(animate);
        return;
    }

    if (skipRequested) {
        fadeSceneTime = T_TOTAL + 0.01;
        updateScene(fadeSceneTime, dt);
        composer.render();
        reachEnd();
        raf = requestAnimationFrame(animate);
        return;
    }

    updateScene(elapsed, dt);
    composer.render();

    if (elapsed >= T_LOGO_IN) document.body.classList.add('cosmic-logo-in');

    if (elapsed >= T_TOTAL) {
        fadeSceneTime = elapsed;
        reachEnd();
    }
    raf = requestAnimationFrame(animate);
}

function teardown() {
    disposed = true;
    if (raf) cancelAnimationFrame(raf);
    if (resizeObserver) resizeObserver.disconnect();
    window.removeEventListener('resize', onResize);
    try {
        if (bloomPass) bloomPass.dispose();
        if (afterimagePass) afterimagePass.dispose();
        scene.traverse((obj) => {
            if (obj.geometry) obj.geometry.dispose();
            if (obj.material) {
                const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                for (const m of mats) {
                    for (const key of Object.keys(m)) {
                        const v = m[key];
                        if (v && v.isTexture) v.dispose();
                    }
                    m.dispose();
                }
            }
        });
        composer.dispose();
        renderer.dispose();
    } catch { /* best-effort cleanup */ }
    if (canvasEl && canvasEl.parentElement) canvasEl.remove();
}

// Any bail-out path (reduced motion, no WebGL, a build/runtime error) must
// still get the visitor past the dim "loading" pulse and onto the real
// static content - it must never leave them stuck on the loader.
function revealFallback() {
    if (window.__cosmicReveal) window.__cosmicReveal();
    else document.body.classList.add('cosmic-show-content');
}

export async function init() {
    stageEl = document.getElementById('cosmicStage');
    canvasEl = document.getElementById('cosmicCanvas');
    skipBtn = document.getElementById('cosmicSkip');
    if (!stageEl || !canvasEl) { revealFallback(); return; }

    const forceIntro = new URLSearchParams(window.location.search).has('intro');
    const reducedMotion = !forceIntro && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) { console.info('[cosmic-intro] skipped: prefers-reduced-motion is set'); revealFallback(); return; }
    if (!window.WebGLRenderingContext) { console.info('[cosmic-intro] skipped: no WebGLRenderingContext in this browser'); revealFallback(); return; }

    let ctxTest;
    try {
        ctxTest = canvasEl.getContext('webgl2') || canvasEl.getContext('webgl');
        if (!ctxTest) { console.info('[cosmic-intro] skipped: could not acquire a WebGL context'); revealFallback(); return; }
    } catch (e) {
        console.warn('[cosmic-intro] skipped: WebGL context creation threw', e);
        revealFallback();
        return;
    }

    PARTICLE_COUNT = isLowPower() ? PARTICLE_COUNT_MOBILE : PARTICLE_COUNT_DESKTOP;

    try {
        renderer = new THREE.WebGLRenderer({ canvas: canvasEl, antialias: true, powerPreference: 'high-performance' });
    } catch (e) {
        console.warn('[cosmic-intro] skipped: WebGLRenderer creation failed', e);
        revealFallback();
        return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x00000a);
    camera = new THREE.PerspectiveCamera(50, 1, 0.05, 3000);
    clock = new THREE.Clock();

    deepStars = buildStarfield(2200, 900, 1.1, 0.5);
    midStars = buildStarfield(1200, 400, 1.4, 0.3);
    scene.add(deepStars, midStars);

    const textureLoader = new THREE.TextureLoader();
    const [dayTex, nightTex, specTex, cloudsTex, moonTex] = await Promise.all([
        loadTexture(textureLoader, 'earth_atmos_2048.jpg'),
        loadTexture(textureLoader, 'earth_lights_2048.png'),
        loadTexture(textureLoader, 'earth_specular_2048.jpg'),
        loadTexture(textureLoader, 'earth_clouds_1024.png'),
        loadTexture(textureLoader, 'moon_1024.jpg'),
    ]);

    buildSolarSystem();
    if (dayTex) earth.material.uniforms.dayTexture.value = dayTex;
    if (nightTex) earth.material.uniforms.nightTexture.value = nightTex;
    if (specTex) earth.material.uniforms.specularTexture.value = specTex;
    if (cloudsTex) earth.clouds.material.alphaMap = cloudsTex;
    if (moonTex) earth.moon.material.map = moonTex;
    scene.add(solarSystemGroup);

    const logo = await generateLogoPoints(PARTICLE_COUNT);
    logoPositions = logo.positions;
    logoColors = logo.colors;
    logoIsWordmark = logo.isWordmark;

    const galaxyRadius = 190;
    const g = generateGalaxy(PARTICLE_COUNT, galaxyRadius, logoPositions, logoIsWordmark);
    galaxyPositions = g.positions;
    galaxyColors = g.colors;

    morphDelays = new Float32Array(PARTICLE_COUNT);
    for (let i = 0; i < PARTICLE_COUNT; i++) morphDelays[i] = Math.random() * 0.55;

    buildGalaxyPoints();
    scene.add(galaxyPoints);

    homeStarMarker = buildHomeStarMarker(galaxyRadius);
    scene.add(homeStarMarker);

    // MSAA render target so the composer's output is antialiased (the
    // WebGLRenderer's own antialias:true has no effect once post-processing
    // routes through offscreen render targets).
    const msaaTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    composer = new EffectComposer(renderer, msaaTarget);
    composer.addPass(new RenderPass(scene, camera));
    afterimagePass = new AfterimagePass(0);
    composer.addPass(afterimagePass);
    bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 1.15, 0.55, 0.15);
    composer.addPass(bloomPass);

    onResize();
    resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(stageEl);
    window.addEventListener('resize', onResize);

    skipBtn.addEventListener('click', () => { skipRequested = true; });
    skipBtn.classList.add('visible');

    document.body.classList.add('cosmic-active');
    stageEl.classList.add('active');

    clock.start();
    raf = requestAnimationFrame(animate);
}

export function dispose() {
    if (!disposed) teardown();
}
