const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const scoreEl = document.getElementById("score");
const timeEl = document.getElementById("time");
const overlay = document.getElementById("overlay");
const restartButton = document.getElementById("restart");

const keys = new Set();
let player;
let coin;
let running;
let score;
let timeLeft;
let lastTime;

function reset() {
  player = { x: 380, y: 210, r: 18, speed: 260 };
  coin = spawnCoin();
  running = true;
  score = 0;
  timeLeft = 60;
  lastTime = performance.now();
  scoreEl.textContent = "0";
  timeEl.textContent = "60";
  overlay.classList.add("hidden");
  requestAnimationFrame(loop);
}

function spawnCoin() {
  return {
    x: 36 + Math.random() * (canvas.width - 72),
    y: 36 + Math.random() * (canvas.height - 72),
    r: 14,
  };
}

function update(dt) {
  if (keys.has("ArrowLeft")) player.x -= player.speed * dt;
  if (keys.has("ArrowRight")) player.x += player.speed * dt;
  if (keys.has("ArrowUp")) player.y -= player.speed * dt;
  if (keys.has("ArrowDown")) player.y += player.speed * dt;

  player.x = Math.max(player.r, Math.min(canvas.width - player.r, player.x));
  player.y = Math.max(player.r, Math.min(canvas.height - player.r, player.y));

  const dx = player.x - coin.x;
  const dy = player.y - coin.y;
  if (Math.hypot(dx, dy) < player.r + coin.r) {
    score += 1;
    coin = spawnCoin();
    scoreEl.textContent = String(score);
  }

  timeLeft -= dt;
  timeEl.textContent = String(Math.max(0, Math.ceil(timeLeft)));
  if (timeLeft <= 0) {
    running = false;
    overlay.classList.remove("hidden");
  }
}

function drawBackground() {
  ctx.fillStyle = "#bbf7d0";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.strokeStyle = "rgba(34, 197, 94, 0.22)";
  ctx.lineWidth = 2;
  for (let x = 0; x < canvas.width; x += 50) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvas.height);
    ctx.stroke();
  }
  for (let y = 0; y < canvas.height; y += 50) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvas.width, y);
    ctx.stroke();
  }
}

function draw() {
  drawBackground();

  ctx.fillStyle = "#facc15";
  ctx.beginPath();
  ctx.arc(coin.x, coin.y, coin.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#ca8a04";
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.fillStyle = "#38bdf8";
  ctx.beginPath();
  ctx.arc(player.x, player.y, player.r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#0f172a";
  ctx.fillRect(player.x - 6, player.y - 4, 4, 4);
  ctx.fillRect(player.x + 4, player.y - 4, 4, 4);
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
  if (event.key.startsWith("Arrow")) event.preventDefault();
  keys.add(event.key);
});
window.addEventListener("keyup", (event) => keys.delete(event.key));
restartButton.addEventListener("click", reset);
reset();
