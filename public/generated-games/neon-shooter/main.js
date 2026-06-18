const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const scoreEl = document.getElementById("score");
const overlay = document.getElementById("overlay");
const restartButton = document.getElementById("restart");

const keys = new Set();
let player;
let bullets;
let enemies;
let score;
let running;
let lastTime;
let enemyTimer;
let shootCooldown;

function reset() {
  player = { x: 370, y: 392, w: 60, h: 24, speed: 330 };
  bullets = [];
  enemies = [];
  score = 0;
  running = true;
  lastTime = performance.now();
  enemyTimer = 0;
  shootCooldown = 0;
  scoreEl.textContent = "0";
  overlay.classList.add("hidden");
  requestAnimationFrame(loop);
}

function spawnEnemy() {
  const size = 30 + Math.random() * 20;
  enemies.push({
    x: Math.random() * (canvas.width - size),
    y: -size,
    w: size,
    h: size,
    speed: 90 + Math.random() * 80,
  });
}

function rectsCollide(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function shoot() {
  bullets.push({ x: player.x + player.w / 2 - 3, y: player.y - 12, w: 6, h: 16, speed: 460 });
}

function update(dt) {
  if (keys.has("ArrowLeft")) player.x -= player.speed * dt;
  if (keys.has("ArrowRight")) player.x += player.speed * dt;
  player.x = Math.max(0, Math.min(canvas.width - player.w, player.x));

  shootCooldown -= dt;
  if (keys.has(" ") && shootCooldown <= 0) {
    shoot();
    shootCooldown = 0.18;
  }

  enemyTimer -= dt;
  if (enemyTimer <= 0) {
    spawnEnemy();
    enemyTimer = 0.55;
  }

  bullets.forEach((bullet) => {
    bullet.y -= bullet.speed * dt;
  });
  enemies.forEach((enemy) => {
    enemy.y += enemy.speed * dt;
  });

  for (const enemy of enemies) {
    if (rectsCollide(player, enemy)) {
      running = false;
      overlay.classList.remove("hidden");
    }
  }

  for (const bullet of bullets) {
    for (const enemy of enemies) {
      if (!enemy.hit && rectsCollide(bullet, enemy)) {
        enemy.hit = true;
        bullet.hit = true;
        score += 10;
        scoreEl.textContent = String(score);
      }
    }
  }

  bullets = bullets.filter((bullet) => !bullet.hit && bullet.y > -30);
  enemies = enemies.filter((enemy) => !enemy.hit && enemy.y < canvas.height + 60);
}

function drawBackground() {
  ctx.fillStyle = "#020617";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "rgba(34, 211, 238, 0.14)";
  ctx.lineWidth = 1;
  for (let x = 0; x < canvas.width; x += 40) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
}

function draw() {
  drawBackground();

  ctx.fillStyle = "#22d3ee";
  ctx.shadowColor = "#22d3ee";
  ctx.shadowBlur = 14;
  ctx.fillRect(player.x, player.y, player.w, player.h);
  ctx.fillStyle = "#f0abfc";
  ctx.fillRect(player.x + 22, player.y - 12, 16, 14);

  ctx.fillStyle = "#67e8f9";
  bullets.forEach((bullet) => ctx.fillRect(bullet.x, bullet.y, bullet.w, bullet.h));

  ctx.fillStyle = "#fb7185";
  ctx.shadowColor = "#fb7185";
  enemies.forEach((enemy) => ctx.fillRect(enemy.x, enemy.y, enemy.w, enemy.h));
  ctx.shadowBlur = 0;
}

function loop(now) {
  const dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  if (running) {
    update(dt);
    draw();
    requestAnimationFrame(loop);
  } else {
    draw();
  }
}

window.addEventListener("keydown", (event) => {
  if (event.key === " " || event.key.startsWith("Arrow")) event.preventDefault();
  keys.add(event.key);
});
window.addEventListener("keyup", (event) => keys.delete(event.key));
restartButton.addEventListener("click", reset);
reset();
