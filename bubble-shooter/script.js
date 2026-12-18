
const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const colors = [
  "#ff2020",
  "#ffb800",
  "#19d83b",
  "#b000ff",
  "#174cff"
];

let bubbles = [];
let shots = [];
let fallingBubbles = [];
let score = 0;
let level = 1;

let currentColor;
let nextColor;

let powerCounts = {
  bomb: 1,
  rainbow: 1,
  lightning: 1
};

let activePower = null;
let aimX = 240;
let aimY = 100;

const shooterX = 240;
const shooterY = 550;

let isGameOver = false;
let isLevelComplete = false;
let isPaused = false;
let leaderboardSaved = false;

let audioContext = null;

// SOUND EFFECTS
function playSound(type) {
  if (!soundOn) return;

  try {
    const AudioClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioClass) return;

    if (!audioContext) audioContext = new AudioClass();

    if (audioContext.state === "suspended") audioContext.resume();

    const now = audioContext.currentTime;

    function tone(freq, duration, volume = 0.07, endFreq = null) {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();

      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(freq, now);

      if (endFreq) {
        oscillator.frequency.exponentialRampToValueAtTime(
          Math.max(1, endFreq),
          now + duration
        );
      }

      gain.gain.setValueAtTime(volume, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      oscillator.connect(gain);
      gain.connect(audioContext.destination);

      oscillator.start(now);
      oscillator.stop(now + duration);
    }

    if (type === "click") {
      tone(650, 0.08, 0.045);
    } else if (type === "pop") {
      tone(650, 0.12, 0.07, 300);
    } else if (type === "bomb") {
      tone(120, 0.35, 0.12, 35);
    } else if (type === "complete") {
      tone(523, 0.18, 0.08);
      setTimeout(() => tone(659, 0.18, 0.08), 150);
      setTimeout(() => tone(784, 0.3, 0.08), 300);
    }
  } catch (error) {
    console.log("Sound could not play:", error);
  }
}

document.addEventListener("click", event => {
  if (event.target.closest("button")) playSound("click");
});

// RANDOM COLOR
function randomColor() {
  return colors[Math.floor(Math.random() * colors.length)];
}

// POWER BUTTONS
function updatePowerButtons() {
  const buttons = {
    bomb: document.getElementById("bombButton"),
    rainbow: document.getElementById("rainbowButton"),
    lightning: document.getElementById("lightningButton")
  };

  for (const power in buttons) {
    const button = buttons[power];
    if (!button) continue;

    const label =
      power === "bomb" ? "💣 Bomb" :
      power === "rainbow" ? "🌈 Rainbow" :
      "⚡ Lightning";

    button.textContent = label + " × " + powerCounts[power];

    button.disabled =
      powerCounts[power] <= 0 ||
      isGameOver ||
      isLevelComplete ||
      isPaused ||
      shots.length > 0;

    button.classList.toggle("active", activePower === power);
  }

  document.getElementById("pauseButton").disabled =
    isGameOver || isLevelComplete;
}

// PAUSE AND RESUME
function pauseGame() {
  if (isGameOver || isLevelComplete || isPaused) return;

  isPaused = true;
  document.getElementById("pausePopup").hidden = false;
  document.getElementById("pauseButton").textContent = "▶️ RESUME";

  updatePowerButtons();
  drawGame();
}

function resumeGame() {
  isPaused = false;
  document.getElementById("pausePopup").hidden = true;
  document.getElementById("pauseButton").textContent = "⏸️ PAUSE";

  updatePowerButtons();
  drawGame();
}

function restartGameFromPause() {
  document.getElementById("pausePopup").hidden = true;
  restartGame();
}

function goHomeFromPause() {
  isPaused = false;
  document.getElementById("pausePopup").hidden = true;
  goHome();
}

// ACTIVATE POWER
function activatePower(power) {
  if (isPaused || isGameOver || isLevelComplete || shots.length > 0) return;
  if (powerCounts[power] <= 0) return;

  activePower = activePower === power ? null : power;

  updatePowerButtons();
  drawGame();
}

// DRAW BUBBLE
function drawBubble(x, y, color, radius = 19, power = null) {
  ctx.save();

  if (power === "bomb") color = "#555555";
  if (power === "rainbow") color = "#ffffff";
  if (power === "lightning") color = "#19cfff";

  ctx.shadowColor = color;
  ctx.shadowBlur = 8;

  const gradient = ctx.createRadialGradient(
    x - radius * 0.35,
    y - radius * 0.4,
    1,
    x,
    y,
    radius
  );

  gradient.addColorStop(0, "#ffffff");
  gradient.addColorStop(0.18, color);
  gradient.addColorStop(0.78, color);
  gradient.addColorStop(1, color);

  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fillStyle = gradient;
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = "rgba(255,255,255,0.75)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(
    x - radius * 0.3,
    y - radius * 0.4,
    radius * 0.25,
    radius * 0.15,
    -0.5,
    0,
    Math.PI * 2
  );

  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fill();

  if (power) {
    const symbols = {
      bomb: "💣",
      rainbow: "🌈",
      lightning: "⚡"
    };

    ctx.font = `${radius * 1.15}px Arial`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(symbols[power], x, y + 1);
  }

  ctx.restore();
}

// CREATE BUBBLES
function createBubbles() {
  bubbles = [];

  const rowCount = Math.min(5 + level - 1, 9);

  for (let row = 0; row < rowCount; row++) {
    const count = row % 2 === 0 ? 10 : 9;

    for (let col = 0; col < count; col++) {
      bubbles.push({
        x: 25 + col * 46 + (row % 2) * 23,
        y: 25 + row * 43,
        color: randomColor()
      });
    }
  }
}

// AIM LINE
function drawAimLine() {
  const dx = aimX - shooterX;
  const dy = aimY - shooterY;
  const length = Math.hypot(dx, dy);

  if (!length || dy >= 0) return;

  let vx = dx / length;
  let vy = dy / length;

  let x = shooterX;
  let y = shooterY;

  for (let i = 1; i <= 150; i++) {
    x += vx * 7;
    y += vy * 7;

    if (x <= 19 || x >= 461) {
      vx *= -1;
      x = Math.max(19, Math.min(461, x));
    }

    if (y <= 19) break;

    const hitBubble = bubbles.some(b =>
      Math.hypot(x - b.x, y - b.y) < 37
    );

    if (hitBubble) break;

    if (i % 3 === 0) {
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);

      ctx.fillStyle =
        activePower === "bomb" ? "#ff7043" :
        activePower === "rainbow" ? "#ff55cc" :
        activePower === "lightning" ? "#19cfff" :
        currentColor;

      ctx.fill();
    }
  }
}

// STAR CELEBRATION
function drawStarCelebration() {
  ctx.save();
  ctx.textAlign = "center";

  const time = Date.now() / 300;

  for (let i = 0; i < 12; i++) {
    const x = 35 + ((i * 83) % 410);
    const y = 80 + ((i * 47 + time * 12) % 430);

    ctx.globalAlpha = 0.5 + Math.sin(time + i) * 0.4;
    ctx.fillStyle = "#ffdf55";
    ctx.font = "22px Arial";
    ctx.fillText("★", x, y);
  }

  ctx.restore();
}

// DRAW GAME
function drawGame() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  bubbles.forEach(b => drawBubble(b.x, b.y, b.color));
  fallingBubbles.forEach(b => drawBubble(b.x, b.y, b.color));

  shots.forEach(s => drawBubble(s.x, s.y, s.color, 19, s.power));

  if (!isGameOver && !isLevelComplete) {
    drawAimLine();

    drawBubble(shooterX, shooterY, currentColor, 23, activePower);
    drawBubble(305, 550, nextColor, 15);

    ctx.fillStyle = "#555555";
    ctx.font = "12px Arial";
    ctx.textAlign = "center";
    ctx.fillText("NEXT", 305, 580);
  }

  if (isGameOver) {
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.fillRect(0, 0, 480, 600);

    ctx.fillStyle = "white";
    ctx.textAlign = "center";
    ctx.font = "bold 35px Arial";
    ctx.fillText("GAME OVER", 240, 280);

    ctx.font = "20px Arial";
    ctx.fillText("Score: " + score, 240, 320);
    ctx.font = "15px Arial";
    ctx.fillText("Press RESTART to play again", 240, 360);
  }

  if (isLevelComplete) {
    drawStarCelebration();

    ctx.fillStyle = "rgba(0,0,0,0.75)";
    ctx.fillRect(0, 0, 480, 600);

    ctx.fillStyle = "#ffdd55";
    ctx.textAlign = "center";
    ctx.font = "bold 35px Arial";
    ctx.fillText("LEVEL COMPLETED!", 240, 250);

    ctx.fillStyle = "white";
    ctx.font = "22px Arial";
    ctx.fillText("Level " + level, 240, 295);
    ctx.fillText("Score: " + score, 240, 330);

    const earned = Number(
      JSON.parse(localStorage.getItem("levelStars") || "{}")[level]
    ) || 1;

    ctx.fillStyle = "#ffdd55";
    ctx.font = "bold 32px Arial";
    ctx.fillText("★".repeat(earned), 240, 380);

    ctx.fillStyle = "white";
    ctx.font = "16px Arial";
    ctx.fillText("🎁 Power-up Rewards: +1 each", 240, 420);

    if (level >= 100) {
      ctx.fillText("🏆 ALL LEVELS COMPLETED!", 240, 460);
    }
  }

  if (isPaused) {
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(0, 0, 480, 600);

    ctx.fillStyle = "white";
    ctx.textAlign = "center";
    ctx.font = "bold 40px Arial";
    ctx.fillText("PAUSED", 240, 290);
    ctx.font = "20px Arial";
    ctx.fillText("Press RESUME to continue", 240, 330);
  }
}

// UPDATE AIM
function updateAim(event) {
  if (isPaused) return;

  const rect = canvas.getBoundingClientRect();

  aimX = (event.clientX - rect.left) * canvas.width / rect.width;
  aimY = (event.clientY - rect.top) * canvas.height / rect.height;

  aimY = Math.min(aimY, shooterY - 20);
}

// SHOOT
function shoot() {
  if (isPaused || isGameOver || isLevelComplete || shots.length > 0) return;

  const dx = aimX - shooterX;
  const dy = aimY - shooterY;
  const length = Math.hypot(dx, dy);

  if (!length || dy >= 0) return;

  const selectedPower = activePower;

  shots.push({
    x: shooterX,
    y: shooterY,
    vx: dx / length * 8,
    vy: dy / length * 8,
    color: currentColor,
    power: selectedPower
  });

  if (selectedPower) {
    powerCounts[selectedPower]--;
    activePower = null;
  }

  currentColor = nextColor;
  nextColor = randomColor();

  updatePowerButtons();
}

// SWAP BALLS
function swapBalls() {
  if (isPaused || isGameOver || isLevelComplete || shots.length > 0) return;
  if (activePower) return;

  const temp = currentColor;
  currentColor = nextColor;
  nextColor = temp;

  drawGame();
}

// FIND MATCHES
function findMatches(startBubble) {
  const group = [startBubble];
  const visited = new Set([startBubble]);

  for (let i = 0; i < group.length; i++) {
    const current = group[i];

    bubbles.forEach(b => {
      const distance = Math.hypot(
        current.x - b.x,
        current.y - b.y
      );

      if (
        !visited.has(b) &&
        b.color === startBubble.color &&
        distance < 50
      ) {
        visited.add(b);
        group.push(b);
      }
    });
  }

  return group;
}

// RAINBOW MATCHES
function findRainbowMatches(startBubble) {
  let nearestBubble = null;
  let nearestDistance = Infinity;

  bubbles.forEach(b => {
    if (b === startBubble) return;

    const distance = Math.hypot(
      startBubble.x - b.x,
      startBubble.y - b.y
    );

    if (distance < 50 && distance < nearestDistance) {
      nearestDistance = distance;
      nearestBubble = b;
    }
  });

  if (!nearestBubble) return [];

  startBubble.color = nearestBubble.color;
  return findMatches(startBubble);
}

// UPDATE SCORE
function updateScore() {
  document.getElementById("score").textContent = score;

  const best = Number(localStorage.getItem("bestScore")) || 0;

  if (score > best) {
    localStorage.setItem("bestScore", score);
    document.getElementById("bestScore").textContent = score;
  }

  if (level === 1) {
    localStorage.setItem("level1Score", score);
  }

  checkAchievements();
}

// UPDATE LEVEL
function updateLevel() {
  document.getElementById("level").textContent =
    String(level).padStart(2, "0");
}

// START LEVEL
function startLevel(levelNumber) {
  level = levelNumber;
  score = 0;

  shots = [];
  fallingBubbles = [];

  isGameOver = false;
  isLevelComplete = false;
  isPaused = false;
  leaderboardSaved = false;
  activePower = null;

  powerCounts = {
    bomb: 1,
    rainbow: 1,
    lightning: 1
  };

  currentColor = randomColor();
  nextColor = randomColor();

  createBubbles();

  updateLevel();
  updateScore();
  updatePowerButtons();

  document.getElementById("pauseButton").textContent = "⏸️ PAUSE";
  document.getElementById("nextLevelButton").hidden = true;

  drawGame();
}

// REMOVE FLOATING BUBBLES
function removeFloatingBubbles() {
  const visited = new Set();
  const stack = [];

  bubbles.forEach(b => {
    if (b.y <= 30) {
      stack.push(b);
      visited.add(b);
    }
  });

  while (stack.length > 0) {
    const current = stack.pop();

    bubbles.forEach(b => {
      const distance = Math.hypot(
        current.x - b.x,
        current.y - b.y
      );

      if (!visited.has(b) && distance < 50) {
        visited.add(b);
        stack.push(b);
      }
    });
  }

  const floating = bubbles.filter(b => !visited.has(b));

  floating.forEach(b => {
    fallingBubbles.push({
      x: b.x,
      y: b.y,
      color: b.color,
      speed: 2 + Math.random() * 2
    });
  });

  bubbles = bubbles.filter(b => visited.has(b));

  score += floating.length * 10;
  updateScore();
}

// CHECK GAME STATE
function checkGameState() {
  if (isGameOver || isLevelComplete) return;

  if (bubbles.length === 0) {
    isLevelComplete = true;
    shots = [];

    awardStars(level, score);
    playSound("complete");

    saveLeaderboard(score);

    if (typeof unlockNextLevel === "function") {
      unlockNextLevel(level);
    }

    document.getElementById("nextLevelButton").hidden = level >= 100;

    activePower = null;
    updatePowerButtons();
    drawGame();
    return;
  }

  if (bubbles.some(b => b.y > 515)) {
    isGameOver = true;
    shots = [];

    document.getElementById("nextLevelButton").hidden = true;

    if (!leaderboardSaved) {
      saveLeaderboard(score);
      leaderboardSaved = true;
    }

    activePower = null;
    updatePowerButtons();
    drawGame();
  }
}

// BOMB POWER
function explodeBomb(s) {
  playSound("bomb");

  const blastRadius = 80;

  const popped = bubbles.filter(b =>
    Math.hypot(s.x - b.x, s.y - b.y) <= blastRadius
  );

  bubbles = bubbles.filter(b =>
    Math.hypot(s.x - b.x, s.y - b.y) > blastRadius
  );

  score += popped.length * 10;
  updateScore();

  removeFloatingBubbles();
  checkGameState();
}

// LIGHTNING POWER
function clearLightningRow(s) {
  if (bubbles.length === 0) {
    checkGameState();
    return;
  }

  let nearest = bubbles[0];
  let nearestDistance = Math.abs(s.y - nearest.y);

  bubbles.forEach(b => {
    const distance = Math.abs(s.y - b.y);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearest = b;
    }
  });

  const rowY = nearest.y;

  const popped = bubbles.filter(b => Math.abs(b.y - rowY) < 23);
  bubbles = bubbles.filter(b => Math.abs(b.y - rowY) >= 23);

  score += popped.length * 10;
  updateScore();

  playSound("pop");

  removeFloatingBubbles();
  checkGameState();
}

// ATTACH BUBBLE
function attachBubble(s) {
  if (s.power === "bomb") {
    explodeBomb(s);
    return;
  }

  if (s.power === "lightning") {
    clearLightningRow(s);
    return;
  }

  const newBubble = {
    x: Math.max(19, Math.min(461, s.x)),
    y: Math.max(19, s.y),
    color: s.color
  };

  bubbles.push(newBubble);

  const matches = s.power === "rainbow"
    ? findRainbowMatches(newBubble)
    : findMatches(newBubble);

  if (matches.length >= 3) {
    bubbles = bubbles.filter(b => !matches.includes(b));

    score += matches.length * 10;
    updateScore();

    playSound("pop");
    removeFloatingBubbles();
  }

  checkGameState();
}

// NEXT LEVEL
function nextLevel() {
  if (!isLevelComplete || level >= 100) return;

  level++;

  powerCounts.bomb++;
  powerCounts.rainbow++;
  powerCounts.lightning++;

  isLevelComplete = false;
  isGameOver = false;
  isPaused = false;
  leaderboardSaved = false;

  shots = [];
  fallingBubbles = [];
  activePower = null;

  currentColor = randomColor();
  nextColor = randomColor();

  createBubbles();

  updateLevel();
  updateScore();

  document.getElementById("nextLevelButton").hidden = true;
  document.getElementById("pauseButton").textContent = "⏸️ PAUSE";

  updatePowerButtons();
  drawGame();
}

// ANIMATION LOOP
function animate() {
  if (!isPaused && !isGameOver && !isLevelComplete) {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];

      s.x += s.vx;
      s.y += s.vy;

      if (s.x < 19 || s.x > 461) {
        s.vx *= -1;
        s.x = Math.max(19, Math.min(461, s.x));
      }

      const hit = bubbles.some(b =>
        Math.hypot(s.x - b.x, s.y - b.y) < 37
      );

      if (hit || s.y < 19) {
        shots.splice(i, 1);
        attachBubble(s);
        updatePowerButtons();
      }

      if (isGameOver || isLevelComplete) {
        shots = [];
        break;
      }
    }

    fallingBubbles.forEach(b => {
      b.y += b.speed;
    });

    fallingBubbles = fallingBubbles.filter(
      b => b.y < canvas.height + 30
    );
  }

  drawGame();
  requestAnimationFrame(animate);
}

// CONTROLS
canvas.addEventListener("pointermove", updateAim);

canvas.addEventListener("pointerdown", event => {
  if (isPaused) return;
  updateAim(event);
  shoot();
});

// RESTART
function restartGame() {
  score = 0;

  shots = [];
  fallingBubbles = [];

  isGameOver = false;
  isLevelComplete = false;
  isPaused = false;
  leaderboardSaved = false;
  activePower = null;

  powerCounts = {
    bomb: 1,
    rainbow: 1,
    lightning: 1
  };

  currentColor = randomColor();
  nextColor = randomColor();

  updateScore();
  updateLevel();

  document.getElementById("pausePopup").hidden = true;
  document.getElementById("pauseButton").textContent = "⏸️ PAUSE";
  document.getElementById("nextLevelButton").hidden = true;

  createBubbles();
  updatePowerButtons();
  drawGame();
}

// INITIAL SETUP
restartGame();
animate();
