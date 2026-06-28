const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

let cw, ch;
function resize() {
    cw = canvas.width = window.innerWidth;
    ch = canvas.height = window.innerHeight;
}

window.addEventListener('resize', resize);
resize();

const MAP_SIZE = 2000;
const SEGMENT_DIST = 15;
const SNAKE_RADIUS = 10;

// Game State
let currentLevel = 1;
let snake = [];
let headAngle = 0;
let targetAngle = 0;
let baseSpeed = 150; // pixels per second
let isPlaying = false;
let lastTime = 0;
let enemyAccumulator = 0;

let foodList = [];
let score = 0;

// Level Entities
let obstacles = [];
let enemies = [];
let lasers = []; 
let mines = [];
let gremlins = [];

// VFX State
let trail = [];
let particles = [];
let ripples = [];

// Combo & Buffs State
let lastEatTime = 0;
let comboCount = 0;
let mineIntervalId = null;

let activeBuffs = {
    timeFreeze: 0,
    overclock: 0,
    invincible: 0,
    speedup: 0,
    confused: 0
};

// Controls tracking
let isMousePressed = false;
let mouseX = 0;
let mouseY = 0;

// Utils
function distPointToSegment(px, py, x1, y1, x2, y2) {
    const l2 = (x2 - x1) * (x2 - x1) + (y2 - y1) * (y2 - y1);
    if (l2 === 0) return Math.hypot(px - x1, py - y1);
    let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
}

function lerpAngle(a, b, t) {
    let diff = b - a;
    while (diff < -Math.PI) diff += Math.PI * 2;
    while (diff > Math.PI) diff -= Math.PI * 2;
    return a + diff * t;
}

const Game = {
    useGoldSkin: false,

    getScaleAndOffset() {
        const scale = Math.min(cw / MAP_SIZE, ch / MAP_SIZE);
        const offsetX = (cw - MAP_SIZE * scale) / 2;
        const offsetY = (ch - MAP_SIZE * scale) / 2;
        return { scale, offsetX, offsetY };
    },

    screenToWorld(sx, sy) {
        const { scale, offsetX, offsetY } = this.getScaleAndOffset();
        return {
            x: (sx - offsetX) / scale,
            y: (sy - offsetY) / scale
        };
    },

    start() {
        const cx = MAP_SIZE / 2;
        const cy = MAP_SIZE / 2;
        snake = [];
        for (let i = 0; i < 10; i++) {
            snake.push({ x: cx - i * SEGMENT_DIST, y: cy });
        }
        headAngle = 0;
        targetAngle = 0;
        score = 0;
        currentLevel = 1;
        baseSpeed = 200;
        
        trail = [];
        particles = [];
        ripples = [];
        foodList = [];
        gremlins = [];
        
        activeBuffs = {
            timeFreeze: 0, overclock: 0, invincible: 0, speedup: 0, confused: 0
        };
        comboCount = 0;
        isMousePressed = false;

        if(mineIntervalId) clearInterval(mineIntervalId);
        
        canvas.classList.remove('confused-canvas');
        
        this.spawnGremlin();
        this.spawnGremlin();

        this.updateScore();
        this.loadLevel(1);
        this.maintainFoods();
        isPlaying = true;
        lastTime = performance.now();
        requestAnimationFrame(this.loop.bind(this));
    },

    loadLevel(level) {
        currentLevel = level;
        obstacles = [];
        enemies = [];
        lasers = [];
        mines = [];
        if(mineIntervalId) {
            clearInterval(mineIntervalId);
            mineIntervalId = null;
        }

        const cx = MAP_SIZE / 2;
        const cy = MAP_SIZE / 2;

        if (level === 1) {
            const ox = MAP_SIZE / 4;
            const oy = MAP_SIZE / 4;
            // Obstacles are boxes {x, y, w, h}
            const size = 150;
            obstacles.push({x: cx - ox - size/2, y: cy - oy - size/2, w: size, h: size});
            obstacles.push({x: cx + ox - size/2, y: cy - oy - size/2, w: size, h: size});
            obstacles.push({x: cx - ox - size/2, y: cy + oy - size/2, w: size, h: size});
            obstacles.push({x: cx + ox - size/2, y: cy + oy - size/2, w: size, h: size});
            
            this.spawnEnemy();
        } else if (level === 2) {
            lasers.push({ angle: 0, speed: 0.02, length: MAP_SIZE * 0.4, type: 'line' });
            this.spawnEnemy();
            this.spawnEnemy();
        } else if (level === 3) {
            lasers.push({ angle: 0, speed: 0.04, length: MAP_SIZE * 0.4, type: 'cross' });
            this.spawnEnemy();
            this.spawnEnemy();
            this.spawnEnemy();
            mineIntervalId = setInterval(() => this.spawnMine(), 8000);
        }
    },

    checkLevelTransition() {
        if (currentLevel === 1 && score >= 150) {
            UI.showLevelUpText(2);
            this.loadLevel(2);
        } else if (currentLevel === 2 && score >= 350) {
            UI.showLevelUpText(3);
            this.loadLevel(3);
        }
    },

    spawnEnemy() {
        enemies.push({
            x: Math.random() * MAP_SIZE,
            y: Math.random() * MAP_SIZE,
            dirAngle: Math.random() * Math.PI * 2,
            colorPhase: 0
        });
    },

    spawnGremlin() {
        gremlins.push({
            x: Math.random() * MAP_SIZE,
            y: Math.random() * MAP_SIZE,
            dirAngle: Math.random() * Math.PI * 2,
            timer: 0
        });
    },

    spawnMine() {
        if(!isPlaying) return;
        mines.push({
            x: Math.random() * MAP_SIZE,
            y: Math.random() * MAP_SIZE,
            state: 'warning',
            timer: 3000
        });
    },

    maintainFoods() {
        while(foodList.length < 15) {
            let type = 'normal';
            let r = Math.random();
            if (r < 0.2) type = 'speedup';
            else if (r < 0.4) type = 'poison';
            else if (r < 0.45) type = 'blue';
            else if (r < 0.5) type = 'red';
            else if (r < 0.55) type = 'purple';
            
            foodList.push({ 
                x: Math.random() * MAP_SIZE, 
                y: Math.random() * MAP_SIZE, 
                type: type, 
                life: 15000 + Math.random()*10000 
            });
        }
    },

    createExplosion(x, y, color) {
        for (let i = 0; i < 20; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = Math.random() * 200 + 100; // px/s
            particles.push({
                x: x,
                y: y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                life: 1.0,
                color: color
            });
        }
    },

    createRipple(x, y) {
        ripples.push({
            x: x,
            y: y,
            radius: 0,
            life: 1.0
        });
    },

    updateScore() {
        document.getElementById('current-score').textContent = score;
    },

    async gameOver() {
        isPlaying = false;
        canvas.classList.remove('confused-canvas');
        if(mineIntervalId) clearInterval(mineIntervalId);
        UI.flashBorder('danger');
        document.getElementById('final-score').textContent = score;
        UI.showPanel('gameOver');
        try {
            await api.submitScore(score);
        } catch(e) {
            console.error('Failed to submit score', e);
        }
    },

    updateTargetAngle() {
        if (isMousePressed && snake.length > 0) {
            const head = snake[0];
            const worldMouse = this.screenToWorld(mouseX, mouseY);
            targetAngle = Math.atan2(worldMouse.y - head.y, worldMouse.x - head.x);
            if (activeBuffs.confused > 0) {
                targetAngle += Math.PI;
            }
        }
    },

    update(dt) {
        const dtSec = dt / 1000;

        // Buff countdowns
        for (let key in activeBuffs) {
            if (activeBuffs[key] > 0) {
                activeBuffs[key] -= dt;
                if (activeBuffs[key] < 0) {
                    activeBuffs[key] = 0;
                    if (key === 'confused') canvas.classList.remove('confused-canvas');
                }
            }
        }

        this.updateTargetAngle();

        // Maintain food list lifecycle
        for (let i = foodList.length - 1; i >= 0; i--) {
            foodList[i].life -= dt;
            if(foodList[i].life <= 0) {
                foodList.splice(i, 1);
            }
        }
        this.maintainFoods();

        // Update entities if not frozen
        if (activeBuffs.timeFreeze <= 0) {
            // Lasers
            for (let l of lasers) {
                l.angle += l.speed; // speed is now angular per frame roughly, keep it backward compatible or adjust
            }

            // Enemies & Gremlins
            enemyAccumulator += dtSec;
            if (enemyAccumulator > 0.1) {
                for (let e of enemies) {
                    if (Math.random() < 0.1) e.dirAngle += (Math.random() - 0.5) * Math.PI;
                    e.colorPhase = 1 - e.colorPhase;
                }
                for (let g of gremlins) {
                    if (Math.random() < 0.1) g.dirAngle += (Math.random() - 0.5) * Math.PI;
                    // Drop fake food
                    if (Math.random() < 0.05) {
                        foodList.push({ x: g.x, y: g.y, type: 'fake', life: 8000 });
                    }
                }
                enemyAccumulator = 0;
            }

            const enemySpeed = 150 * dtSec;
            for (let e of enemies) {
                e.x += Math.cos(e.dirAngle) * enemySpeed;
                e.y += Math.sin(e.dirAngle) * enemySpeed;
                // Wrap
                if(e.x < 0) e.x += MAP_SIZE; if(e.x > MAP_SIZE) e.x -= MAP_SIZE;
                if(e.y < 0) e.y += MAP_SIZE; if(e.y > MAP_SIZE) e.y -= MAP_SIZE;
            }

            const gremlinSpeed = 200 * dtSec;
            for (let g of gremlins) {
                g.x += Math.cos(g.dirAngle) * gremlinSpeed;
                g.y += Math.sin(g.dirAngle) * gremlinSpeed;
                if(g.x < 0) g.x += MAP_SIZE; if(g.x > MAP_SIZE) g.x -= MAP_SIZE;
                if(g.y < 0) g.y += MAP_SIZE; if(g.y > MAP_SIZE) g.y -= MAP_SIZE;
            }

            // Mines
            for (let i = mines.length - 1; i >= 0; i--) {
                let m = mines[i];
                m.timer -= dt;
                if (m.state === 'warning' && m.timer <= 0) {
                    m.state = 'detonated';
                    m.timer = 4000;
                    this.createExplosion(m.x, m.y, '#ff003c');
                    UI.shakeScreen();
                } else if (m.state === 'detonated' && m.timer <= 0) {
                    mines.splice(i, 1);
                }
            }
        }

        // Snake Smooth Movement
        let currentSpeed = baseSpeed;
        if (activeBuffs.overclock > 0) currentSpeed *= 2.0; 
        if (activeBuffs.speedup > 0) currentSpeed *= 1.5;

        // Turn head
        headAngle = lerpAngle(headAngle, targetAngle, 8 * dtSec); // Turn speed 8
        
        // Move head
        const head = snake[0];
        head.x += Math.cos(headAngle) * currentSpeed * dtSec;
        head.y += Math.sin(headAngle) * currentSpeed * dtSec;

        // Wall Collision (Bounding Box)
        if (head.x < 0 || head.x > MAP_SIZE || head.y < 0 || head.y > MAP_SIZE) {
            this.gameOver();
            return;
        }

        // Move body segments (IK follow)
        for (let i = 1; i < snake.length; i++) {
            let curr = snake[i];
            let prev = snake[i-1];
            let dx = prev.x - curr.x;
            let dy = prev.y - curr.y;
            let dist = Math.hypot(dx, dy);
            if (dist > SEGMENT_DIST) {
                let ang = Math.atan2(dy, dx);
                curr.x = prev.x - Math.cos(ang) * SEGMENT_DIST;
                curr.y = prev.y - Math.sin(ang) * SEGMENT_DIST;
            }
        }

        // Self collision
        for (let i = 10; i < snake.length; i++) {
            if (Math.hypot(head.x - snake[i].x, head.y - snake[i].y) < SNAKE_RADIUS) {
                this.gameOver();
                return;
            }
        }

        // Obstacle collision (Box)
        for(let o of obstacles) {
            if (head.x > o.x && head.x < o.x + o.w && head.y > o.y && head.y < o.y + o.h) {
                this.gameOver();
                return;
            }
        }

        // Food collision
        for(let i = foodList.length - 1; i >= 0; i--) {
            let f = foodList[i];
            if (Math.hypot(head.x - f.x, head.y - f.y) < SNAKE_RADIUS + 15) {
                let points = 0;
                let explosionColor = '#00ff66';

                if (f.type === 'normal') {
                    points = 10;
                } else if (f.type === 'speedup') {
                    activeBuffs.speedup = 5000;
                    points = 15;
                    explosionColor = '#ffff00';
                } else if (f.type === 'poison') {
                    activeBuffs.confused = 6000;
                    canvas.classList.add('confused-canvas');
                    explosionColor = '#00ff00';
                } else if (f.type === 'fake') {
                    explosionColor = '#555555';
                    if (snake.length > 5) snake.pop(); // Remove 1 segment if fake
                } else if (f.type === 'blue') {
                    activeBuffs.timeFreeze = 5000;
                    explosionColor = '#00f3ff';
                    points = 20;
                } else if (f.type === 'red') {
                    activeBuffs.overclock = 5000;
                    explosionColor = '#ff003c';
                    points = 30;
                } else if (f.type === 'purple') {
                    activeBuffs.invincible = 2000;
                    explosionColor = '#bc13fe';
                    if (snake.length > 10) snake.splice(-5);
                }

                if (activeBuffs.overclock > 0 && points > 0) points *= 2;

                if (f.type !== 'fake') {
                    // Grow snake by 3 segments
                    const tail = snake[snake.length-1];
                    for(let j=0; j<3; j++) snake.push({x: tail.x, y: tail.y});
                }

                score += points;
                this.updateScore();
                this.checkLevelTransition();
                
                if (f.type !== 'fake') {
                    const now = performance.now();
                    if (now - lastEatTime < 3000) {
                        comboCount++;
                        if (comboCount >= 2) UI.shakeScreen();
                    } else {
                        comboCount = 0;
                    }
                    lastEatTime = now;
                    if (activeBuffs.overclock > 0) UI.flashBorder('danger');
                    else UI.flashBorder('score');
                }

                this.createExplosion(f.x, f.y, explosionColor);
                this.createRipple(f.x, f.y);
                baseSpeed = Math.min(baseSpeed + 2, 400); // Gradual speed increase
                
                foodList.splice(i, 1);
                break;
            }
        }

        // Lethal collisions
        if (activeBuffs.invincible <= 0) {
            // Enemy collision
            for(let e of enemies) {
                if (Math.hypot(head.x - e.x, head.y - e.y) < SNAKE_RADIUS + 15) {
                    this.gameOver();
                    return;
                }
            }

            // Mine collision
            if (activeBuffs.overclock <= 0) {
                for (let m of mines) {
                    if (m.state === 'detonated') {
                        if (Math.hypot(head.x - m.x, head.y - m.y) < 100) { // 100 radius killzone
                            this.gameOver();
                            return;
                        }
                    }
                }
            }

            // Laser collision
            const cx = MAP_SIZE / 2;
            const cy = MAP_SIZE / 2;
            for (let l of lasers) {
                const lines = [];
                lines.push({
                    x1: cx - Math.cos(l.angle) * l.length,
                    y1: cy - Math.sin(l.angle) * l.length,
                    x2: cx + Math.cos(l.angle) * l.length,
                    y2: cy + Math.sin(l.angle) * l.length
                });
                if (l.type === 'cross') {
                    lines.push({
                        x1: cx - Math.cos(l.angle + Math.PI/2) * l.length,
                        y1: cy - Math.sin(l.angle + Math.PI/2) * l.length,
                        x2: cx + Math.cos(l.angle + Math.PI/2) * l.length,
                        y2: cy + Math.sin(l.angle + Math.PI/2) * l.length
                    });
                }

                for (let s of snake) {
                    for (let line of lines) {
                        let dist = distPointToSegment(s.x, s.y, line.x1, line.y1, line.x2, line.y2);
                        if (dist < SNAKE_RADIUS) {
                            this.gameOver();
                            return;
                        }
                    }
                }
            }
        }

        // VFX updates
        // Trail
        const tail = snake[snake.length-1];
        if (Math.random() < 0.3) trail.push({ x: tail.x, y: tail.y, alpha: 1.0 });
        for(let i=trail.length-1; i>=0; i--) {
            trail[i].alpha -= dtSec * 2;
            if(trail[i].alpha <= 0) trail.splice(i, 1);
        }

        for(let i=particles.length-1; i>=0; i--) {
            let p = particles[i];
            p.x += p.vx * dtSec;
            p.y += p.vy * dtSec;
            p.vx *= 0.95; 
            p.vy *= 0.95;
            p.life -= dtSec * 2;
            if(p.life <= 0) particles.splice(i, 1);
        }

        for(let i=ripples.length-1; i>=0; i--) {
            let r = ripples[i];
            r.radius += 200 * dtSec;
            r.life -= dtSec * 2;
            if(r.life <= 0) ripples.splice(i, 1);
        }
    },

    drawGrid() {
        ctx.strokeStyle = 'rgba(0, 243, 255, 0.05)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let x = 0; x <= MAP_SIZE; x += 100) {
            ctx.moveTo(x, 0); ctx.lineTo(x, MAP_SIZE);
        }
        for (let y = 0; y <= MAP_SIZE; y += 100) {
            ctx.moveTo(0, y); ctx.lineTo(MAP_SIZE, y);
        }
        ctx.stroke();

        // Border
        ctx.strokeStyle = '#00f3ff';
        ctx.lineWidth = 5;
        ctx.strokeRect(0, 0, MAP_SIZE, MAP_SIZE);
    },

    draw() {
        ctx.clearRect(0, 0, cw, ch);
        ctx.save();

        // Setup scalable camera view
        const { scale, offsetX, offsetY } = this.getScaleAndOffset();
        ctx.translate(offsetX, offsetY);
        ctx.scale(scale, scale);

        this.drawGrid();

        // Draw Obstacles
        ctx.fillStyle = '#333';
        ctx.shadowBlur = 0;
        for (let o of obstacles) {
            ctx.fillRect(o.x, o.y, o.w, o.h);
        }

        // Draw Trail
        for(let p of trail) {
            let alphaMod = activeBuffs.invincible > 0 ? (Math.sin(performance.now()*0.02)*0.5+0.5) : 1;
            ctx.fillStyle = this.useGoldSkin ? `rgba(255, 215, 0, ${p.alpha * 0.3 * alphaMod})` : `rgba(0, 243, 255, ${p.alpha * 0.3 * alphaMod})`;
            ctx.shadowBlur = 10;
            ctx.shadowColor = this.useGoldSkin ? '#ffd700' : '#00f3ff';
            ctx.beginPath(); ctx.arc(p.x, p.y, SNAKE_RADIUS, 0, Math.PI*2); ctx.fill();
        }

        // Draw Mines
        for (let m of mines) {
            ctx.save();
            ctx.translate(m.x, m.y);
            if (m.state === 'warning') {
                ctx.strokeStyle = `rgba(255, 0, 60, ${Math.abs(Math.sin(m.timer*0.01))})`;
                ctx.lineWidth = 4;
                ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI*2); ctx.stroke();
                ctx.fillStyle = '#ff003c';
                ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI*2); ctx.fill();
            } else if (m.state === 'detonated') {
                ctx.fillStyle = `rgba(255, 0, 60, 0.4)`;
                ctx.shadowBlur = 50;
                ctx.shadowColor = '#ff003c';
                ctx.beginPath(); ctx.arc(0, 0, 100, 0, Math.PI*2); ctx.fill();
            }
            ctx.restore();
        }

        // Draw Lasers
        const cx = MAP_SIZE / 2;
        const cy = MAP_SIZE / 2;
        for (let l of lasers) {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(l.angle);
            ctx.strokeStyle = activeBuffs.timeFreeze > 0 ? '#00f3ff' : '#ff003c';
            ctx.lineWidth = 10;
            ctx.shadowBlur = 30;
            ctx.shadowColor = ctx.strokeStyle;
            
            ctx.beginPath(); ctx.moveTo(-l.length, 0); ctx.lineTo(l.length, 0); ctx.stroke();
            if (l.type === 'cross') {
                ctx.beginPath(); ctx.moveTo(0, -l.length); ctx.lineTo(0, l.length); ctx.stroke();
            }
            ctx.restore();
        }

        // Draw Enemies
        for (let e of enemies) {
            ctx.fillStyle = e.colorPhase === 0 ? '#ff003c' : '#00ff66';
            if (activeBuffs.timeFreeze > 0) ctx.fillStyle = '#00f3ff';
            ctx.shadowBlur = 20;
            ctx.shadowColor = ctx.fillStyle;
            ctx.beginPath(); ctx.arc(e.x, e.y, 15, 0, Math.PI*2); ctx.fill();
        }

        // Draw Foods (Flashing colors)
        const t = performance.now() * 0.01;
        for(let f of foodList) {
            ctx.save();
            ctx.translate(f.x, f.y);
            let r = Math.floor(Math.sin(t + f.x)*127 + 128);
            let g = Math.floor(Math.sin(t + f.y)*127 + 128);
            let b = Math.floor(Math.sin(t + f.x + f.y)*127 + 128);
            ctx.fillStyle = `rgb(${r},${g},${b})`;
            ctx.shadowColor = ctx.fillStyle;
            ctx.shadowBlur = 20;
            ctx.beginPath(); ctx.arc(0, 0, 15, 0, Math.PI*2); ctx.fill();
            ctx.restore();
        }

        // Draw Gremlins
        for(let g of gremlins) {
            ctx.fillStyle = '#ff00ff';
            ctx.shadowColor = '#ff00ff';
            ctx.shadowBlur = 20;
            ctx.beginPath(); ctx.arc(g.x, g.y, 20, 0, Math.PI*2); ctx.fill();
            // face
            ctx.fillStyle = '#000';
            ctx.fillRect(g.x - 8, g.y - 5, 6, 6);
            ctx.fillRect(g.x + 2, g.y - 5, 6, 6);
            ctx.fillRect(g.x - 5, g.y + 5, 10, 4);
        }

        // Draw Particles
        for(let p of particles) {
            ctx.fillStyle = p.color;
            ctx.globalAlpha = Math.max(0, p.life);
            ctx.beginPath(); ctx.arc(p.x, p.y, 4, 0, Math.PI*2); ctx.fill();
        }
        ctx.globalAlpha = 1.0;

        // Draw Snake
        for (let i = snake.length - 1; i >= 0; i--) {
            const segment = snake[i];
            const ratio = i / snake.length;
            
            ctx.shadowBlur = i === 0 ? 30 : 10;
            let alphaMod = activeBuffs.invincible > 0 ? (Math.sin(performance.now()*0.02)*0.5+0.5) : 1;

            if (this.useGoldSkin) {
                ctx.shadowColor = i === 0 ? '#ffd700' : '#ff8c00';
                ctx.fillStyle = i === 0 ? `rgba(255, 215, 0, ${alphaMod})` : `rgba(255, 140, 0, ${(1 - ratio*0.5)*alphaMod})`;
            } else {
                ctx.shadowColor = i === 0 ? '#00f3ff' : '#bc13fe';
                ctx.fillStyle = i === 0 ? `rgba(0, 243, 255, ${alphaMod})` : `rgba(188, 19, 254, ${(1 - ratio*0.5)*alphaMod})`;
            }
            
            ctx.beginPath();
            ctx.arc(segment.x, segment.y, i === 0 ? SNAKE_RADIUS * 1.5 : SNAKE_RADIUS, 0, Math.PI*2);
            ctx.fill();

            if(i === 0) {
                // Eyes
                ctx.fillStyle = '#fff';
                ctx.shadowBlur = 5;
                ctx.shadowColor = '#fff';
                
                let ex1 = segment.x + Math.cos(headAngle - 0.5) * SNAKE_RADIUS;
                let ey1 = segment.y + Math.sin(headAngle - 0.5) * SNAKE_RADIUS;
                let ex2 = segment.x + Math.cos(headAngle + 0.5) * SNAKE_RADIUS;
                let ey2 = segment.y + Math.sin(headAngle + 0.5) * SNAKE_RADIUS;

                ctx.beginPath(); ctx.arc(ex1, ey1, 3, 0, Math.PI*2); ctx.fill();
                ctx.beginPath(); ctx.arc(ex2, ey2, 3, 0, Math.PI*2); ctx.fill();
            }
        }

        // Draw Black Fog from Gremlins
        if(snake.length > 0) {
            const sx = snake[0].x;
            const sy = snake[0].y;
            for(let g of gremlins) {
                const gx = g.x;
                const gy = g.y;
                const dist = Math.hypot(sx - gx, sy - gy);
                if (dist < 400) {
                    const grad = ctx.createRadialGradient(gx, gy, 0, gx, gy, 400);
                    grad.addColorStop(0, 'rgba(0,0,0,0.95)');
                    grad.addColorStop(0.5, 'rgba(0,0,0,0.8)');
                    grad.addColorStop(1, 'rgba(0,0,0,0)');
                    ctx.fillStyle = grad;
                    ctx.beginPath();
                    ctx.arc(gx, gy, 400, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
        }
        ctx.restore(); // Restore camera
    },

    loop(timestamp) {
        if (!isPlaying) return;
        const dt = timestamp - lastTime;
        lastTime = timestamp;
        
        this.update(dt);
        this.draw();
        
        requestAnimationFrame(this.loop.bind(this));
    }
};

// Input event handlers for 360 movement
function handleInput(x, y, isDown) {
    if (isDown !== undefined) isMousePressed = isDown;
    mouseX = x;
    mouseY = y;
    Game.updateTargetAngle();
}

// Mouse controls
canvas.addEventListener('mousedown', e => {
    if(!isPlaying) return;
    handleInput(e.clientX, e.clientY, true);
});
window.addEventListener('mousemove', e => {
    if(!isPlaying || !isMousePressed) return;
    handleInput(e.clientX, e.clientY);
});
window.addEventListener('mouseup', e => {
    isMousePressed = false;
});

// Touch controls
canvas.addEventListener('touchstart', e => {
    if(!isPlaying) return;
    handleInput(e.touches[0].clientX, e.touches[0].clientY, true);
}, {passive: false});

canvas.addEventListener('touchmove', e => {
    if(!isPlaying || !isMousePressed) return;
    e.preventDefault(); // Prevent scrolling on mobile
    handleInput(e.touches[0].clientX, e.touches[0].clientY);
}, {passive: false});

canvas.addEventListener('touchend', e => {
    isMousePressed = false;
});
