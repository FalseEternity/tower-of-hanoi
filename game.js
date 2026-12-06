const pegs = { A: [3, 2, 1], B: [], C: [] };
const roles = { A: "Source", B: "Spare", C: "Target" };
const board = document.getElementById("board");
const feedback = document.getElementById("feedback");
let moveCount = 0;
let totalMoves = 0;
const completedPuzzles = [];
let countedThisPuzzle = false;
const undoStack = [];
function peek(disks) {
  return disks[disks.length - 1];
}
function buildSolution(count) {
  const steps = [];

  function moveTower(n, from, spare, to) {
    if (n === 0) return;

    moveTower(n - 1, from, to, spare);
    steps.push({ disk: n, from: from, to: to });
    moveTower(n - 1, spare, from, to);
  }

  moveTower(count, "A", "B", "C");
  return steps;
}
function moveDisks(from, to){
  const source = pegs[from];
  const target = pegs[to];

  if(from === to || source.length ===0)return false;

  if(target.length > 0 && peek(source) > peek(target)){
    return false;
    }

  const disk = source.pop();
  target.push(disk);
  return true;
}
function inspectPeg(name) {
  const disks = pegs[name];
  const topDisk = peek(disks);
  feedback.textContent = disks.length === 0
    ? "Peg " + name + " is empty."
    : "Disk " + topDisk + " is on top of peg " + name + ".";
  const selected = board.querySelector('[aria-pressed="true"]');

  if (selected) {
    const from = selected.dataset.name;

    if (from === name) {
      feedback.textContent = "Selection cancelled.";
    } else if (moveDisks(from, name)) {
      const targetRack = board.querySelector(`[data-name="${name}"] .rack`);
      moveCount++;
      totalMoves++;
      document.getElementById("move-count").textContent = moveCount;
      const disk = selected.querySelector(".rack").lastElementChild;
      const start = disk.getBoundingClientRect();
      disk.getAnimations().forEach(animation => animation.cancel());
      targetRack.append(disk);

      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const end = disk.getBoundingClientRect();
        disk.animate([
          { transform: `translate(${start.left - end.left}px, ${start.top - end.top}px)` },
          { transform: "translate(0, 0)" }
        ], { duration: 260, easing: "ease-out" });
      }
      feedback.textContent = `Moved from ${from} to ${name}.`;
      updateHint();
      const entry = document.createElement("li");
      entry.textContent = `Move ${moveCount}: Disk ${peek(pegs[name])} from Peg ${from} to Peg ${name}.`;      document.getElementById("move-history").append(entry);
            undoStack.push({ from: from, to: name, entry: entry });
      if (pegs.C.length === diskCount) {
              if (!countedThisPuzzle) {
                completedPuzzles.push(diskCount);
                countedThisPuzzle = true;
              }
        feedback.textContent = `Puzzle solved! Your moves: ${moveCount}. Minimum: ${minimumMoves}.`;
                document.getElementById("victory-result").textContent =
                  `Your moves: ${moveCount}. Minimum: ${minimumMoves}.`;
                document.getElementById("puzzle-victory").showModal();
        for (const button of board.children) {
          button.disabled = true;
        }
      }
    } else {
            const entry = document.createElement("li");
            entry.textContent = `Blocked: disk ${peek(pegs[from])} on ${from} cannot go on disk ${topDisk} on ${name}.`;
            document.getElementById("move-history").append(entry);
            feedback.textContent = entry.textContent;
      return;
    }

    selected.setAttribute("aria-pressed", "false");
    return;
  }

  if (disks.length === 0) return;
  for (const peg of board.children) {
    peg.setAttribute("aria-pressed", String(peg.dataset.name === name));
  }
}

function drawPeg(name) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "peg";
  button.dataset.name = name;
  button.setAttribute("aria-label", "Peg " + name + ", " + roles[name]);
  button.setAttribute("aria-pressed", "false");
  button.addEventListener("click", () => inspectPeg(name));

  const rack = document.createElement("span");
  rack.className = "rack";
  for (const size of pegs[name]) {
    const disk = document.createElement("span");
    disk.className = "disk disk-" + size;
    disk.textContent = String(size);
    rack.append(disk);
  }

  const label = document.createElement("span");
  label.className = "peg-name";
  label.textContent = "Peg " + name;
  const role = document.createElement("span");
  role.className = "peg-role";
  role.textContent = roles[name];
  button.append(rack, label, role);
  board.append(button);
}

const difficulty = document.getElementById("difficulty");
let diskCount;
let minimumMoves;
difficulty.addEventListener("change", restartPuzzle);
const nextStep = document.getElementById("next-step");
const stepText = document.getElementById("step-text");
let lessonSteps = [];
let stepIndex = 0;

const prevStep = document.getElementById("prev-step");

const playbackButton = document.getElementById("playback");
let playbackTimer = null;

function pauseLesson() {
  clearInterval(playbackTimer);
  playbackTimer = null;
  playbackButton.textContent = "Autoplay";
}

playbackButton.addEventListener("click", () => {
  if (playbackTimer !== null) {
    pauseLesson();
    return;
  }

  playbackButton.textContent = "Pause";
  playbackTimer = setInterval(() => {
    stepIndex++;
    showStep();
  }, 1500);
});

function showStep() {
  prevStep.disabled = stepIndex === 0;
  nextStep.disabled = stepIndex === lessonSteps.length;
  playbackButton.disabled = nextStep.disabled;
  if (nextStep.disabled) pauseLesson();

  if (stepIndex === 0) {
     stepText.textContent =
       "From the starting position, move the smaller stack aside, move the largest disk once, then move the smaller stack onto it. " +
       "Each extra disk therefore doubles the previous minimum and adds one move. " +
       "Starting with 0 disks, the minimum moves are 0, 1, 3, 7, 15, 31. " +
       "Each is one less than a power of two, so n disks need 2ⁿ − 1 moves.";
    return;
  }

  const step = lessonSteps[stepIndex - 1];
  stepText.textContent = `Step ${stepIndex}/${lessonSteps.length}: Pop disk ${step.disk} from peg ${step.from}, then push it onto peg ${step.to}.`;
    if (step.disk === diskCount) {
      stepText.textContent +=
        ` The first recursive call moved the top ${diskCount - 1} disks from A to B. ` +
        `The next moves that smaller tower from B to C using A as the spare.`;
    }
}

nextStep.addEventListener("click", () => {
  stepIndex++;
  showStep();
});

prevStep.addEventListener("click", () => {
  stepIndex--;
  showStep();
});

function restartPuzzle() {
  countedThisPuzzle = false;
diskCount = Number(difficulty.value);
lessonSteps = buildSolution(diskCount);
stepIndex = 0;
pauseLesson();
showStep();
minimumMoves = 2 ** diskCount - 1;
document.getElementById("minimum-moves").textContent = minimumMoves;
  pegs.A = [];
    for (let disk = diskCount; disk >= 1; disk--) {
  pegs.A.push(disk);
  }
  pegs.B = [];
  pegs.C = [];
  undoStack.length = 0;

  moveCount = 0;
  document.getElementById("move-count").textContent = moveCount;
  document.getElementById("move-history").replaceChildren();
  feedback.textContent = "Choose a source peg to begin.";

  board.replaceChildren();
  for (const name of Object.keys(pegs)) {
    drawPeg(name);
  }
  updateHint();
}
function undoMove() {
  const last = peek(undoStack);
  if (!last) {
    feedback.textContent = "No moves to undo.";
    return;
  }

  if (!moveDisks(last.to, last.from)) return;

  undoStack.pop();
  moveCount = undoStack.length;
  document.getElementById("move-count").textContent = moveCount;
    last.entry.remove();

  board.replaceChildren();
  for (const name of Object.keys(pegs)) {
    drawPeg(name);
  }
  feedback.textContent = `Undo: disk moved back to Peg ${last.from}.`;
  updateHint();
}

const hintButton = document.getElementById("hint");
const hintPanel = document.getElementById("hint-panel");
const hintText = hintPanel.querySelector(".hint-bubble");
const restartButton = document.getElementById("restart");
const undoButton = document.getElementById("undo");
let hintsUsed = 0;

function findHint(disk, target) {
  if (disk === 0) return null;

  const names = Object.keys(pegs);
  const from = names.find(name => pegs[name].includes(disk));

  if (from === target) return findHint(disk - 1, target);

  const spare = names.find(name => name !== from && name !== target);
  const smallerMove = findHint(disk - 1, spare);
  if (smallerMove) return smallerMove;

  return { disk, from, to: target };
}

function updateHint() {
  if (hintPanel.hidden) return;
  const move = findHint(diskCount, "C");
  hintText.textContent = move
    ? `Hint: move disk ${move.disk} from ${move.from} to ${move.to}.`
    : "Puzzle solved! All disks are on peg C.";
}

function updatePuzzleActions() {
  restartButton.disabled = controls.disabled;
  undoButton.disabled = controls.disabled;
  hintButton.disabled = controls.disabled && hintPanel.hidden;
}

hintButton.addEventListener("click", () => {
  hintPanel.hidden = !hintPanel.hidden;
  hintButton.setAttribute("aria-expanded", String(!hintPanel.hidden));
  hintButton.textContent = hintPanel.hidden ? "Hint" : "Hide Hint";
  if (!hintPanel.hidden && pegs.C.length < diskCount) hintsUsed++;
  updateHint();
  updatePuzzleActions();
});

undoButton.addEventListener("click", undoMove);
restartButton.addEventListener("click", restartPuzzle);
restartPuzzle();

const startButton = document.getElementById("start-challenge");
const controls = document.getElementById("challenge-controls");
const timeLeft = document.getElementById("time-left");
const warnFive = document.getElementById("warn-five");
const warnOne = document.getElementById("warn-one");

const fiveMinuteSound = new Audio("./audio/five-minutes.mp3");
const oneMinuteSound = new Audio("./audio/one-minute.mp3");

const bgmAudio = document.getElementById("bgm-audio");
const bgmToggle = document.getElementById("bgm-toggle");
const bgmState = document.getElementById("bgm-state");
const bgmMessage = document.getElementById("bgm-message");
bgmAudio.volume = 0.3;

function updateBgmSwitch() {
  bgmToggle.setAttribute("aria-checked", String(!bgmAudio.paused));
  bgmState.textContent = bgmAudio.paused ? "Off" : "On";
}

bgmAudio.addEventListener("play", updateBgmSwitch);
bgmAudio.addEventListener("pause", updateBgmSwitch);
bgmToggle.addEventListener("click", async () => {
  bgmMessage.textContent = "";
  if (!bgmAudio.paused) {
    bgmAudio.pause();
    return;
  }

  try {
    if (bgmAudio.error) bgmAudio.load();
    await bgmAudio.play();
  } catch (error) {
    if (error.name === "AbortError") return;
    bgmAudio.pause();
    updateBgmSwitch();
    bgmMessage.textContent = "Music could not play. Try switching BGM on again.";
  }
});

function updateWarning(label, sound, show) {
  if (show && label.hidden) {
    sound.play().catch(error => console.warn("Warning sound:", error));
  }
  label.hidden = !show;
}

startButton.addEventListener("click", () => {
  startButton.disabled = true;
  controls.disabled = false;
  updatePuzzleActions();

  const endTime = Date.now() + 20 * 60 * 1000;

  const clockId = setInterval(() => {
    const seconds = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
    const mm = String(Math.floor(seconds / 60)).padStart(2, "0");
    const ss = String(seconds % 60).padStart(2, "0");
    timeLeft.textContent = `${mm}:${ss}`;
    updateWarning(warnFive, fiveMinuteSound, seconds > 60 && seconds <= 300);
    updateWarning(warnOne, oneMinuteSound, seconds > 0 && seconds <= 60);

    if (seconds === 0) {
      clearInterval(clockId);
      bgmAudio.pause();
      bgmToggle.disabled = true;
      pauseLesson();
      controls.disabled = true;
      updatePuzzleActions();
      difficulty.disabled = true;
      feedback.textContent = "Time's up!";
            const clearedLevels = [3, 4, 5].filter(count => completedPuzzles.includes(count));
            document.getElementById("summary-puzzles").textContent = completedPuzzles.length;
            document.getElementById("summary-levels").textContent = clearedLevels.join(", ") || "None";
      document.getElementById("summary-moves").textContent = totalMoves;
      document.getElementById("summary-hints").textContent = hintsUsed;
      document.getElementById("puzzle-victory").close();
      document.getElementById("challenge-summary").showModal();
    }
  }, 250);
});
