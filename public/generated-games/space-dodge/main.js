const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const scoreEl = document.getElementById("score");
const timeEl = document.getElementById("time");
const overlay = document.getElementById("overlay");
const restartButton = document.getElementById("restart");

const keys = new Set();
let player;
let meteors;
let running;
let startTime;
let lastTime;
let spawnTimer;
let score;

function reset() {
  player = { x: 382, y: 382, w: 36, h: 36, speed: 300 };
  meteors = [];
  running = true;
  startTime = performance.now();
  lastTime = startTime;
  spawnTimer = 0;
  score = 0;
  overlay.classList.add("hidden");
  requestAnimationFrame(loop);
}

function rectsCollide(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function spawnMeteor() {
  const size = 22 + Math.random() * 34;
  meteors.push({
    x: Math.random() * (canvas.width - size),
    y: -size,
    w: size,
    h: size,
    speed: 130 + Math.random() * 180,
  });
}

function update(dt, now) {
  if (keys.has("ArrowLeft")) player.x -= player.speed * dt;
  if (keys.has("ArrowRight")) player.x += player.speed * dt;
  if (keys.has("ArrowUp")) player.y -= player.speed * dt;
  if (keys.has("ArrowDown")) player.y += player.speed * dt;

  player.x = Math.max(0, Math.min(canvas.width - player.w, player.x));
  player.y = Math.max(0, Math.min(canvas.height - player.h, player.y));

  spawnTimer -= dt;
  if (spawnTimer <= 0) {
    spawnMeteor();
    spawnTimer = Math.max(0.22, 0.72 - (now - startTime) / 45000);
  }

  meteors.forEach((meteor) => {
    meteor.y += meteor.speed * dt;
  });
  meteors = meteors.filter((meteor) => meteor.y < canvas.height + 80);

  if (meteors.some((meteor) => rectsCollide(player, meteor))) {
    running = false;
    overlay.classList.remove("hidden");
  }

  score = Math.floor((now - startTime) / 100);
  scoreEl.textContent = String(score);
  timeEl.textContent = ((now - startTime) / 1000).toFixed(1);
}

function drawStars() {
  ctx.fillStyle = "#07111f";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#e0f2fe";
  for (let i = 0; i < 80; i++) {
    const x = (i * 97) % canvas.width;
    const y = (i * 53 + Math.floor(score / 5)) % canvas.height;
    ctx.fillRect(x, y, 2, 2);
  }
}

function draw() {
  drawStars();

  ctx.fillStyle = "#22d3ee";
  ctx.fillRect(player.x, player.y + 10, player.w, player.h - 10);
  ctx.fillStyle = "#f97316";
  ctx.fillRect(player.x + 10, player.y, player.w - 20, 18);
  ctx.fillStyle = "#fef3c7";
  ctx.fillRect(player.x + 14, player.y + 16, player.w - 28, 8);

  meteors.forEach((meteor) => {
    ctx.fillStyle = "#92400e";
    ctx.fillRect(meteor.x, meteor.y, meteor.w, meteor.h);
    ctx.fillStyle = "#f59e0b";
    ctx.fillRect(meteor.x + 5, meteor.y + 5, meteor.w - 10, meteor.h - 10);
  });
}

function loop(now) {
  const dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  if (running) {
    update(dt, now);
    draw();
    requestAnimationFrame(loop);
  } else {
    draw();
  }
}

window.addEventListener("keydown", (event) => {
  if (event.key.startsWith("Arrow")) event.preventDefault();
  keys.add(event.key);
});
window.addEventListener("keyup", (event) => keys.delete(event.key));
restartButton.addEventListener("click", reset);
reset();
