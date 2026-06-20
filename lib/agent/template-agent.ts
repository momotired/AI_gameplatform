import type { AgentGameInput, GeneratedGameBundle } from "@/lib/agent/types";
import type { EditSpecV1 } from "@/lib/contracts/edit-spec";
import type { GameManifestV1 } from "@/lib/contracts/game-artifact";
import type { GameSpecV1 } from "@/lib/contracts/game-spec";

export function generateTemplateBundle(input: AgentGameInput, feedback?: string): GeneratedGameBundle {
  const safeTitle = escapeHtml(input.title);
  const genre = input.genre ?? inferGenreLabel(input.prompt);
  const style = input.style ?? inferStyleLabel(input.prompt);
  const description = `${input.title} is a generated ${genre} game in ${style} style.`;
  const gameSpec = input.gameSpec ?? fallbackGameSpec(input, description);
  const editSpec = buildEditSpec();
  const imageAsset = input.assets?.find((asset) => asset.type === "image" && asset.bundlePath);
  const audioAsset = input.assets?.find((asset) => asset.type === "audio" && asset.bundlePath);
  const playerImagePath = imageAsset?.bundlePath ? `./${imageAsset.bundlePath}` : "";
  const manifestAssets = [
    imageAsset?.bundlePath
      ? {
          role: "player_sprite",
          path: imageAsset.bundlePath,
          sourceAssetId: imageAsset.id,
          mimeType: imageAsset.mimeType ?? undefined,
        }
      : null,
    audioAsset?.bundlePath
      ? {
          role: audioAsset.analysis?.possibleUsage?.includes("background_music") ? "background_music" : "sound_effect",
          path: audioAsset.bundlePath,
          sourceAssetId: audioAsset.id,
          mimeType: audioAsset.mimeType ?? undefined,
        }
      : null,
  ].filter(Boolean);
  const manifest: GameManifestV1 = {
    schemaVersion: "gameforge.manifest.v1",
    title: input.title,
    description,
    entry: "index.html",
    files: {
      html: "index.html",
      script: "main.js",
      style: "style.css",
    },
    assets: manifestAssets as GameManifestV1["assets"],
    controls: gameSpec.controls,
    tags: ["generated", genre, style],
    runtimeProtocol: {
      requiredEvents: gameSpec.runtimeRequirements.requiredEvents,
    },
    gameSpecPath: "gameSpec.json",
    editSpecPath: "editSpec.json",
  };

  return {
    description,
    logs: [
      feedback
        ? "Template fallback regenerated files after validation feedback."
        : "Template fallback generated a controlled static Canvas game.",
    ],
    files: [
      {
        path: "index.html",
        content: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${safeTitle}</title>
    <link rel="stylesheet" href="./style.css" />
    <script src="./main.js" defer></script>
  </head>
  <body>
    <main class="shell">
      <div class="hud">
        <h1>${safeTitle}</h1>
        <div class="stats">
          <span>Score <strong id="score">0</strong></span>
          <span>Time <strong id="time">0</strong>s</span>
        </div>
      </div>
      <div class="stage">
        <canvas id="game" width="800" height="450"></canvas>
        <div id="overlay" class="overlay hidden">
          <h2>Game Over</h2>
          <button id="restart" type="button">Restart</button>
        </div>
      </div>
      <p class="help">Use arrow keys to move. Avoid red hazards and collect bright orbs.</p>
    </main>
  </body>
</html>`,
      },
      {
        path: "style.css",
        content: `*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#08111f;color:#e5f6ff;font-family:Arial,Helvetica,sans-serif}.shell{width:min(94vw,880px)}.hud{display:flex;align-items:end;justify-content:space-between;gap:16px;margin-bottom:12px}h1{margin:0;font-size:30px}.stats{display:flex;gap:12px;font-weight:800}.stats span{padding:9px 12px;border:1px solid #22d3ee;border-radius:8px;background:#0f172a}.stage{position:relative;overflow:hidden;border:2px solid #22d3ee;border-radius:10px;background:#020617;box-shadow:0 0 30px rgba(34,211,238,.25)}canvas{display:block;width:100%;aspect-ratio:16/9}.overlay{position:absolute;inset:0;display:grid;place-content:center;gap:18px;background:rgba(2,6,23,.76);text-align:center}.hidden{display:none}h2{margin:0;font-size:46px;color:#fb7185}button{border:0;border-radius:8px;padding:12px 22px;background:#22d3ee;color:#03111f;font-weight:900;cursor:pointer}.help{margin:12px 0 0;color:#bae6fd}`,
      },
      {
        path: "main.js",
        content: `const canvas=document.getElementById("game");
const ctx=canvas.getContext("2d");
const scoreEl=document.getElementById("score");
const timeEl=document.getElementById("time");
const overlay=document.getElementById("overlay");
const restartButton=document.getElementById("restart");
const playerImagePath=${JSON.stringify(playerImagePath)};
const playerImage=playerImagePath?new Image():null;
if(playerImage){playerImage.src=playerImagePath}
function emitRuntimeEvent(type,data){try{window.parent.postMessage({type,data},"*");console.log(type)}catch{}}
emitRuntimeEvent("GAME_BOOT");
const keys=new Set();
let player,orbs,hazards,score,running,start,last,spawnTimer;
let loopStarted=false;
let firstRender=false;
function reset(){player={x:380,y:210,w:30,h:30,speed:260};orbs=[spawnOrb()];hazards=[];score=0;running=true;start=performance.now();last=start;spawnTimer=0;scoreEl.textContent="0";timeEl.textContent="0";overlay.classList.add("hidden");loopStarted=false;firstRender=false;emitRuntimeEvent("GAME_READY");requestAnimationFrame(loop)}
function spawnOrb(){return{x:30+Math.random()*(canvas.width-60),y:30+Math.random()*(canvas.height-60),r:11}}
function spawnHazard(){const s=24+Math.random()*24;hazards.push({x:Math.random()*(canvas.width-s),y:-s,w:s,h:s,speed:100+Math.random()*150})}
function hitRect(a,b){return a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y}
function update(dt,now){if(keys.has("ArrowLeft"))player.x-=player.speed*dt;if(keys.has("ArrowRight"))player.x+=player.speed*dt;if(keys.has("ArrowUp"))player.y-=player.speed*dt;if(keys.has("ArrowDown"))player.y+=player.speed*dt;player.x=Math.max(0,Math.min(canvas.width-player.w,player.x));player.y=Math.max(0,Math.min(canvas.height-player.h,player.y));spawnTimer-=dt;if(spawnTimer<=0){spawnHazard();spawnTimer=.55}hazards.forEach(h=>h.y+=h.speed*dt);hazards=hazards.filter(h=>h.y<canvas.height+80);for(const orb of orbs){const dx=player.x+player.w/2-orb.x;const dy=player.y+player.h/2-orb.y;if(Math.hypot(dx,dy)<player.w/2+orb.r){score+=5;scoreEl.textContent=String(score);orbs=[spawnOrb()]}}if(hazards.some(h=>hitRect(player,h))){running=false;overlay.classList.remove("hidden")}timeEl.textContent=String(Math.floor((now-start)/1000))}
function draw(){ctx.fillStyle="#020617";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.strokeStyle="rgba(34,211,238,.12)";for(let x=0;x<canvas.width;x+=40){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,canvas.height);ctx.stroke()}if(playerImage&&playerImage.complete&&playerImage.naturalWidth>0){ctx.drawImage(playerImage,player.x,player.y,player.w,player.h)}else{ctx.fillStyle="#22d3ee";ctx.fillRect(player.x,player.y,player.w,player.h)}ctx.fillStyle="#facc15";orbs.forEach(o=>{ctx.beginPath();ctx.arc(o.x,o.y,o.r,0,Math.PI*2);ctx.fill()});ctx.fillStyle="#fb7185";hazards.forEach(h=>ctx.fillRect(h.x,h.y,h.w,h.h))}
function loop(now){if(!loopStarted){loopStarted=true;emitRuntimeEvent("GAME_LOOP_STARTED")}const dt=Math.min(.033,(now-last)/1000);last=now;if(running){update(dt,now);draw();if(!firstRender){firstRender=true;emitRuntimeEvent("GAME_FIRST_RENDER")}requestAnimationFrame(loop)}else{draw()}}
window.addEventListener("keydown",e=>{if(e.key.startsWith("Arrow"))e.preventDefault();keys.add(e.key)});
window.addEventListener("keyup",e=>keys.delete(e.key));
restartButton.addEventListener("click",reset);
reset();`,
      },
      {
        path: "manifest.json",
        content: JSON.stringify(manifest, null, 2),
      },
      {
        path: "gameSpec.json",
        content: JSON.stringify(gameSpec, null, 2),
      },
      {
        path: "editSpec.json",
        content: JSON.stringify(editSpec, null, 2),
      },
    ],
  };
}

function fallbackGameSpec(input: AgentGameInput, description: string): GameSpecV1 {
  const genre = input.genre ?? inferGenreLabel(input.prompt);
  const style = input.style ?? inferStyleLabel(input.prompt);
  return {
    schemaVersion: "gameforge.gamespec.v1",
    title: input.title,
    description,
    genre,
    style,
    coreLoop: "Move the player, collect score items, avoid hazards, and restart after game over.",
    controls: ["Arrow keys to move", "Restart button"],
    entities: [
      { id: "player", type: "player", behavior: "Controlled by arrow keys.", assetRole: "player_sprite" },
      { id: "hazard", type: "enemy", behavior: "Falls or moves through the arena and causes game over on collision." },
      { id: "orb", type: "collectible", behavior: "Can be collected to increase score." },
    ],
    rules: {
      scoring: "Collect orbs for points and survive over time.",
      winCondition: "Reach the target score or keep improving the score.",
      loseCondition: "Colliding with a hazard ends the run.",
      difficultyCurve: "Hazards spawn faster and move faster as time passes.",
    },
    assetBindings: input.assets?.filter((asset) => asset.bundlePath).map((asset) => ({
      role: asset.type === "audio" ? "sound_effect" : "player_sprite",
      sourceAssetId: asset.id,
      expectedPath: asset.bundlePath as string,
      usage: asset.type === "audio" ? "sfx" : "sprite",
    })) ?? [],
    runtimeRequirements: {
      requiredEvents: ["GAME_BOOT", "GAME_READY", "GAME_LOOP_STARTED", "GAME_FIRST_RENDER"],
      mustRenderWithinMs: 2000,
    },
  };
}

function inferGenreLabel(prompt: string) {
  const value = prompt.toLowerCase();
  if (value.includes("platform") || value.includes("mario") || value.includes("跳跃") || value.includes("闯关")) return "platformer";
  if (value.includes("shoot") || value.includes("射击")) return "shooter";
  if (value.includes("collect") || value.includes("收集")) return "collector";
  if (value.includes("puzzle") || value.includes("解谜")) return "puzzle";
  return "custom";
}

function inferStyleLabel(prompt: string) {
  const value = prompt.toLowerCase();
  if (value.includes("pixel") || value.includes("像素")) return "pixel";
  if (value.includes("neon") || value.includes("霓虹")) return "neon";
  if (value.includes("cartoon") || value.includes("卡通")) return "cartoon";
  if (value.includes("fantasy") || value.includes("奇幻")) return "fantasy";
  return "auto";
}

function buildEditSpec(): EditSpecV1 {
  return {
    schemaVersion: "gameforge.editspec.v1",
    editableFields: [
      { key: "playerSpeed", label: "Player speed", type: "number", defaultValue: 260, min: 80, max: 520, description: "Controls how fast the player moves.", affects: "mechanic" },
      { key: "enemySpeed", label: "Enemy speed", type: "number", defaultValue: 150, min: 60, max: 420, description: "Controls hazard movement speed.", affects: "difficulty" },
      { key: "spawnRate", label: "Spawn rate", type: "number", defaultValue: 0.55, min: 0.2, max: 2, description: "Seconds between hazard spawns.", affects: "difficulty" },
      { key: "targetScore", label: "Target score", type: "number", defaultValue: 100, min: 10, max: 1000, description: "Score goal for the run.", affects: "mechanic" },
      { key: "timeLimit", label: "Time limit", type: "number", defaultValue: 60, min: 15, max: 300, description: "Optional run duration in seconds.", affects: "difficulty" },
      { key: "backgroundColor", label: "Background color", type: "color", defaultValue: "#020617", description: "Main canvas background color.", affects: "visual" },
      { key: "difficulty", label: "Difficulty", type: "select", defaultValue: "normal", options: ["easy", "normal", "hard"], description: "Overall difficulty preset.", affects: "difficulty" },
      { key: "playerName", label: "Player name", type: "text", defaultValue: "Player", description: "Player display name.", affects: "metadata" },
      { key: "enemyName", label: "Enemy name", type: "text", defaultValue: "Hazard", description: "Enemy display name.", affects: "metadata" },
    ],
    safeEditRules: {
      regenerateRequired: true,
      affectedFiles: ["main.js", "style.css", "manifest.json", "gameSpec.json", "editSpec.json"],
    },
  };
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
