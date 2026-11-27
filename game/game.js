// Sky Courier - Flight Game
import { seededRandom } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

let width, height;
let state = 'start'; // start, playing, pause, end
let frame = 0;

// Game data
let rng; // seeded random
let terrain = [];
let rings = [];
let score = 0;
let ringsHit = 0;
let ringsMissed = 0;
let gameTime = 0;
let combo = 0;
let lastRingTime = 0;
let speedLevel = 0;
let audio = null;

// Flight state
const plane = {
    x: 400, y: 300, z: 0,
    pitch: 0, yaw: 0, roll: 0,
    speed: 0,
    altitude: 100,
    heading: 0,
    throttle: 0.5,
    stall: false
};

const keys = {};
let mouseX = 0, mouseY = 0;

function resize() {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
}

window.addEventListener('resize', resize);
resize();

window.addEventListener('keydown', e => {
    keys[e.key.toLowerCase()] = true;
    if (e.key === ' ') e.preventDefault();
    if (state === 'start') { state = 'playing'; resetGame(); }
});
window.addEventListener('keyup', e => {
    keys[e.key.toLowerCase()] = false;
});
canvas.addEventListener('mousemove', e => {
    const rect = canvas.getBoundingClientRect();
    mouseX = e.clientX - rect.left;
    mouseY = e.clientY - rect.top;
});

function resetGame() {
    frame = 0;
    score = 0;
    ringsHit = 0;
    ringsMissed = 0;
    gameTime = 0;
    combo = 0;
    lastRingTime = 0;
    speedLevel = 0;
    state = 'playing';
    rng = seededRandom(1);
    
    planTerrain();
    rings = [];
    generateRings();
    
    plane.x = 400; plane.y = 300; plane.z = 0;
    plane.pitch = 0; plane.yaw = 0; plane.roll = 0;
    plane.speed = 120;
    plane.altitude = 50;
    plane.heading = 0;
    plane.throttle = 0.6;
    plane.stall = false;
    
    document.getElementById('gameover').classList.add('hidden');
    document.getElementById('pause').classList.add('hidden');
    document.getElementById('prompt').classList.add('hidden');
}

function planTerrain() {
    terrain = [];
    let y = 200;
    const segments = 80;
    for (let i = 0; i < segments; i++) {
        const nextY = y + (rng() - 0.5) * 40 + Math.sin(i * 0.1) * 20;
        terrain.push({ y: Math.max(30, Math.min(350, nextY)) });
        y = nextY;
    }
    terrain.push({ y: 180 }); // landing zone
}

function generateRings() {
    const ringCount = 5;
    for (let i = 0; i < ringCount; i++) {
        rings.push({
            x: 600 + i * 180,
            y: 200 - terrain[i * 10]?.y || 150,
            passed: false,
            hit: false
        });
    }
}

function update() {
    if (state !== 'playing') return;
    
    frame++;
    gameTime = frame / 60;
    
    // Difficulty ramp: speed increases every 20 seconds, up to +60%
    speedLevel = Math.min(15, Math.floor(gameTime / 20));
    const speedMultiplier = 1 + 0.04 * speedLevel; // 4% per level, capped at 60%
    
    // Controls
    const up = keys['w'] || keys['ArrowUp'];
    const down = keys['s'] || keys['ArrowDown'];
    const left = keys['a'] || keys['ArrowLeft'];
    const right = keys['d'] || keys['ArrowRight'];
    const throttleUp = keys['shift'] || keys['w'] && !keys['a'] && !keys['d'];
    const throttleDown = keys['ctrl'] || keys['s'] && !keys['a'] && !keys['d'];
    
    // Mouse steer (alternative)
    const mouseCenter = width / 2;
    const mouseInfluence = (mouseX - mouseCenter) / 200;
    
    // Pitch control
    plane.pitch = (up ? -0.02 : 0) + (down ? 0.02 : 0) + mouseInfluence * 0.01;
    
    // Yaw control
    plane.yaw = (left ? -0.015 : 0) + (right ? 0.015 : 0);
    
    // Throttle
    if (throttleUp) plane.throttle = Math.min(1, plane.throttle + 0.01);
    if (throttleDown) plane.throttle = Math.max(0, plane.throttle - 0.01);
    if (!up && !down && !throttleUp && !throttleDown) {
        plane.throttle *= 0.98; // idle throttle decay
    }
    
    // Speed from throttle
    plane.speed = 60 + plane.throttle * 180;
    
    // Stall detection
    plane.stall = plane.speed < 80;
    if (plane.stall) plane.speed *= 0.95;
    
    // Forward motion (pseudo-3D)
    plane.heading += plane.yaw * 0.5;
    plane.heading = ((plane.heading % 360) + 360) % 360;
    
    // Update rings
    for (const ring of rings) {
        ring.x -= plane.speed * 0.8 * speedMultiplier;
        if (!ring.passed && ring.x < plane.x + 50 && ring.x > plane.x - 50) {
            const ringY = 300 - ring.y;
            if (Math.abs(plane.y - ringY) < 40) {
                ring.hit = true;
                ring.passed = true;
                ringsHit++;
                // Combo system: consecutive pickups within 3 seconds
                const now = frame / 60;
                if (now - lastRingTime < 3) {
                    combo++;
                } else {
                    combo = 1;
                }
                lastRingTime = now;
                // Score with combo multiplier: base 100 * (1 + 0.1 * combo)
                const comboScore = Math.floor(100 * (1 + 0.1 * combo));
                score += comboScore;
                playBeep(800, 0.1);
            }
        }
        if (ring.x < 50 && !ring.passed) {
            ring.passed = true;
            ringsMissed++;
            combo = 0; // Reset combo on miss
        }
    }
    
    // Check crash
    const terrainY = terrain[Math.floor(ring.x / 4) % terrain.length]?.y || 200;
    plane.y += plane.pitch * 20;
    plane.y = Math.max(50, Math.min(350, plane.y));
    
    if (plane.y > terrainY - 30) {
        state = 'end';
        document.getElementById('gameover').classList.remove('hidden');
        document.getElementById('finalScore').textContent = score;
        playCrash();
    }
}

function draw() {
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, width, height);
    
    if (state === 'start') {
        drawStartScreen();
        return;
    }
    
    if (state === 'pause') {
        drawPlayField();
        drawOverlayPause();
        return;
    }
    
    if (state === 'end') {
        drawEndScreen();
        return;
    }
    
    drawPlayField();
    drawPlane();
    drawRings();
    drawHUD();
}

function drawStartScreen() {
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, width, height);
    
    // Sky gradient
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#1a2a6c');
    grad.addColorStop(1, '#2a4a8a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    
    // Sun
    ctx.fillStyle = '#ffcc33';
    ctx.beginPath();
    ctx.arc(width - 100, 100, 40, 0, Math.PI * 2);
    ctx.fill();
    
    // Title
    ctx.fillStyle = '#ffcc00';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SKY COURIER', width / 2, height / 2 - 60);
    
    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#888';
    ctx.fillText('Flight logistics simulation', width / 2, height / 2);
    ctx.fillText('Press any key to start', width / 2, height / 2 + 100);
}

function drawPlayField() {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#1a2a6c');
    grad.addColorStop(1, '#2a4a8a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    
    // Terrain
    ctx.fillStyle = '#4a6c4a';
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let i = 0; i < terrain.length; i++) {
        const x = width - i * 4;
        const y = height - terrain[i].y;
        ctx.lineTo(x, y);
    }
    ctx.lineTo(width, height);
    ctx.closePath();
    ctx.fill();
    
    // River
    ctx.strokeStyle = '#3a8bd9';
    ctx.lineWidth = 12;
    ctx.beginPath();
    for (let i = 0; i < terrain.length; i++) {
        const x = width - i * 4 + 6;
        const y = height - terrain[i].y - 15;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.stroke();
    
    // Rings
    for (const ring of rings) {
        if (!ring.passed) {
            const sx = ring.x;
            ctx.strokeStyle = '#ffd700';
            ctx.lineWidth = 4;
            ctx.setLineDash([10, 6]);
            ctx.beginPath();
            ctx.arc(sx, height - ring.y, 25, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            
            // Inner circle
            ctx.strokeStyle = '#ffcc00';
            ctx.lineWidth = 6;
            ctx.beginPath();
            ctx.arc(sx, height - ring.y, 15, 0, Math.PI * 2);
            ctx.stroke();
        }
    }
    
    // Runway
    ctx.fillStyle = '#666';
    ctx.fillRect(0, height - 20, width * 0.5, 20);
    ctx.fillStyle = '#999';
    ctx.fillRect(0, height - 25, width * 0.5, 5);
    ctx.fillStyle = '#fff';
    ctx.fillText('RUNWAY', 20, height - 8);
}

function drawPlane() {
    const sx = width - (plane.heading * 2);
    const sy = height - plane.y;
    
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-plane.pitch);
    
    // Plane body
    ctx.fillStyle = '#ff5500';
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.lineTo(-20, 10);
    ctx.lineTo(-8, 10);
    ctx.lineTo(-20, 25);
    ctx.lineTo(0, 18);
    ctx.lineTo(8, 25);
    ctx.lineTo(20, 10);
    ctx.lineTo(8, 10);
    ctx.closePath();
    ctx.fill();
    
    // Cockpit
    ctx.fillStyle = '#88c0d0';
    ctx.beginPath();
    ctx.arc(0, 2, 6, 0, Math.PI);
    ctx.lineTo(6, 2);
    ctx.lineTo(8, 10);
    ctx.lineTo(-8, 10);
    ctx.lineTo(-6, 2);
    ctx.closePath();
    ctx.fill();
    
    // Tail
    ctx.fillStyle = '#ff5500';
    ctx.beginPath();
    ctx.moveTo(0, -15);
    ctx.lineTo(-20, -35);
    ctx.lineTo(-12, -30);
    ctx.lineTo(0, -18);
    ctx.closePath();
    ctx.fill();
    
    ctx.restore();
}

function drawRings() {
    // Already drawn in play field
}

function drawHUD() {
    document.getElementById('alt').textContent = Math.round(plane.altitude);
    document.getElementById('spd').textContent = Math.round(plane.speed);
    document.getElementById('hdg').textContent = Math.round(plane.heading);
    const comboText = combo >= 3 ? ` (COMBO x${combo})` : '';
    const levelText = speedLevel > 0 ? ` SPD Lv ${speedLevel}` : '';
    document.getElementById('score').textContent = `${score}${comboText}${levelText}`;
    document.getElementById('rings').textContent = `${ringsHit}/${ringsHit + ringsMissed}`;
    document.getElementById('timer').textContent = `${Math.floor(gameTime / 60)}:${String(Math.floor(gameTime % 60)).padStart(2, '0')}`;
}

function drawOverlayPause() {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(0, 0, width, height);
    
    ctx.fillStyle = '#ffcc00';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('PAUSED', width / 2, height / 2);
}

function drawEndScreen() {
    ctx.fillStyle = '#111';
    ctx.fillRect(0, 0, width, height);
    
    ctx.fillStyle = '#ff5555';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('MISSION FAILED', width / 2, height / 2 - 60);
    
    ctx.font = '20px sans-serif';
    ctx.fillStyle = '#888';
    ctx.fillText('You crashed into the terrain!', width / 2, height / 2);
    ctx.fillText(`Final Score: ${score}`, width / 2, height / 2 + 50);
    ctx.fillText('Press R to restart', width / 2, height / 2 + 100);
}

let audioCtx;
function initAudio() {
    try {
        audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
        audio = null;
    }
}

function playBeep(freq, dur) {
    if (!audioCtx) return;
    try {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.frequency.value = freq;
        osc.type = 'square';
        osc.connect(gain);
        gain.connect(osc.output || gain);
        osc.start();
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + dur);
        osc.stop(audioCtx.currentTime + dur);
    } catch (e) {}
}

function playCrash() {
    playBeep(100, 0.5);
}

function loop() {
    update();
    draw();
    requestAnimationFrame(loop);
}

function drawShot(mode) {
    resize();
    
    if (mode === 'start') {
        state = 'play';
        plane.x = 400; plane.y = 300; plane.z = 0;
        plane.pitch = 0; plane.yaw = 0; plane.roll = 0;
        plane.speed = 120;
        plane.altitude = 50;
        plane.heading = 0;
        plane.throttle = 0.6;
        plane.stall = false;
        rng = seededRandom(1);
        terrain = [];
        rings = [];
        gameTime = 0;
        frame = 0;
        
        planTerrain();
        generateRings();
        
        drawStartScreen();
        return;
    }
    
    if (mode === 'play') {
        state = 'play';
        plane.x = 400; plane.y = 300; plane.z = 0;
        plane.pitch = 0; plane.yaw = 0; plane.roll = 0;
        plane.speed = 120;
        plane.altitude = 120;
        plane.heading = 0;
        plane.throttle = 0.6;
        plane.stall = false;
        rng = seededRandom(1);
        terrain = [];
        rings = [];
        gameTime = 180;
        frame = 10800;
        combo = 0;
        lastRingTime = 0;
        speedLevel = 0;
        
        planTerrain();
        generateRings();
        
        // Adjust for mid-flight view
        for (const ring of rings) ring.x += 300;
        
        drawPlayField();
        drawPlane();
        drawRings();
        drawHUD();
        return;
    }
    
    if (mode === 'end') {
        state = 'end';
        plane.x = 400; plane.y = 320; // crashed
        plane.speed = 0;
        plane.throttle = 0;
        score = 450;
        ringsHit = 3;
        ringsMissed = 2;
        gameTime = 30;
        
        rng = seededRandom(1);
        terrain = [];
        for (let i = 0; i < 80; i++) {
            terrain.push({ y: 180 - (i % 3 === 0 ? 10 : 0) });
        }
        rings = [];
        generateRings();
        
        drawEndScreen();
        return;
    }
}

// Check for shot mode
const url = new URL(window.location.href);
const shot = url.searchParams.get('shot');
if (shot) {
    const seed = url.searchParams.get('seed') || '1';
    initAudio();
    if (shot === 'start') {
        drawShot('start');
    } else if (shot === 'play') {
        drawShot('play');
    } else if (shot === 'end') {
        drawShot('end');
    }
    document.getElementById('overlay').classList.remove('hidden');
} else {
    initAudio();
    document.getElementById('prompt').classList.remove('hidden');
    requestAnimationFrame(loop);
}

// Pause handling
window.addEventListener('keydown', e => {
    if (e.key === ' ' || e.key === ' ') {
        e.preventDefault();
    }
    if (e.key === ' ') {
        if (state === 'playing') {
            state = 'pause';
            document.getElementById('pause').classList.remove('hidden');
        } else if (state === 'pause') {
            state = 'playing';
            document.getElementById('pause').classList.add('hidden');
        }
    }
    if (e.key === 'r') {
        if (state === 'end' || state === 'pause') {
            resetGame();
        }
    }
});