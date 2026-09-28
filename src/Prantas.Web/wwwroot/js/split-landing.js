import * as THREE from '../lib/three/three.module.js';

// One shared WebGL scene behind the whole split landing area: an
// αστερισμοί-style constellation - a dusting of unrelated background stars,
// plus a hand-laid-out line drawing connecting a "root" star (by each name)
// to one star per brand, with the two people's constellations themselves
// bridged into a single connected graph. The stars are real DOM buttons (see
// Home.razor) positioned by the same percent layout used here, so they stay
// accessible and keyboard/focus-navigable; this module only draws the sky
// behind them and reacts to their hover/focus/click - hovering a star (a
// "sun") dollies the shared camera in on it.

function isLowPower() {
    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    const weak = (navigator.hardwareConcurrency || 4) <= 4;
    return small || weak;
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
    grad.addColorStop(0.5, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    dotTexture = new THREE.CanvasTexture(canvas);
    return dotTexture;
}

let glowTexture = null;
function getGlowTexture() {
    if (glowTexture) return glowTexture;
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.35)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    glowTexture = new THREE.CanvasTexture(canvas);
    return glowTexture;
}

// Each side's root (near the name) plus one star per brand, in
// percent-of-that-side's-OWN-half coordinates - identical to the percentages
// on the matching `.landing-star` buttons in Home.razor. Converted to
// whole-canvas coordinates in resize(), which also accounts for the halves
// being side-by-side on wide viewports vs. stacked under the CSS's
// 720px breakpoint (`@media (max-width: 720px)` in prantas.css).
const SIDES = {
    yanis: { color: 0xff8a00, root: [50, 16], stars: [[28, 36], [68, 48], [42, 68]] },
    eftyxia: { color: 0x22c7d8, root: [50, 16], stars: [[36, 42], [64, 60]] },
};
const STACKED_BREAKPOINT = '(max-width: 720px)';

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp01(x) { return Math.min(1, Math.max(0, x)); }

function makeAmbientLayer(count, spread, size, opacityRange, twinkleSpeedRange) {
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    const base = new Float32Array(count);
    const speed = new Float32Array(count);
    for (let i = 0; i < count; i++) {
        positions[i * 3] = (Math.random() - 0.5) * spread[0];
        positions[i * 3 + 1] = (Math.random() - 0.5) * spread[1];
        positions[i * 3 + 2] = 0;
        phase[i] = Math.random() * Math.PI * 2;
        base[i] = lerp(opacityRange[0], opacityRange[1], Math.random());
        speed[i] = lerp(twinkleSpeedRange[0], twinkleSpeedRange[1], Math.random());
        colors[i * 3] = colors[i * 3 + 1] = colors[i * 3 + 2] = 1;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const material = new THREE.PointsMaterial({
        size, sizeAttenuation: true, map: getDotTexture(), vertexColors: true,
        transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    return { points: new THREE.Points(geo, material), geo, material, colors, phase, base, speed, count };
}

// Flattens SIDES into one array of named stars: every side's root first (not
// hoverable - just an anchor), then every side's brand stars (hoverable
// links, "starKey" = `${side}:${indexWithinSide}` matches the DOM buttons).
function buildStarList() {
    const list = [];
    for (const [side, def] of Object.entries(SIDES)) {
        list.push({ side, starKey: null, pct: def.root, color: def.color, isRoot: true });
    }
    for (const [side, def] of Object.entries(SIDES)) {
        def.stars.forEach((pct, i) => {
            list.push({ side, starKey: `${side}:${i}`, pct, color: def.color, isRoot: false });
        });
    }
    return list;
}

class ConstellationScene {
    constructor(canvas) {
        this.canvas = canvas;
        this.container = canvas.parentElement;
        this.disposed = false;

        this.stars = buildStarList();
        this.starIndexByKey = new Map();
        this.stars.forEach((s, i) => { if (s.starKey) this.starIndexByKey.set(s.starKey, i); });
        const n = this.stars.length;
        this.starHover = new Array(n).fill(0);
        this.starHoverTarget = new Array(n).fill(0);
        this.starPulseStart = new Array(n).fill(-Infinity);

        // Camera dolly-in toward whichever star is focused (hovered/focused);
        // eases back out to the full constellation view once none is.
        this.focusIndex = -1;
        this.lastFocusIndex = -1;
        this.camCenter = [0, 0];
        this.camZoom = 1;
        this.baseHalfW = 0.5;
        this.baseHalfH = 0.5;

        this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

        this.scene = new THREE.Scene();
        this.camera = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.1, 10);
        this.camera.position.z = 1;

        // Two ambient layers - a dense, very dim/small "deep sky" of unrelated
        // background stars, plus a sparser, slightly brighter twinkling layer
        // - scattered over an area wide enough to cover every aspect ratio
        // we'll render at without regenerating.
        const lowPower = isLowPower();
        this.deepLayer = makeAmbientLayer(
            lowPower ? 220 : 420, [2.6, 1.15], 0.007, [0.12, 0.28], [0.15, 0.35]
        );
        this.midLayer = makeAmbientLayer(
            lowPower ? 100 : 190, [2.3, 1.05], 0.014, [0.4, 0.85], [0.4, 0.9]
        );
        this.scene.add(this.deepLayer.points);
        this.scene.add(this.midLayer.points);

        // Named stars: a stable base layout (used as the camera's dolly
        // target and the line anchors) plus a small per-star drift added
        // each frame so the constellation reads as alive, not a diagram.
        this.starBase = new Float32Array(n * 3);
        this.starDriftPhase = new Float32Array(n * 2);
        for (let i = 0; i < n * 2; i++) this.starDriftPhase[i] = Math.random() * Math.PI * 2;
        this.starPositions = new Float32Array(n * 3);
        this.starColors = new Float32Array(n * 3);

        // Each named star is a real THREE.Sprite pair (a bright core plus a
        // soft corona glow) rather than a point in a shared PointsMaterial
        // buffer. A Sprite's scale is in actual world units, so it grows
        // correctly and automatically as the camera dollies in (a
        // PointsMaterial's on-screen size is pixel-based and needs fragile,
        // GPU-dependent manual compensation to react to camera zoom at all -
        // that's what made zooming in on a star read as "nothing happens").
        this.baseCoreScale = 0.05;
        this.baseCoronaScale = 0.22;
        this.starSprites = this.stars.map((s) => {
            const color = new THREE.Color(s.color);
            const corona = new THREE.Sprite(new THREE.SpriteMaterial({
                map: getGlowTexture(), color, transparent: true, opacity: 0.35,
                depthWrite: false, blending: THREE.AdditiveBlending,
            }));
            const core = new THREE.Sprite(new THREE.SpriteMaterial({
                map: getDotTexture(), color, transparent: true, opacity: 1,
                depthWrite: false, blending: THREE.AdditiveBlending,
            }));
            this.scene.add(corona, core);
            return { core, corona, color };
        });

        // A scatter of small, unrelated "distant suns" purely for atmosphere -
        // not linked to anything, each flickering irregularly like a candle
        // flame rather than twinkling smoothly, so the sky reads as more
        // alive without competing with the named constellation stars.
        const smallSunCount = isLowPower() ? 9 : 16;
        this.smallSuns = [];
        for (let i = 0; i < smallSunCount; i++) {
            const warm = Math.random() < 0.5;
            const color = new THREE.Color(warm ? 0xffcf8a : 0xfff1d6);
            const corona = new THREE.Sprite(new THREE.SpriteMaterial({
                map: getGlowTexture(), color, transparent: true, opacity: 0.2,
                depthWrite: false, blending: THREE.AdditiveBlending,
            }));
            const core = new THREE.Sprite(new THREE.SpriteMaterial({
                map: getDotTexture(), color, transparent: true, opacity: 0.7,
                depthWrite: false, blending: THREE.AdditiveBlending,
            }));
            this.scene.add(corona, core);
            const baseCore = lerp(0.014, 0.03, Math.random());
            this.smallSuns.push({
                core, corona, baseCore, baseCorona: baseCore * 3.4,
                x: (Math.random() - 0.5) * 2.5, y: (Math.random() - 0.5) * 0.92,
                flicker: 0.7, flickerTarget: 0.7, flickerTimer: Math.random() * 0.3,
            });
        }

        // Constellation lines: for each side, root -> star0 -> star1 -> ...,
        // PLUS one bridge segment connecting the two roots, so Yanis's and
        // Eftyxia's constellations read as a single connected sky rather than
        // two separate diagrams. Positions rebuilt each frame from the
        // drifting star positions, right below. Uses vertex colors so the
        // bridge segment naturally gradients between the two accent colors.
        this.lineSegments = [];
        const sideRootIndex = {};
        this.stars.forEach((s, i) => { if (s.isRoot) sideRootIndex[s.side] = i; });
        for (const [side, def] of Object.entries(SIDES)) {
            let prev = sideRootIndex[side];
            def.stars.forEach((_, i) => {
                const cur = this.starIndexByKey.get(`${side}:${i}`);
                this.lineSegments.push([prev, cur]);
                prev = cur;
            });
        }
        const roots = Object.values(sideRootIndex);
        if (roots.length === 2) this.lineSegments.push([roots[0], roots[1]]);

        const lineCount = this.lineSegments.length;
        this.linePositions = new Float32Array(lineCount * 2 * 3);
        this.lineColors = new Float32Array(lineCount * 2 * 3);
        const lineGeo = new THREE.BufferGeometry();
        lineGeo.setAttribute('position', new THREE.BufferAttribute(this.linePositions, 3));
        lineGeo.setAttribute('color', new THREE.BufferAttribute(this.lineColors, 3));
        this.lineGeometry = lineGeo;
        this.lineMaterial = new THREE.LineBasicMaterial({
            vertexColors: true, transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending,
        });
        this.scene.add(new THREE.LineSegments(lineGeo, this.lineMaterial));

        this.resizeObserver = new ResizeObserver(() => this.resize());
        this.resizeObserver.observe(this.container);
        this.resize();
    }

    resize() {
        const w = this.container.clientWidth || 1;
        const h = this.container.clientHeight || 1;
        this.renderer.setSize(w, h, false);
        const aspect = w / h;
        this.baseHalfW = aspect / 2;
        this.baseHalfH = 0.5;

        // The canvas now spans the whole page (header included, so the logo
        // floats in the same starfield) but the star layout is still laid
        // out in percent-of-the-split-area terms, matching the DOM buttons
        // (which sit below the header in normal flow). Squash that into the
        // fraction of the page actually below the header.
        const headerEl = this.container.querySelector('.landing-header');
        const headerFracY = headerEl ? headerEl.getBoundingClientRect().height / h : 0;

        // The two halves sit side-by-side above the CSS breakpoint and
        // stacked below it (see `.landing-split`/`.landing-half` in
        // prantas.css) - each star's canvas position has to follow suit, or
        // it drifts away from the DOM button/label it's meant to sit under.
        const stacked = window.matchMedia(STACKED_BREAKPOINT).matches;
        const toWorld = (side, [xPct, yPct]) => {
            const xFull = stacked ? xPct : (side === 'yanis' ? xPct / 2 : 50 + xPct / 2);
            const yWithinSplit = stacked ? (side === 'yanis' ? yPct / 2 : 50 + yPct / 2) : yPct;
            const yFull = headerFracY * 100 + yWithinSplit * (1 - headerFracY);
            return [(xFull / 100 - 0.5) * aspect, 0.5 - yFull / 100];
        };
        this.stars.forEach((s, i) => {
            const [x, y] = toWorld(s.side, s.pct);
            this.starBase[i * 3] = x;
            this.starBase[i * 3 + 1] = y;
            this.starBase[i * 3 + 2] = 0;
        });
    }

    setStarHover(starKey, active) {
        const index = this.starIndexByKey.get(starKey);
        if (index === undefined) return;
        this.starHoverTarget[index] = active ? 1 : 0;
        if (active) this.focusIndex = index;
        else if (this.focusIndex === index) this.focusIndex = -1;
    }

    pulseStar(starKey) {
        const index = this.starIndexByKey.get(starKey);
        if (index === undefined) return;
        this.starPulseStart[index] = performance.now() / 1000;
    }

    updateAmbientLayer(layer, t) {
        for (let i = 0; i < layer.count; i++) {
            const b = layer.base[i] * (0.5 + 0.5 * Math.sin(t * layer.speed[i] + layer.phase[i]));
            layer.colors[i * 3] = layer.colors[i * 3 + 1] = layer.colors[i * 3 + 2] = b;
        }
        layer.geo.attributes.color.needsUpdate = true;
    }

    // Candle flicker: unlike the smooth sine-wave twinkle above, a real flame
    // jumps to a new brightness at irregular intervals and eases toward it -
    // approximated here by re-rolling a random target on a short random
    // timer and chasing it, instead of oscillating on a fixed period.
    updateSmallSuns(dt, fade) {
        for (const s of this.smallSuns) {
            s.flickerTimer -= dt;
            if (s.flickerTimer <= 0) {
                s.flickerTarget = 0.5 + Math.random() * 0.9;
                s.flickerTimer = 0.06 + Math.random() * 0.2;
            }
            s.flicker += (s.flickerTarget - s.flicker) * Math.min(1, dt * 9);
            const b = s.flicker;
            s.core.position.set(s.x, s.y, 0.05);
            s.corona.position.set(s.x, s.y, 0);
            s.core.scale.setScalar(s.baseCore * (0.8 + b * 0.35));
            s.corona.scale.setScalar(s.baseCorona * (0.6 + b * 0.7));
            s.core.material.opacity = (0.35 + b * 0.5) * fade;
            s.corona.material.opacity = (0.08 + b * 0.22) * fade;
        }
    }

    update(t, dt) {
        this.updateAmbientLayer(this.deepLayer, t);
        this.updateAmbientLayer(this.midLayer, t);

        // A slow, gentle drift per star (independent wander) so the
        // constellation itself feels alive rather than a static diagram. The
        // camera dolly target below still uses the stable `starBase`, so
        // zooming in doesn't chase this wobble.
        const n = this.stars.length;
        for (let i = 0; i < n; i++) {
            const px = this.starDriftPhase[i * 2];
            const py = this.starDriftPhase[i * 2 + 1];
            const dx = Math.sin(t * 0.35 + px) * 0.012;
            const dy = Math.cos(t * 0.28 + py) * 0.012;
            this.starPositions[i * 3] = this.starBase[i * 3] + dx;
            this.starPositions[i * 3 + 1] = this.starBase[i * 3 + 1] + dy;
            this.starPositions[i * 3 + 2] = 0;
        }

        // Camera zoom (computed before the per-star loop below, since it
        // drives how much the *other* stars need to fade - see there).
        if (this.focusIndex >= 0) this.lastFocusIndex = this.focusIndex;
        const targetZoom = this.focusIndex >= 0 ? 0.22 : 1;
        const ease = 1 - Math.pow(0.0005, dt);
        this.camZoom += (targetZoom - this.camZoom) * ease;

        // Only the focused star's own screen position is kept fixed while
        // zooming (see the camera block further down) - every other star
        // necessarily drifts away from its own DOM label as the frustum
        // shrinks around a different pivot (that's inherent to zooming
        // toward a single point, not a bug we can math our way out of while
        // still zooming toward the exact spot you're hovering). Once that
        // drift is visible it reads as "wrong star, disconnected haze", so
        // instead of fighting it, every star but the focused one - and its
        // corona - fades out as the zoom deepens, leaving only the star
        // you're actually approaching (and its line back to the rest of the
        // constellation, since lines inherit their endpoints' colors below).
        const otherFade = this.lastFocusIndex >= 0 ? lerp(1, 0.08, clamp01((1 - this.camZoom) * 1.4)) : 1;
        this.updateSmallSuns(dt, otherFade);

        // Per-star sprite position/scale/color, and (for the line colors
        // below) a plain RGB readout into `starColors`.
        let anyHover = 0;
        for (let i = 0; i < n; i++) {
            const s = this.stars[i];
            const sprite = this.starSprites[i];
            const fade = i === this.lastFocusIndex ? 1 : otherFade;
            const x = this.starPositions[i * 3], y = this.starPositions[i * 3 + 1];
            sprite.core.position.set(x, y, 0.1);
            sprite.corona.position.set(x, y, 0);

            if (s.isRoot) {
                this.starColors[i * 3] = (sprite.color.r * 0.7 + 0.3) * fade;
                this.starColors[i * 3 + 1] = (sprite.color.g * 0.7 + 0.3) * fade;
                this.starColors[i * 3 + 2] = (sprite.color.b * 0.7 + 0.3) * fade;
                sprite.core.scale.setScalar(this.baseCoreScale * 0.7);
                sprite.corona.scale.setScalar(this.baseCoronaScale * 0.6);
                sprite.core.material.opacity = fade;
                sprite.corona.material.opacity = 0.25 * fade;
                continue;
            }

            this.starHover[i] += (this.starHoverTarget[i] - this.starHover[i]) * Math.min(1, dt * 8);
            const hover = this.starHover[i];
            anyHover = Math.max(anyHover, hover);

            const pulseAge = t - this.starPulseStart[i];
            const pulse = pulseAge >= 0 && pulseAge < 0.45 ? (1 - pulseAge / 0.45) : 0;

            const glow = 0.55 + hover * 0.45 + pulse * 0.5;
            this.starColors[i * 3] = Math.min(1.6, sprite.color.r + glow) * fade;
            this.starColors[i * 3 + 1] = Math.min(1.6, sprite.color.g + glow) * fade;
            this.starColors[i * 3 + 2] = Math.min(1.6, sprite.color.b + glow) * fade;

            // This is what actually sells "zooming into a sun": the corona
            // swells far more dramatically than the core as you hover, on
            // top of the camera dolly-in (which grows both automatically,
            // being real world-space sprites).
            sprite.core.scale.setScalar(this.baseCoreScale * (1 + hover * 0.8 + pulse * 0.6));
            sprite.corona.scale.setScalar(this.baseCoronaScale * (1 + hover * 3.5 + pulse * 1.5));
            sprite.core.material.opacity = fade;
            sprite.corona.material.opacity = (0.3 + hover * 0.5 + pulse * 0.2) * fade;
        }

        // Lines follow the drifting star positions and pick up each
        // endpoint's own color (so the bridge between the two people's
        // constellations gradients naturally between their accents).
        for (let i = 0; i < this.lineSegments.length; i++) {
            const [a, b] = this.lineSegments[i];
            const li = i * 6, ci = i * 6;
            this.linePositions[li] = this.starPositions[a * 3];
            this.linePositions[li + 1] = this.starPositions[a * 3 + 1];
            this.linePositions[li + 2] = 0;
            this.linePositions[li + 3] = this.starPositions[b * 3];
            this.linePositions[li + 4] = this.starPositions[b * 3 + 1];
            this.linePositions[li + 5] = 0;
            this.lineColors[ci] = this.starColors[a * 3];
            this.lineColors[ci + 1] = this.starColors[a * 3 + 1];
            this.lineColors[ci + 2] = this.starColors[a * 3 + 2];
            this.lineColors[ci + 3] = this.starColors[b * 3];
            this.lineColors[ci + 4] = this.starColors[b * 3 + 1];
            this.lineColors[ci + 5] = this.starColors[b * 3 + 2];
        }
        this.lineGeometry.attributes.position.needsUpdate = true;
        this.lineGeometry.attributes.color.needsUpdate = true;
        this.lineMaterial.opacity = 0.3 + anyHover * 0.25 + Math.sin(t * 0.5) * 0.05;

        // Apply the camera zoom computed above the star loop.
        //
        // Deliberately NOT "pan the camera center to the star" - that makes
        // the star drift toward the middle of the screen as it zooms, away
        // from its own DOM button/label (which never moves, since it's a
        // plain CSS-positioned element). The camera has to zoom in AROUND
        // the star's own fixed screen position instead, so it swells in
        // place, exactly under its label, and it's unmistakably the one you
        // hovered - not whatever else happens to land in the middle.
        //
        // For a star at world position P, sitting at the default (camZoom=1,
        // camCenter=0) screen fraction fracX = 0.5 + P.x/(2*baseHalfW), the
        // camera center that keeps P at that same screen fraction for any
        // zoom level solves out to camCenter = P * (1 - camZoom) (halfW
        // shrinks by the zoom factor, and P's own coordinate cancels out of
        // the fraction equation exactly at that value).
        if (this.lastFocusIndex >= 0) {
            const px = this.starBase[this.lastFocusIndex * 3];
            const py = this.starBase[this.lastFocusIndex * 3 + 1];
            this.camCenter[0] = px * (1 - this.camZoom);
            this.camCenter[1] = py * (1 - this.camZoom);
        } else {
            this.camCenter[0] = 0;
            this.camCenter[1] = 0;
        }

        const halfW = this.baseHalfW * this.camZoom;
        const halfH = this.baseHalfH * this.camZoom;
        this.camera.left = this.camCenter[0] - halfW;
        this.camera.right = this.camCenter[0] + halfW;
        this.camera.top = this.camCenter[1] + halfH;
        this.camera.bottom = this.camCenter[1] - halfH;
        this.camera.updateProjectionMatrix();
    }

    render() { this.renderer.render(this.scene, this.camera); }

    // Projects a star's current (drifting, camera-zoomed) world position into
    // container-relative CSS pixels, so the DOM tether line can follow it -
    // including while it's zoomed off past the edge of the visible canvas.
    getStarProjectedPx(starKey) {
        const index = this.starIndexByKey.get(starKey);
        if (index === undefined) return null;
        if (!this._scratchVec3) this._scratchVec3 = new THREE.Vector3();
        const v = this._scratchVec3.set(this.starPositions[index * 3], this.starPositions[index * 3 + 1], 0);
        v.project(this.camera);
        const w = this.container.clientWidth || 1;
        const h = this.container.clientHeight || 1;
        return [(v.x * 0.5 + 0.5) * w, (1 - (v.y * 0.5 + 0.5)) * h];
    }

    getStarHoverAmount(starKey) {
        const index = this.starIndexByKey.get(starKey);
        return index === undefined ? 0 : this.starHover[index];
    }

    dispose() {
        if (this.disposed) return;
        this.disposed = true;
        this.resizeObserver.disconnect();
        for (const layer of [this.deepLayer, this.midLayer]) {
            layer.geo.dispose();
            layer.material.dispose();
        }
        for (const sprite of this.starSprites) {
            sprite.core.material.dispose();
            sprite.corona.material.dispose();
        }
        for (const sun of this.smallSuns) {
            sun.core.material.dispose();
            sun.corona.material.dispose();
        }
        this.lineGeometry.dispose();
        this.lineMaterial.dispose();
        this.renderer.dispose();
    }
}

let scene = null;
let raf = null;
let clock = null;
let disposed = false;
let landingEl = null;
const lineEls = new Map();
const starButtons = new Map();

// Clips the segment (x0,y0)-(x1,y1) to the rectangle [minX,maxX]x[minY,maxY],
// assuming (x0,y0) starts inside it - returns the point where the segment
// first exits, or (x1,y1) unchanged if it never leaves. Used to point the
// tether line at an off-screen sun without drawing past the visible canvas.
function clampLineToRect(x0, y0, x1, y1, minX, minY, maxX, maxY) {
    if (x1 >= minX && x1 <= maxX && y1 >= minY && y1 <= maxY) return [x1, y1];
    const dx = x1 - x0, dy = y1 - y0;
    let bestT = 1;
    const candidates = [];
    if (dx !== 0) { candidates.push((minX - x0) / dx); candidates.push((maxX - x0) / dx); }
    if (dy !== 0) { candidates.push((minY - y0) / dy); candidates.push((maxY - y0) / dy); }
    for (const t of candidates) {
        if (t < 0 || t >= bestT) continue;
        const px = x0 + dx * t, py = y0 + dy * t;
        if (px >= minX - 0.5 && px <= maxX + 0.5 && py >= minY - 0.5 && py <= maxY + 0.5) bestT = t;
    }
    return [x0 + dx * bestT, y0 + dy * bestT];
}

function updateStarLines() {
    if (!scene || !landingEl) return;
    const rect = landingEl.getBoundingClientRect();
    const margin = 20;
    const minX = margin, minY = margin, maxX = rect.width - margin, maxY = rect.height - margin;
    for (const [starKey, line] of lineEls) {
        const btn = starButtons.get(starKey);
        const proj = scene.getStarProjectedPx(starKey);
        if (!btn || !proj) { line.style.opacity = 0; continue; }
        const btnRect = btn.getBoundingClientRect();
        const anchorX = btnRect.left + btnRect.width / 2 - rect.left;
        const anchorY = btnRect.top + btnRect.height / 2 - rect.top;
        const [tx, ty] = clampLineToRect(anchorX, anchorY, proj[0] - rect.left, proj[1] - rect.top, minX, minY, maxX, maxY);
        line.setAttribute('x1', anchorX);
        line.setAttribute('y1', anchorY);
        line.setAttribute('x2', tx);
        line.setAttribute('y2', ty);
        const hover = scene.getStarHoverAmount(starKey);
        line.style.opacity = String(0.35 + hover * 0.55);
        line.style.strokeWidth = String(1 + hover * 0.8);
    }
}

function animate() {
    if (disposed) return;
    const t = clock.getElapsedTime();
    // Some throttled/backgrounded-tab conditions report a near-zero delta on
    // an otherwise-ticking rAF loop (the frame count keeps climbing but the
    // measured dt collapses to ~0), which would silently stall every
    // time-based ease - hover glow, twinkle, and especially the camera zoom -
    // to an imperceptible crawl without ever throwing. Floor it so easing
    // always makes visible, bounded progress per frame.
    const dt = Math.min(Math.max(clock.getDelta(), 1 / 240), 0.1);
    if (scene) {
        // A bug in a single frame's update must never silently kill the
        // whole rAF loop (that would freeze every animation - twinkle, hover
        // glow, zoom - dead in the water with no visible error).
        try {
            scene.update(t, dt);
            scene.render();
            updateStarLines();
        } catch (e) {
            console.error('[split-landing] frame update failed', e);
        }
    }
    raf = requestAnimationFrame(animate);
}

export function init() {
    disposed = false;
    const canvas = document.getElementById('constellationCanvas');
    if (!canvas || !window.WebGLRenderingContext) return;

    try {
        scene = new ConstellationScene(canvas);
    } catch (e) {
        console.error('[split-landing] failed to build constellation scene', e);
        scene = null;
        return;
    }

    landingEl = document.querySelector('.landing');
    const linesSvg = document.querySelector('.landing-star-lines');
    lineEls.clear();
    starButtons.clear();

    document.querySelectorAll('.landing-constellation').forEach((wrap) => {
        const side = wrap.dataset.constellation;
        wrap.querySelectorAll('.landing-star').forEach((el) => {
            const starKey = `${side}:${el.dataset.star}`;
            const setHover = (active) => scene && scene.setStarHover(starKey, active);
            el.addEventListener('pointerenter', () => setHover(true));
            el.addEventListener('pointerleave', () => setHover(false));
            el.addEventListener('focus', () => setHover(true));
            el.addEventListener('blur', () => setHover(false));
            el.addEventListener('click', () => scene && scene.pulseStar(starKey));

            starButtons.set(starKey, el);
            if (linesSvg) {
                const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                line.setAttribute('class', 'landing-star-line');
                line.style.stroke = side === 'yanis' ? 'var(--prantas-papaya)' : 'var(--prantas-petrol)';
                linesSvg.appendChild(line);
                lineEls.set(starKey, line);
            }
        });
    });

    clock = new THREE.Clock();
    raf = requestAnimationFrame(animate);
}

export function dispose() {
    disposed = true;
    if (raf) cancelAnimationFrame(raf);
    if (scene) scene.dispose();
    scene = null;
    for (const line of lineEls.values()) line.remove();
    lineEls.clear();
    starButtons.clear();
    landingEl = null;
}
