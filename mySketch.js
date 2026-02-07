// arrays to hold the animated visual objects
let streams = []; // ink/water stroke stuff
let blots = []; // "BUM" blobs (for bass)

// colors for the streams and the w o r l d
const STREAM_COUNT = 20;
const PURPLES = ["#1c0628", "#3a0a5a", "#6d23b6", "#b5179e", "#7b2cbf"];
const ORANGES = ["#ffb000", "#ff7a00", "#ffd166", "#f6bd60", "#f28482"];

// mouse movement interaction - act 1
let travel = 0; // mouse travel distance
let motionAmt = 0; // smoothed interaction amt... (recommended by gpt)
const TRAVEL_TO_FULL = 1200; // travel to full extent
const DECAY = 0.0016; // how quickly interaction fades when mouse stops moving

// click-driven performance state
let clickCount = 0; // advances the "script"
let lastClickAt = 0; // prevents accidental double clicks

// text layout (padding)
let pad = 56;

// script for act 1 of lyrics, timed (clicks 1-4)
const L1 = "i'm an orange moon";
const L2 = "i'm an ORANGE moon";
const L3 = "reflecting the light of the";
const L4 = "      s u n"; // spacing adds d r a m a

// act 2 of lyrics, timed (clicks 9-12)
const A1 = "aaauuuu,";
const A2 = "aaauu ah aaauuuu,";
const A3 = "aaaaauuu,";
const A4 = "aau ahh aaaaauuuuuu!";

// this holds computed positions for each line of text
let scriptPos = {};
let lyricFade = 1.0; // fades act 1 lyrics away once harmony begins

// movement/animation of the Sun icon (during "sun" click)
let sunPulse = 0;
const SUN_PULSE_FRAMES = 340; // duration
let sunAnchor = { x: 0, y: 0 }; // where sun aura is centered (computed from "sun" text)

// SHIMMERRRRRRR
let shimmerBoost = 0;

// stable random seeds used to generate consistent fog field in end
let fogSeeds = [];


// ----- :)

// creates canvas, sets typography, lays out text positions
// instantiates the stream objects, seeds thje fog, then clears or reset visuals
// assistance from online assistance + chat
function setup() {
  createCanvas(windowWidth, windowHeight);
  pixelDensity(1);

  textFont("Georgia");
  textAlign(LEFT, TOP);
  layoutScriptPositions(); // compute initial text anchors based on screen size

  // create flowing streams (main motion "texture", fills negative space)
  streams = [];
  for (let i = 0; i < STREAM_COUNT; i++) streams.push(new Stream(i));

  // create stable fog seeds so the fog has a coherent "character" over time
  fogSeeds = [];
  for (let i = 0; i < 18; i++) fogSeeds.push(random(1000));

  resetVisualsOnly();
}


// runs every frame (animation loop)
// updates interaction state, progression for act & color
// draws background wash / trails, streams, shimmer, fog, sun aura, blots, and text
function draw() {
	// detects whether the mouse moved this frame (helps decay interaction when still)
  const moving = (abs(movedX) + abs(movedY) > 0.10);

  // motionAmt only matters in act 1; based on accumulated mouse travel
  let target = constrain(travel / TRAVEL_TO_FULL, 0, 1);
  if (!moving) target = max(0, target - DECAY * 60);
  motionAmt = lerp(motionAmt, target, 0.03);

  // lyric reveal vs effect timing (unchanged for the first four lyric clicks)
  const lyricStep = min(clickCount, 4);
  const effectStep = constrain(clickCount - 1, 0, 4);

  // world color logic:
  // - orange builds via effectStep (0-4)
  // - "BUM" section (click 5-8) pulls it back into purple progressively
  const orangeBuild = computeOrangeBuild(effectStep);
  const returnAmt = computePurpleReturn(clickCount); // 0-1 during BUMs/harmony
  const orangeLevel = constrain(orangeBuild * (1.0 - returnAmt), 0, 1);

  // act determines overall behavior (act 1 = build, act 2 = BUM, act 3 = harmony world)
  const act = getAct(clickCount);

  // fade early lyrics once harmony begins
  if (clickCount >= 9) lyricFade = lerp(lyricFade, 0.0, 0.08);
  else lyricFade = lerp(lyricFade, 1.0, 0.10);

  // background wash (keeps trails but prevents muddy buildup)
  const bgCol = computeBackgroundColor(act, orangeLevel, returnAmt);
  const washAlpha = computeWashAlpha(act, orangeLevel);
  noStroke();
  fill(colorWithAlpha(bgCol, washAlpha));
  rect(0, 0, width, height);

  // adds subtle edge darkening for depth (stage lighting)
  drawVignette(0.12);

  // update + draw flowing streams (calligraphic)
  for (let s of streams) {
    s.step(act, returnAmt);
    s.draw(orangeLevel, act, motionAmt, returnAmt);
  }

  // shimmer build-up - more glitter overall (rises during sun pulse)
  shimmerBoost = lerp(shimmerBoost, sunPulse > 0 ? 1.0 : 0.0, 0.06);

  // progress-based shimmer shaping (smoothed)
  const progLift = smoothstep(1, 8, clickCount);
  const orangeShine = smoothstep(0.15, 1.0, orangeLevel);
  const harmonyLift = (clickCount >= 9) ? smoothstep(9, 12, clickCount) : 0.0;

  const baseShimmer = (0.55 * orangeShine + 0.40 * progLift) * (act === 3 ? 0.80 : 1.0);
  const shimmerAmt = constrain(baseShimmer + 1.05 * shimmerBoost + 0.95 * harmonyLift, 0, 1);

  // draw glitter field
  drawShimmer(shimmerAmt, act, returnAmt);

  // expansive end fog (water-like purple field)
  if (clickCount >= 9) {
    const bloom = smoothstep(9, 12, clickCount);
    drawPurpleFog(bloom);
  }

  // sun aura (counts down each frame after starting on click 4)
  if (sunPulse > 0) {
    drawSunAura(sunPulse / SUN_PULSE_FRAMES);
    sunPulse--;
  }

  // bass hit blots (BUM) - update/draw each and delete dead ones 
  for (let i = blots.length - 1; i >= 0; i--) {
    blots[i].update();
    blots[i].draw();
    if (blots[i].dead) blots.splice(i, 1);
  }

  // draw lyric text for this frame
  drawScriptText(lyricStep, clickCount, orangeLevel, act, lyricFade, returnAmt);
}


// tracks mouse travel distance to drive subtle interaction in act 1
function mouseMoved() {
  travel += dist(mouseX, mouseY, pmouseX, pmouseY);
  travel = min(travel, TRAVEL_TO_FULL * 1.2);
}

// advances staged performance by one click 
// triggers sun aura (c4), bass blots (c5-8), & reduced motion during harmony
function mousePressed() {
  const now = millis();
  if (now - lastClickAt < 220) return; // prevents accidental multi-clicks
  lastClickAt = now;
  
  clickCount++;

  // sun begins with the "sun" appearing
  if (clickCount === 4) {
    sunPulse = SUN_PULSE_FRAMES;
  }

  // BUM section: clicks 5–8 (no pause)
  if (clickCount >= 5 && clickCount <= 8) {
    spawnBassBlot(mouseX, mouseY);
    travel *= 0.33;
  }

  // harmony zone calms motion
  if (clickCount >= 9) travel *= 0.22;
}

// press 'R' to reset
function keyPressed() {
  if (key === 'r' || key === 'R') resetPerformance();
}

// resets visual/animation state but not clickCount
// clears canvas, removes blots, and resets interaction variables
function resetVisualsOnly() {
  travel = 0;
  motionAmt = 0;
  lyricFade = 1.0;
  sunPulse = 0;
  shimmerBoost = 0;
  blots = [];
  background("#05040a");
}

// resets entire piece to beginning (clickCount = 0)
function resetPerformance() {
  clickCount = 0;
  resetVisualsOnly();
}

// act logic

// converts clickCount into an act numnber
// 1 = orange build + sun movement
// 2 = BUM bass hits (purple starts coming back)
// 3 = harmony & expansive purple dimension
function getAct(c) {
  if (c <= 4) return 1; 
  if (c <= 8) return 2; 
  return 3;
}

// returns a stepped 0-1 valye representing how "orange" the world should be
// based on effectStep (tied to first four lyric clicks)
function computeOrangeBuild(effectStep) {
  if (effectStep <= 0) return 0.0;
  const stepped = [0.0, 0.30, 0.56, 0.82, 1.0]; // values through experimentation & chat assistance
  return stepped[effectStep] ?? 1.0; 
}

// returns 0-1 - how much purple has reclaimed the world
// 0 prior to c5 
// ramps up throughout c5-8
// stays 1 post-c8
function computePurpleReturn(clickCount) {
  if (clickCount < 5) return 0.0;        // before BUMs
  if (clickCount <= 8) {
    const k = (clickCount - 5) / 3;      // 0-1 over 4 clicks
    return easeInOut(k);
  }
  // after BUMs it's fully purple
  return 1.0;
}

// background
// builds backrgound color by blending the following:
// 1. dark base + warm haze during orange
// transitions toward deep purple as returnAmt increases
// adds extra bloom in act 3
function computeBackgroundColor(act, orangeLevel, returnAmt) {
  const baseDark = color("#07050e");
  const dusk = color("#241225");
  const haze = color("#3a1e10");
  const glow = color("#6a3214");

  const purpleSea = color("#0f0618");
  const purpleBloom = color("#1a0828");

  const bgMix1 = lerpColor(baseDark, dusk, 0.55);
  const bgMix2 = lerpColor(haze, glow, 0.62);
  let bg = lerpColor(bgMix1, bgMix2, orangeLevel * 0.92);

  // as purple returns, shift to purple sea
  bg = lerpColor(bg, purpleSea, 0.75 * returnAmt);
  if (act === 3) bg = lerpColor(bg, purpleBloom, 0.45);

  return bg;
}

// controls how quickly trail wash clears the canvas
// higher alpha = faster clearance, lower = longe rtraisl
function computeWashAlpha(act, orangeLevel) {
  // faster disappearance of trails but keep waterlike aura
  const base = (act === 3) ? 13 : 15;
  const extra = lerp(2, 15, orangeLevel);
  return base + extra;
}

// streams
// moving calligraphic "ink stream"
// each stream uses gradient to drift smoothly across canvas
// draws either a line or curved stroke, depending on the act

class Stream {
	// initializes stream's position, seed, color indices, thickness, & control pt.
  constructor(i) {
    this.pos = createVector(random(width), random(height));
    this.prev = this.pos.copy();
    this.seed = random(1000);

    this.pi = i % PURPLES.length;
    this.oi = i % ORANGES.length;

    this.w = random(9.5, 17.0);
    this.a = random(10, 18);

    // for calligraphic curves; control pt.
    this.ctrl = this.pos.copy();
  }
	
  // updates stream's position each frame; chat recommendation (Perlin noise)
  // act 3 = slower & watery motion, ctrl lags to create curves
  step(act, returnAmt) {
    this.prev.set(this.pos);

    const t = frameCount * 0.0017;
    const freq = (act === 3) ? 0.00092 : 0.00125; // slower, more watery in act 3
    const spin = (act === 3) ? 5.0 : 2.1;

    // water-like drift (adds small global swell)
    const swell = 0.6 + 0.7 * returnAmt;
    const n = noise(this.pos.x * freq + this.seed, this.pos.y * freq + this.seed, t * swell);
    const ang = n * TWO_PI * spin;

    const spd = (act === 3) ? 1.10 : 1.02;
    this.pos.x += cos(ang) * spd;
    this.pos.y += sin(ang) * spd;

    // ctrl pt. trails & offsets perpendicular to flow for brushstroke feel
    this.ctrl.x = lerp(this.ctrl.x, this.pos.x + cos(ang + PI / 2) * 28 * returnAmt, 0.08);
    this.ctrl.y = lerp(this.ctrl.y, this.pos.y + sin(ang + PI / 2) * 28 * returnAmt, 0.08);

    const wrapped = this.wrap();
    if (wrapped) this.prev.set(this.pos); // avoid long line when wrapping across screen
  }

  // if a stream exits bounds, wrap to opposite side
  // returns True if wrapping occurs
  wrap() {
    let wrapped = false;
    const padW = 90;
    if (this.pos.x < -padW) { this.pos.x = width + padW; wrapped = true; }
    if (this.pos.x > width + padW) { this.pos.x = -padW; wrapped = true; }
    if (this.pos.y < -padW) { this.pos.y = height + padW; wrapped = true; }
    if (this.pos.y > height + padW) { this.pos.y = -padW; wrapped = true; }
    return wrapped;
  }

  // renders stream stroke
  // color blends purple to orange w/orangeLevel
  // goes back to purple as returnAmt increases
  // uses curved stroke during Act 3 (or once purple return is strong)
  draw(orangeLevel, act, motionAmt, returnAmt) {
    const interact = (act === 1) ? motionAmt : 0.0;

    const inner = color(PURPLES[this.pi]);
    const world = color(ORANGES[this.oi]);
    let c = lerpColor(inner, world, orangeLevel);

    // in later acts, go more toward purple regardless of orangeLevel
    const lush = lerpColor(color("#7b2cbf"), color("#b5179e"), 0.55);
    c = lerpColor(c, lush, 0.70 * returnAmt);

    drawingContext.save();
    drawingContext.shadowBlur = lerp(14, 38, returnAmt); // shadow
    drawingContext.shadowColor = colorWithAlpha(c, this.a * 2.4);

    // thicker + inkier in act 3
    const thick = (act === 3) ? 1.25 : 1.0;
    const alpha = this.a * (0.58 + 0.48 * interact) * (0.85 + 0.35 * returnAmt);

    stroke(colorWithAlpha(c, alpha));
    strokeWeight(this.w * thick);
    strokeCap(ROUND);
    noFill();

    const wob = (act === 3) ? 10 : 6;

	 // different noise
    const x1 = this.prev.x + (noise(this.seed + 2, frameCount * 0.01) - 0.5) * wob;
    const y1 = this.prev.y + (noise(this.seed + 6, frameCount * 0.01) - 0.5) * wob;
    const x2 = this.pos.x + (noise(this.seed + 9, frameCount * 0.01) - 0.5) * wob;
    const y2 = this.pos.y + (noise(this.seed + 12, frameCount * 0.01) - 0.5) * wob;

    // waterlike calligraphy - quadratic curve (assistance)
    if (act === 3 || returnAmt > 0.35) {
      beginShape();
      curveVertex(x1, y1);
      curveVertex(x1, y1);
      curveVertex(this.ctrl.x, this.ctrl.y);
      curveVertex(x2, y2);
      curveVertex(x2, y2);
      endShape();
    } else {
      line(x1, y1, x2, y2);
    }

    drawingContext.restore();
  }
}

// "feels like GLITTERRRRR"

// draws glitter particles across
// amount controls quantity & opacity/brightness
// act 3 - colors shift toward purple/white sparkle
function drawShimmer(amount, act, returnAmt) {
  if (amount <= 0.01) return;

  const base = (act === 3) ? 52 : 38; // more glitter
  const count = floor(lerp(10, base, amount));

  noStroke();
  for (let i = 0; i < count; i++) {
    const x = random(width);
    const y = random(height);

    // slightly larger glitter near end
    const r = random(1.1, lerp(5.8, 8.2, returnAmt));

    let c;
    if (act === 3 || returnAmt > 0.75) {
      const p1 = color("#b5179e");
      const p2 = color("#7b2cbf");
      c = lerpColor(p1, p2, random());
      c = lerpColor(c, color("#ffffff"), 0.10);
    } else {
      c = lerpColor(color("#ffffff"), color("#ffd166"), 0.75);
    }

    const a = (act === 3 ? 24 : 18) + 98 * amount;
    fill(colorWithAlpha(c, a));
    circle(x, y, r);
  }
}

// expansive purple fog

// creates drift for purple fog blobs, soft halos, & pearlish sparkles
// amount (0-1) controls intensity, size, & density during c9-12
function drawPurpleFog(amount) {
  if (amount <= 0.01) return;

  // fog ribbons
  const layers = floor(lerp(4, 10, amount));
  noStroke();

  for (let k = 0; k < layers; k++) {
    const seed = fogSeeds[k % fogSeeds.length];
    const t = frameCount * 0.003 + seed;

    // drifting center
    const cx = width * noise(seed, t);
    const cy = height * noise(seed + 50, t);

    const rr = lerp(90, 360, amount) * (0.7 + 0.6 * noise(seed + 100, t));
    const col = lerpColor(color("#7b2cbf"), color("#b5179e"), noise(seed + 200, t));
    const a = 6 + 18 * amount;

    // big soft fog body
    fill(colorWithAlpha(col, a));
    circle(cx, cy, rr);

    // watery “halo” ripples (superrr soft)
    for (let i = 0; i < 3; i++) {
      const ring = rr * (0.65 + i * 0.22);
      fill(colorWithAlpha(col, a * 0.6));
      circle(cx + random(-8, 8), cy + random(-8, 8), ring);
    }

    // pearls inside fog
    const pearls = floor(lerp(3, 9, amount));
    for (let j = 0; j < pearls; j++) {
      const px = cx + random(-rr * 0.35, rr * 0.35);
      const py = cy + random(-rr * 0.35, rr * 0.35);
      fill(colorWithAlpha("#ffffff", 10 + 24 * amount));
      circle(px, py, random(1.0, 5.2));
    }
  }
}

// sun auraaa

// draws expanding sun aura centered at sunAnchor
// p is normalized progress value (sunPulse / SUN_PULSE_FRAMES)
function drawSunAura(p) {
  const tRaw = 1 - p;
  const t = easeInOut(tRaw);

  const cx = sunAnchor.x;
  const cy = sunAnchor.y;

  const auraMax = lerp(150, 350, t); // auramaxxing...
  const coreMax = lerp(18, 46, t);

  noStroke();
  for (let i = 0; i < 7; i++) {
    const rr = auraMax * (0.32 + i * 0.13);
    const aa = 34 * (1 - tRaw) * (1 - i * 0.11);
    const col = lerpColor(color("#ffe7a3"), color("#ffb000"), i / 7);
    fill(colorWithAlpha(col, aa));
    circle(cx, cy, rr);
  }

  const coreCol = lerpColor(color("#fff1c1"), color("#ffb000"), 0.55);
  fill(colorWithAlpha(coreCol, 120 * (1 - tRaw)));
  circle(cx, cy, coreMax * 2.2);

  stroke(colorWithAlpha("#ffd166", 92 * (1 - tRaw)));
  strokeWeight(3);
  strokeCap(ROUND);

  const rays = 16;
  const rayR = lerp(50, 150, t);
  for (let i = 0; i < rays; i++) {
    const ang = (TWO_PI * i) / rays + t * 0.40;
    const r1 = coreMax * 1.0;
    const r2 = rayR * (0.78 + 0.25 * noise(i * 10, frameCount * 0.02));
    line(cx + cos(ang) * r1, cy + sin(ang) * r1, cx + cos(ang) * r2, cy + sin(ang) * r2);
  }

  // dust sparkles around aura (floating particles)	
  noStroke();
  const dust = 28;
  for (let i = 0; i < dust; i++) {
    const ang = random(TWO_PI);
    const rr = random(coreMax * 1.2, rayR * 0.95);
    const x = cx + cos(ang) * rr;
    const y = cy + sin(ang) * rr;
    fill(colorWithAlpha("#ffffff", 52 * (1 - tRaw)));
    circle(x, y, random(1.4, 5.2));
  }
}

// BUMMMMMMM

// adds a new BasBlot at the given position (BUM clicks)
function spawnBassBlot(x, y) {
  blots.push(new BassBlot(x, y));
}

// a single "bass BUM" blobbb expanding & fading
class BassBlot {
  // initializes position, life span, size range, & noise seed
  constructor(x, y) {
    this.x = x;
    this.y = y;
    this.life = 0;
    this.maxLife = 170;
    this.dead = false;
    this.r0 = random(190, 320);   // bigger = bass
    this.seed = random(1000);
  }

  // advances blot's age & marks dead after expiration
  update() {
    this.life++;
    if (this.life > this.maxLife) this.dead = true;
  }

  // renders organic multi-circle blot w/a soft inner glow
  // smoothPulse() shapes the rise & fall of opacity
  draw() {
    const t = this.life / this.maxLife;
    const fade = smoothPulse(t);

    const r = this.r0 * (0.70 + 0.60 * (1 - t));
    const a = 170 * fade;

    const c1 = color("#7b2cbf");
    const c2 = color("#b5179e");
    const c = lerpColor(c1, c2, noise(this.seed, frameCount * 0.01));

    noStroke();
    fill(colorWithAlpha(c, a));

    const blobs = 12;
    for (let i = 0; i < blobs; i++) {
      const ang = (TWO_PI * i) / blobs;
      const rr = r * (0.30 + 0.28 * noise(this.seed + i, frameCount * 0.02));
      const ox = cos(ang) * rr * 0.30;
      const oy = sin(ang) * rr * 0.24;
      circle(this.x + ox, this.y + oy, rr);
    }

    // inner glow makes bass hit feel lit from inside
    fill(colorWithAlpha("#ffffff", 20 * fade));
    circle(this.x, this.y, r * 0.32);
  }
}

// text

// draws act 1 lyrics (lyricStep), BUM counter (c5-8), harmony lines during c9-12 w/breathing alpha
// updates sunAnchor when "sun" lyric is drawn
function drawScriptText(lyricStep, clickCount, orangeLevel, act, lyricFade, returnAmt) {
  const lf = lyricFade;

  // Lyrics turn purple at BUM section start (click 5)
  const lyricsShouldBePurple = (clickCount >= 5);

  if (lyricStep >= 1) drawLyricLine(L1, scriptPos.l1.x, scriptPos.l1.y, 30, lerp(90, 150, orangeLevel) * lf, orangeLevel, lyricsShouldBePurple, returnAmt);
  if (lyricStep >= 2) drawLyricLine(L2, scriptPos.l2.x, scriptPos.l2.y, 34, lerp(110, 180, orangeLevel) * lf, orangeLevel, lyricsShouldBePurple, returnAmt);
  if (lyricStep >= 3) drawLyricLine(L3, scriptPos.l3.x, scriptPos.l3.y, 30, lerp(120, 200, orangeLevel) * lf, orangeLevel, lyricsShouldBePurple, returnAmt);

  if (lyricStep >= 4) {
    const size = 48;
    const alpha = lerp(160, 230, orangeLevel) * lf;
    drawLyricLine(L4, scriptPos.l4.x, scriptPos.l4.y, size, alpha, orangeLevel, lyricsShouldBePurple, returnAmt);

    // compute sun anchor position - aura aligned & centered on "sun"
    textSize(size);
    const prefixW = textWidth("the ");
    const sunW = textWidth("sun");
    sunAnchor.x = scriptPos.l4.x + prefixW + sunW * 0.5;
    sunAnchor.y = scriptPos.l4.y + size * 0.62;
  }

  // BUM counter (immediately after "sun") - c5–8
  if (clickCount >= 5 && clickCount <= 8) {
    const bumIndex = clickCount - 4; // 1..4
    drawTextSoft(`BUM ${bumIndex}`, scriptPos.dropNote.x, scriptPos.dropNote.y, 18, 55, true);
  }

  // harmony text w/breathing pulse (c9–12)
  const breath = harmonyBreath(clickCount);
  if (clickCount >= 9)  drawTextSoft(A1, scriptPos.a1.x, scriptPos.a1.y, 34, 84 + 40 * breath, true);
  if (clickCount >= 10) drawTextSoft(A2, scriptPos.a2.x, scriptPos.a2.y, 30, 78 + 40 * breath, true);
  if (clickCount >= 11) drawTextSoft(A3, scriptPos.a3.x, scriptPos.a3.y, 34, 84 + 40 * breath, true);
  if (clickCount >= 12) drawTextSoft(A4, scriptPos.a4.x, scriptPos.a4.y, 30, 78 + 40 * breath, true);
}

// draws one lyric line with white/orange tint (act 1) or purple tint (act 2-3)
// prints faint echo copy for more glow
function drawLyricLine(str, x, y, size, alpha, orangeLevel, forcePurple, returnAmt) {
  let col;
  if (forcePurple) {
    const p = lerpColor(color("#7b2cbf"), color("#b5179e"), 0.55);
    col = lerpColor(p, color("#ffffff"), 0.12);
  } else {
    col = lerpColor(color("#ffffff"), color("#ffe8c9"), smoothstep(0.25, 0.9, orangeLevel));
  }

  fill(colorWithAlpha(col, alpha));
  textStyle(NORMAL);
  textSize(size);
  text(str, x, y);

  // soft echo for touching glow; second pass
  fill(colorWithAlpha(col, alpha * (0.55 + 0.25 * returnAmt)));
  text(str, x + 0.7, y);
}

// produces 0-1 breathing value (sin wave & eased; math assistance)
// used to pulse harmony text opacity so it seems more alive
function harmonyBreath(clickCount) {
  if (clickCount < 9) return 0.0;
  const t = frameCount * 0.013;
  const s = (sin(t) + 1) / 2;
  return easeInOut(s);
}

// draws soft italic text w/faint dupe for glow
// used for labels like BUM & "aaaauuuu"
function drawTextSoft(str, x, y, size, alpha, italic) {
  textSize(size);
  fill(255, alpha);
  textStyle(italic ? ITALIC : NORMAL);
  text(str, x, y);
  fill(255, alpha * 0.65);
  text(str, x + 0.6, y);
}

// positions (logic from previous lecture + online help)

// computes responsive positions for all text
// called at the start and whenever the window resizes
function layoutScriptPositions() {
  scriptPos = {
    l1: { x: pad, y: 110 },
    l2: { x: width * 0.56, y: 160 },
    l3: { x: width * 0.18, y: height * 0.50 },
    l4: { x: width * 0.58, y: height * 0.62 },

    dropNote: { x: pad, y: height - 140 },

    a1: { x: pad, y: height * 0.28 },
    a2: { x: width * 0.60, y: height * 0.34 },
    a3: { x: pad, y: height * 0.44 },
    a4: { x: width * 0.60, y: height * 0.50 },
  };
}

// helpersss

// creates a p5 with a custom alpha value
function colorWithAlpha(c, a) {
  const cc = color(c);
  cc.setAlpha(a);
  return cc;
}

// creates an "impact envelope" (rise/fall) for blots
// used to make bass hits swell & fade, no linear fading (smoothed)
function smoothPulse(t) {
  const up = smoothstep(0.0, 0.16, t);
  const down = 1.0 - smoothstep(0.62, 1.0, t);
  return up * down;
}

// smooths from 0-1 when x moves from a-b
// used for gentle, natural transitions
function smoothstep(a, b, x) {
  const tt = constrain((x - a) / (b - a), 0, 1);
  return tt * tt * (3 - 2 * tt);
}

// eased curve for transitions (slow start, faster middle, slower end)
// more so used for purple return and breathing arcs
function easeInOut(t) {
  return t * t * (3 - 2 * t);
}

// draws subtle, dark border to frame the scene
function drawVignette(strength) {
  push();
  noFill();
  const steps = 10;
  for (let i = 0; i < steps; i++) {
    const p = i / (steps - 1);
    const a = 255 * strength * p * 0.08;
    stroke(0, a);
    rectMode(CORNER);
    rect(-p * 28, -p * 28, width + p * 56, height + p * 56, 40);
  }
  pop();
}

// p5 callback: keeps sketch responsive when browser window changes size (recommendation)
function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  layoutScriptPositions();
}