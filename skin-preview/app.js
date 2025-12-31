/* global skinview3d */

const $ = (s) => document.querySelector(s);

const dropzone = $("#dropzone");
const fileInput = $("#fileInput");
const urlInput = $("#urlInput");
const userInput = $("#userInput");

const statusText = $("#statusText");

const autoRotateToggle = $("#autoRotateToggle");
const autoRotateLabel = $("#autoRotateLabel");

const btnLoadUrl = $("#btnLoadUrl");
const btnLoadUser = $("#btnLoadUser");
const btnReset = $("#btnReset");
const btnScreenshot = $("#btnScreenshot");
const btnDownloadSkin = $("#btnDownloadSkin");

const canvas = $("#skinCanvas");
const canvasWrap = $("#canvasWrap");

let lastSkin = { type: null, file: null, url: null, username: null };

// ====== defaults (reset de verdade)
const DEFAULTS = {
  zoom: 0.85,        // ajusta tamanho inicial (não “na cabeça”)
  panX: 0.25,        // um pouco mais à direita (igual vc queria)
  autoRotate: true,
  autoRotateSpeed: 1.2
};

let panX = DEFAULTS.panX;

// ===== status
function setStatus(msg) {
  statusText.textContent = msg;
}

// ===== download helper
function downloadBlob(blob, filename) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

async function downloadCurrentSkin() {
  try {
    if (lastSkin.type === "file" && lastSkin.file) {
      downloadBlob(lastSkin.file, lastSkin.file.name || "skin.png");
      setStatus("Skin baixada.");
      return;
    }
    if ((lastSkin.type === "url" || lastSkin.type === "username") && lastSkin.url) {
      const res = await fetch(lastSkin.url, { mode: "cors" });
      if (!res.ok) throw new Error("Fetch falhou");
      const blob = await res.blob();
      downloadBlob(blob, "skin.png");
      setStatus("Skin baixada.");
      return;
    }
    setStatus("Nenhuma skin para baixar.");
  } catch (e) {
    console.error(e);
    setStatus("Não consegui baixar (CORS). Use arquivo local.");
  }
}

// ===== viewer (preserveDrawingBuffer para screenshot)
const viewer = new skinview3d.SkinViewer({
  canvas,
  width: 640,
  height: 640,
  rendererOptions: { preserveDrawingBuffer: true }
});

// Steve fixo
viewer.playerObject.skin.model = "default";

// controles: queremos scroll zoom, mas pan/rotate do viewer DESLIGADOS
// pq você quer só mover esq/dir via nossa lógica
viewer.controls.enableZoom = true;
viewer.controls.enablePan = false;
viewer.controls.enableRotate = false;

// auto rotate (mantém)
viewer.autoRotate = DEFAULTS.autoRotate;
viewer.autoRotateSpeed = DEFAULTS.autoRotateSpeed;

// zoom padrão
viewer.zoom = DEFAULTS.zoom;

// aplica pan só no eixo X
function applyPanX() {
  if (viewer.playerObject) viewer.playerObject.position.x = panX;
}

// ===== sizing
function resizeViewer() {
  const r = canvasWrap.getBoundingClientRect();
  viewer.setSize(Math.floor(r.width), Math.floor(r.height));
}
window.addEventListener("resize", resizeViewer);

// ===== load
async function loadSkinFromFile(file) {
  if (!file) return;
  if (file.type !== "image/png") return setStatus("Envie um PNG.");

  setStatus("Carregando arquivo...");
  const url = URL.createObjectURL(file);

  try {
    await viewer.loadSkin(url);
    lastSkin = { type: "file", file, url: null, username: null };
    viewer.playerObject.skin.model = "default";
    resetViewOnly(); // aplica defaults de visão ao carregar
    setStatus(`Carregado: ${file.name}`);
  } catch (e) {
    console.error(e);
    setStatus("Falha ao carregar a skin (arquivo inválido?).");
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }
}

async function loadSkinFromUrl(url) {
  const clean = (url || "").trim();
  if (!clean) return;

  setStatus("Carregando por URL...");
  try {
    await viewer.loadSkin(clean);
    lastSkin = { type: "url", file: null, url: clean, username: null };
    viewer.playerObject.skin.model = "default";
    resetViewOnly();
    setStatus("Carregado via URL.");
  } catch (e) {
    console.error(e);
    setStatus("Falha ao carregar por URL (CORS ou link inválido).");
  }
}

async function loadSkinFromUsername(username) {
  const nick = (username || "").trim();
  if (!nick) return;
  const url = `https://minotar.net/skin/${encodeURIComponent(nick)}`;
  await loadSkinFromUrl(url);
  lastSkin.username = nick;
}

// ===== drop/input
dropzone.addEventListener("dragover", (e) => { e.preventDefault(); dropzone.classList.add("drag"); });
dropzone.addEventListener("dragleave", () => dropzone.classList.remove("drag"));
dropzone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropzone.classList.remove("drag");
  loadSkinFromFile(e.dataTransfer.files?.[0]);
});
dropzone.addEventListener("click", () => fileInput.click());
dropzone.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") fileInput.click();
});
fileInput.addEventListener("change", () => loadSkinFromFile(fileInput.files?.[0]));

btnLoadUrl.addEventListener("click", () => loadSkinFromUrl(urlInput.value));
urlInput.addEventListener("keydown", (e) => { if (e.key === "Enter") loadSkinFromUrl(urlInput.value); });

btnLoadUser.addEventListener("click", () => loadSkinFromUsername(userInput.value));
userInput.addEventListener("keydown", (e) => { if (e.key === "Enter") loadSkinFromUsername(userInput.value); });

// ===== auto rotate toggle
autoRotateToggle.addEventListener("change", () => {
  viewer.autoRotate = autoRotateToggle.checked;
  autoRotateLabel.textContent = autoRotateToggle.checked ? "Ligado" : "Desligado";
});

// ===== mouse drag (somente esq/dir)
let dragging = false;
let lastX = 0;

// rotação manual no eixo Y
let manualRotationY = 0;
const rotationSpeed = 0.005;

canvas.addEventListener("pointerdown", (e) => {
  if (e.button !== 0) return; // apenas botão esquerdo
  dragging = true;
  lastX = e.clientX;
  canvas.setPointerCapture(e.pointerId);
});

canvas.addEventListener("pointermove", (e) => {
  if (!dragging) return;

  const dx = e.clientX - lastX;
  lastX = e.clientX;

  manualRotationY += dx * rotationSpeed;

  if (viewer.playerObject) {
    viewer.playerObject.rotation.y = manualRotationY;
  }
});

canvas.addEventListener("pointerup", (e) => {
  dragging = false;
  try { canvas.releasePointerCapture(e.pointerId); } catch {}
});


// ===== reset (volta tudo pro padrão)
function resetViewOnly() {
  viewer.zoom = DEFAULTS.zoom;
  panX = DEFAULTS.panX;
  applyPanX();

  function resetViewOnly() {
  viewer.zoom = DEFAULTS.zoom;

  manualRotationY = 0;
  if (viewer.playerObject) {
    viewer.playerObject.rotation.set(0, 0, 0);
  }

  viewer.autoRotate = DEFAULTS.autoRotate;
  viewer.autoRotateSpeed = DEFAULTS.autoRotateSpeed;

  autoRotateToggle.checked = DEFAULTS.autoRotate;
  autoRotateLabel.textContent = DEFAULTS.autoRotate ? "Ligado" : "Desligado";
}

}

btnReset.addEventListener("click", () => {
  // reset “settings” e visão (Steve padrão)
  viewer.playerObject.skin.model = "default";
  resetViewOnly();
  setStatus("Reset feito.");
});

btnScreenshot.addEventListener("click", () => {
  try {
    viewer.render();
    const a = document.createElement("a");
    a.download = "skin-screenshot.png";
    a.href = canvas.toDataURL("image/png");
    a.click();
    setStatus("Screenshot salvo.");
  } catch (e) {
    console.error(e);
    setStatus("Não consegui salvar screenshot (CORS/Canvas bloqueado).");
  }
});

btnDownloadSkin.addEventListener("click", downloadCurrentSkin);

// ===== init
resizeViewer();
resetViewOnly();
setStatus("Ready.");
