const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const levelText = document.getElementById("level");
const scoreText = document.getElementById("score");
const healthText = document.getElementById("health");
const timerText = document.getElementById("timer");

const energyFill = document.getElementById("energyFill");
const energyText = document.getElementById("energyText");

const overlay = document.getElementById("overlay");
const overlayTitle = document.getElementById("overlayTitle");
const overlayMessage = document.getElementById("overlayMessage");

const startBtn = document.getElementById("startBtn");
const restartBtn = document.getElementById("restartBtn");

const WIDTH = canvas.width;
const HEIGHT = canvas.height;

let gameRunning = false;
let gameOver = false;

let level = 1;
let score = 0;
let health = 100;
let timeLeft = 120;
let energy = 0;

let lastTime = 0;
let timerAccumulator = 0;
let damageCooldown = 0;
let pulseCooldown = 0;
let pulseEffect = 0;
let damageFlash = 0;
let defeatParticles = [];
let enemyDamageFlash = [];
let enemyTrails = [];
let playerTrails = [];

const INVULNERABILITY_DURATION = 1.5;

let enemies = [];
let hazards = [];
let keys = {};

const player = {
    x: 450,
    y: 260,
    radius: 15,
    speed: 220,
    color: "#00eaff"
};

// Keyboard controls

document.addEventListener("keydown", (e) => {
    keys[e.key.toLowerCase()] = true;

    // Commit 21 - Keyboard Restart

    if (
        gameOver &&
        (e.key.toLowerCase() === "r" || e.key === "Enter")
    ) {
        e.preventDefault();
        startGame();
        return;
    }

    if (e.code === "Space") {
        e.preventDefault();

        if (gameRunning) {
            pulseAttack();
        }
    }
});

document.addEventListener("keyup", (e) => {
    keys[e.key.toLowerCase()] = false;
});

// Start game

startBtn.addEventListener("click", startGame);
restartBtn.addEventListener("click", startGame);

function startGame() {
    level = 1;
    score = 0;
    health = 100;
    energy = 0;
    timeLeft = 120;

    gameOver = false;
    gameRunning = true;

    timerAccumulator = 0;
    damageCooldown = 0;
    pulseCooldown = 0;
    pulseEffect = 0;
    damageFlash = 0;
    defeatParticles = [];

    playerTrails = [];
    enemyTrails = [];

    player.dashTime = 0;
    player.dashCooldown = 0;
    player.x = 450;
    player.y = 260;

    keys = {};

    createLevel();

    overlay.style.display = "none";

    updateHUD();

    lastTime = performance.now();

    requestAnimationFrame(gameLoop);
}

// Enemy Spawn Shield - Smart Enemy Positioning

function createLevel() {
    enemies = [];
    hazards = [];

    const enemyCount = level === 1 ? 3 : 5;

    for (let i = 0; i < enemyCount; i++) {
        let enemyX;
        let enemyY;
        let safeSpawn = false;
        let attempts = 0;

        while (!safeSpawn && attempts < 100) {
            enemyX = 100 + Math.random() * 700;
            enemyY = 80 + Math.random() * 360;

            const distance = Math.hypot(
                player.x - enemyX,
                player.y - enemyY
            );

            if (distance >= 180) {
                safeSpawn = true;
            }

            attempts++;
        }

        enemies.push({
            x: enemyX,
            y: enemyY,
            radius: 16,
            speed: level === 1 ? 65 : 85,
            alive: true,
            health: 100,
            maxHealth: 100,
            color: "#ff4266"
        });
    }

    // Level 2 moving hazards

    if (level === 2) {
        hazards.push(
            {
                x: 200,
                y: 100,
                width: 100,
                height: 25,
                direction: 1,
                speed: 100
            },
            {
                x: 600,
                y: 350,
                width: 120,
                height: 25,
                direction: -1,
                speed: 130
            }
        );
    }
}

// Main game loop

function gameLoop(timestamp) {
    if (!gameRunning) return;

    const deltaTime = Math.min(
        (timestamp - lastTime) / 1000,
        0.05
    );

    lastTime = timestamp;

    update(deltaTime);
    draw();

    if (gameRunning) {
        requestAnimationFrame(gameLoop);
    }
}

// Update game

function update(dt) {
    if (gameOver) return;

    timerAccumulator += dt;

    if (timerAccumulator >= 1) {
        timeLeft--;
        timerAccumulator--;

        if (timeLeft <= 0) {
            endGame(false);
            return;
        }
    }

    damageCooldown = Math.max(0, damageCooldown - dt);
    pulseCooldown = Math.max(0, pulseCooldown - dt);
    pulseEffect = Math.max(0, pulseEffect - dt);
    damageFlash = Math.max(0, damageFlash - dt);

    updateDefeatParticles(dt);

    movePlayer(dt);
    updateEnemies(dt);
    updateHazards(dt);
    chargeEnergy(dt);
    checkCollisions();

    if (gameOver) return;

    checkLevelComplete();
    updateHUD();
}

// Player movement + Dash + Dash Trail

function movePlayer(dt) {
    let dx = 0;
    let dy = 0;

    if (keys["arrowleft"] || keys["a"]) dx--;
    if (keys["arrowright"] || keys["d"]) dx++;

    if (keys["arrowup"] || keys["w"]) dy--;
    if (keys["arrowdown"] || keys["s"]) dy++;

    const length = Math.hypot(dx, dy);

    if (length > 0) {
        dx /= length;
        dy /= length;
    }

    // Dash cooldown and duration

    player.dashTime = Math.max(
        0,
        (player.dashTime || 0) - dt
    );

    player.dashCooldown = Math.max(
        0,
        (player.dashCooldown || 0) - dt
    );

    // Activate dash with SHIFT

    if (
        keys["shift"] &&
        length > 0 &&
        player.dashCooldown <= 0
    ) {
        player.dashTime = 0.15;
        player.dashCooldown = 1.2;
    }

    const currentSpeed = player.dashTime > 0
        ? player.speed * 3
        : player.speed;

    player.x += dx * currentSpeed * dt;
    player.y += dy * currentSpeed * dt;

    // Commit 20 - Dash Trail Effect

    if (player.dashTime > 0) {
        playerTrails.push({
            x: player.x,
            y: player.y,
            life: 0.3
        });
    }

    player.x = Math.max(
        player.radius,
        Math.min(WIDTH - player.radius, player.x)
    );

    player.y = Math.max(
        player.radius,
        Math.min(HEIGHT - player.radius, player.y)
    );
}

// Enemy AI - Pack Tactics

function updateEnemies(dt) {
    enemies.forEach((enemy, index) => {
        if (!enemy.alive) return;

        enemyTrails.push({
            x: enemy.x,
            y: enemy.y,
            life: 0.3
        });

        enemy.damageFlash = Math.max(
            0,
            (enemy.damageFlash || 0) - dt
        );

        let dx = player.x - enemy.x;
        let dy = player.y - enemy.y;

        const distance = Math.hypot(dx, dy);

        let moveX = 0;
        let moveY = 0;

        if (distance > 0) {
            moveX = dx / distance;
            moveY = dy / distance;
        }

        enemies.forEach((other, otherIndex) => {
            if (index === otherIndex || !other.alive) return;

            const separationX = enemy.x - other.x;
            const separationY = enemy.y - other.y;

            const separationDistance = Math.hypot(
                separationX,
                separationY
            );

            if (separationDistance > 0 && separationDistance < 45) {
                const force = (45 - separationDistance) / 45;

                moveX += (separationX / separationDistance) * force;
                moveY += (separationY / separationDistance) * force;
            }
        });

        const moveLength = Math.hypot(moveX, moveY);

        if (moveLength > 0) {
            moveX /= moveLength;
            moveY /= moveLength;
        }

        enemy.x += moveX * enemy.speed * dt;
        enemy.y += moveY * enemy.speed * dt;

        enemyTrails = enemyTrails.filter(trail => {
            trail.life -= dt;
            return trail.life > 0;
        });
    });
}

// Energy charging

function chargeEnergy(dt) {
    let nearby = false;

    enemies.forEach(enemy => {
        if (!enemy.alive) return;

        const distance = Math.hypot(
            player.x - enemy.x,
            player.y - enemy.y
        );

        if (distance < 110) {
            nearby = true;
        }
    });

    if (nearby) {
        energy += 30 * dt;
    } else {
        energy = Math.max(0, energy - 8 * dt);
    }

    energy = Math.min(100, energy);
}

// Pulse attack

function pulseAttack() {
    if (energy < 100 || pulseCooldown > 0) return;

    energy = 0;
    pulseCooldown = 1.5;
    pulseEffect = 0.5;

    enemies.forEach(enemy => {
        if (!enemy.alive) return;

        const distance = Math.hypot(
            player.x - enemy.x,
            player.y - enemy.y
        );

        if (distance < 150) {
            enemy.health -= 50;
            enemy.damageFlash = 0.2;

            if (enemy.health <= 0) {
                enemy.health = 0;

                createDefeatParticles(
                    enemy.x,
                    enemy.y,
                    enemy.color
                );

                enemy.alive = false;
                score += 100;
            }
        }
    });
}

// Dynamic Hazard Patterns - Level 2

function updateHazards(dt) {
    if (level !== 2) return;

    hazards.forEach(hazard => {
        hazard.x += hazard.direction * hazard.speed * dt;

        if (hazard.x <= 0) {
            hazard.x = 0;
            hazard.direction = 1;
        }
        else if (hazard.x + hazard.width >= WIDTH) {
            hazard.x = WIDTH - hazard.width;
            hazard.direction = -1;
        }
    });
}

// Guardian Shield + Player Damage Feedback

function damagePlayer(amount) {
    if (damageCooldown > 0 || gameOver) {
        return;
    }

    health -= amount;

    // Commit 11 - Damage Flash
    damageFlash = 0.25;

    damageCooldown = INVULNERABILITY_DURATION;

    if (health <= 0) {
        health = 0;
        endGame(false);
    }
}

// Collision detection

function checkCollisions() {
    if (damageCooldown > 0 || gameOver) return;

    for (const enemy of enemies) {
        if (!enemy.alive) continue;

        const distance = Math.hypot(
            player.x - enemy.x,
            player.y - enemy.y
        );

        if (distance < player.radius + enemy.radius) {
            damagePlayer(10);
            return;
        }
    }

    if (level === 2) {
        for (const hazard of hazards) {
            const collision =
                player.x + player.radius > hazard.x &&
                player.x - player.radius < hazard.x + hazard.width &&
                player.y + player.radius > hazard.y &&
                player.y - player.radius < hazard.y + hazard.height;

            if (collision) {
                damagePlayer(10);
                return;
            }
        }
    }
}

// Level completion

function checkLevelComplete() {
    const remaining = enemies.filter(
        enemy => enemy.alive
    ).length;

    if (remaining === 0) {
        if (level === 1) {
            level = 2;

            player.x = 450;
            player.y = 260;

            energy = 0;
            damageCooldown = 0;

            createLevel();
            updateHUD();
        } else {
            endGame(true);
        }
    }
}

// Win / Lose

function endGame(won) {
    gameRunning = false;
    gameOver = true;

    overlay.style.display = "flex";

    if (won) {
        overlayTitle.textContent = "VICTORY!";

        overlayMessage.textContent =
            "Congratulations! You completed both levels. Final Score: " + score;
    } else {
        overlayTitle.textContent = "GAME OVER";

        overlayMessage.textContent =
            "Your mission failed! Final Score: " + score;
    }

    startBtn.textContent = "PLAY AGAIN";
}

// HUD - Pulse Cooldown Indicator

function updateHUD() {
    levelText.textContent = level;
    scoreText.textContent = score;
    healthText.textContent = health;
    timerText.textContent = timeLeft;

    energyFill.style.width = energy + "%";
    energyText.textContent = Math.floor(energy) + "%";

    if (pulseCooldown > 0) {
        energyText.textContent =
            "COOLDOWN: " + pulseCooldown.toFixed(1) + "s";

        energyFill.style.width =
            ((1.5 - pulseCooldown) / 1.5 * 100) + "%";

    } else if (energy >= 100) {
        energyText.textContent = "PULSE READY!";

    } else {
        energyText.textContent =
            Math.floor(energy) + "%";
    }
}

// Draw background

function drawBackground() {
    ctx.fillStyle = "#101b31";
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    ctx.strokeStyle = "#1d3150";
    ctx.lineWidth = 1;

    for (let x = 0; x < WIDTH; x += 40) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, HEIGHT);
        ctx.stroke();
    }

    for (let y = 0; y < HEIGHT; y += 40) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(WIDTH, y);
        ctx.stroke();
    }
}

// Draw player - Pulse Aura

function drawPlayer() {
    if (energy > 0) {
        const chargeProgress = energy / 100;

        const auraRadius =
            player.radius + 8 + chargeProgress * 18;

        ctx.save();

        ctx.beginPath();
        ctx.arc(
            player.x,
            player.y,
            auraRadius,
            0,
            Math.PI * 2
        );

        ctx.strokeStyle =
            energy >= 100 ? "#00ff88" : "#00eaff";

        ctx.lineWidth = energy >= 100 ? 4 : 2;
        ctx.globalAlpha = 0.3 + chargeProgress * 0.7;
        ctx.shadowBlur = energy >= 100 ? 25 : 12;

        ctx.shadowColor =
            energy >= 100 ? "#00ff88" : "#00eaff";

        ctx.stroke();
        ctx.restore();
    }

    if (
        damageCooldown > 0 &&
        Math.floor(damageCooldown * 10) % 2 === 0
    ) {
        return;
    }

    ctx.beginPath();

    ctx.arc(
        player.x,
        player.y,
        player.radius,
        0,
        Math.PI * 2
    );

    ctx.fillStyle = player.color;

    ctx.shadowBlur = damageCooldown > 0 ? 35 : 20;

    ctx.shadowColor = damageCooldown > 0
        ? "#ffffff"
        : "#00eaff";

    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.fillStyle = "white";
    ctx.font = "bold 11px Arial";
    ctx.textAlign = "center";

    ctx.fillText(
        "P",
        player.x,
        player.y + 4
    );
}

// Commit 12 - Enemy Defeat Particles

function createDefeatParticles(x, y, color) {
    for (let i = 0; i < 12; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 50 + Math.random() * 120;

        defeatParticles.push({
            x: x,
            y: y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            life: 0.5,
            maxLife: 0.5,
            color: color
        });
    }
}

function updateDefeatParticles(dt) {
    defeatParticles.forEach(particle => {
        particle.x += particle.vx * dt;
        particle.y += particle.vy * dt;
        particle.life -= dt;
    });

    defeatParticles = defeatParticles.filter(
        particle => particle.life > 0
    );
}

function drawDefeatParticles() {
    defeatParticles.forEach(particle => {
        ctx.save();
        ctx.globalAlpha = particle.life / particle.maxLife;
        ctx.fillStyle = particle.color;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });
}

// Draw enemies

function drawEnemies() {
    enemies.forEach(enemy => {
        if (!enemy.alive) return;

        // Draw enemy
        ctx.beginPath();

        ctx.arc(
            enemy.x,
            enemy.y,
            enemy.radius,
            0,
            Math.PI * 2
        );

        ctx.fillStyle = enemy.damageFlash > 0
            ? "#ffffff"
            : enemy.color;

        ctx.shadowBlur = enemy.damageFlash > 0 ? 25 : 15;

        ctx.shadowColor = enemy.damageFlash > 0
            ? "#ffffff"
            : "#ff4266";

        ctx.fill();
        ctx.shadowBlur = 0;

        // Draw health bar
        const barWidth = 40;
        const barHeight = 5;
        const healthPercentage = enemy.health / enemy.maxHealth;

        ctx.fillStyle = "#333";
        ctx.fillRect(
            enemy.x - barWidth / 2,
            enemy.y - 28,
            barWidth,
            barHeight
        );

        ctx.fillStyle = healthPercentage > 0.5 ? "#00ff88" : "#ff3333";
        ctx.fillRect(
            enemy.x - barWidth / 2,
            enemy.y - 28,
            barWidth * healthPercentage,
            barHeight
        );
    });
}

// Draw hazards - Hazard Alert System

function drawHazards() {
    hazards.forEach(hazard => {
        const hazardCenterX = hazard.x + hazard.width / 2;
        const hazardCenterY = hazard.y + hazard.height / 2;

        const distance = Math.hypot(
            player.x - hazardCenterX,
            player.y - hazardCenterY
        );

        const dangerNearby = distance < 120;

        ctx.save();

        ctx.fillStyle = dangerNearby ? "#ff3333" : "#ff9d00";
        ctx.shadowBlur = dangerNearby ? 30 : 15;
        ctx.shadowColor = dangerNearby ? "#ff3333" : "#ff9d00";

        ctx.fillRect(
            hazard.x,
            hazard.y,
            hazard.width,
            hazard.height
        );

        if (dangerNearby) {
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 2;

            ctx.strokeRect(
                hazard.x,
                hazard.y,
                hazard.width,
                hazard.height
            );
        }

        ctx.restore();
    });
}

// Draw pulse effect

function drawPulse() {
    if (pulseEffect <= 0) return;

    const progress = 1 - pulseEffect / 0.5;
    const radius = 150 * progress;

    ctx.beginPath();

    ctx.arc(
        player.x,
        player.y,
        radius,
        0,
        Math.PI * 2
    );

    ctx.strokeStyle = "#00ffcc";
    ctx.lineWidth = 5;
    ctx.globalAlpha = 1 - progress;

    ctx.stroke();

    ctx.globalAlpha = 1;
}

// Commit 11 - Player Damage Flash Effect

function drawDamageFlash() {
    if (damageFlash <= 0) return;

    ctx.fillStyle = `rgba(255, 0, 0, ${damageFlash * 0.8})`;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

// Draw enemy trails

function drawEnemyTrails() {
    enemyTrails.forEach(trail => {
        ctx.save();

        ctx.globalAlpha = trail.life / 0.3;
        ctx.fillStyle = trail.life > 0.15 ? "#ff4266" : "#ff8fab";
        ctx.shadowBlur = 15;
        ctx.shadowColor = "#ff4266";

        ctx.beginPath();
        ctx.arc(trail.x, trail.y, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    });
}

// Draw player trails - Commit 20

function drawPlayerTrails() {
    playerTrails.forEach(trail => {
        trail.life -= 0.02;
    });

    playerTrails = playerTrails.filter(trail => trail.life > 0);

    playerTrails.forEach(trail => {
        ctx.save();
        ctx.globalAlpha = trail.life / 0.3;
        ctx.fillStyle = "#00eaff";
        ctx.shadowBlur = 15;
        ctx.shadowColor = "#00eaff";

        ctx.beginPath();
        ctx.arc(trail.x, trail.y, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    });
}

// Render everything

function draw() {
    drawBackground();
    drawHazards();
    drawEnemyTrails();
    drawPlayerTrails();
    drawEnemies();
    drawDefeatParticles();
    drawPlayer();
    drawPulse();
    drawDamageFlash();
}

// Initial screen

draw();