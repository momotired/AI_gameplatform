import type { AgentGameInput, GeneratedGameBundle } from "@/lib/agent/types";

export function generateTemplateBundle(input: AgentGameInput, feedback?: string): GeneratedGameBundle {
  const safeTitle = escapeHtml(input.title);
  const description = `${input.title} is a generated ${input.genre} game in ${input.style} style.`;
  const imageAsset = input.assets?.find((asset) => asset.type === "image" && asset.bundlePath);
  const audioAsset = input.assets?.find((asset) => asset.type === "audio" && asset.bundlePath);
  const playerImagePath = imageAsset?.bundlePath ? `./${imageAsset.bundlePath}` : "";
  const assetBindings = [
    imageAsset?.bundlePath
      ? {
          role: "player_sprite",
          path: imageAsset.bundlePath,
          sourceAssetId: imageAsset.id,
          summary: imageAsset.analysis?.summary,
        }
      : null,
    audioAsset?.bundlePath
      ? {
          role: audioAsset.analysis?.possibleUsage?.includes("background_music") ? "background_music" : "sound_effect",
          path: audioAsset.bundlePath,
          sourceAssetId: audioAsset.id,
          summary: audioAsset.analysis?.summary,
        }
      : null,
  ].filter(Boolean);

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
        content: JSON.stringify(
          {
            title: input.title,
            genre: input.genre,
            style: input.style,
            entry: "index.html",
            description,
            assets: assetBindings,
          },
          null,
          2,
        ),
      },
    ],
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
