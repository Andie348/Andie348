(function () {
  "use strict";

  const video = document.getElementById("video");
  const still = document.getElementById("still");
  const canvas = document.getElementById("sampleCanvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const viewfinder = document.getElementById("viewfinder");
  const crosshair = document.getElementById("crosshair");
  const colorNameEl = document.getElementById("colorName");
  const colorHexEl = document.getElementById("colorHex");
  const colorCategoryEl = document.getElementById("colorCategory");
  const swatchEl = document.getElementById("swatch");
  const permissionEl = document.getElementById("permission");
  const permissionTextEl = document.getElementById("permissionText");
  const loadingEl = document.getElementById("loading");
  const retryBtn = document.getElementById("retryCamera");
  const speakToggle = document.getElementById("speakToggle");
  const speakLabel = document.getElementById("speakLabel");
  const speakNowBtn = document.getElementById("speakNow");
  const liveBtn = document.getElementById("liveBtn");
  const captureBtn = document.getElementById("captureBtn");
  const galleryBtn = document.getElementById("galleryBtn");
  const galleryInput = document.getElementById("galleryInput");
  const hintEl = document.getElementById("hint");

  const SAMPLE = 9;
  const STABLE_MS = 650;
  const STABLE_DELTA = 14;
  const SPEAK_COOLDOWN_MS = 1600;

  let stream = null;
  let speechOn = true;
  let lastSpoken = "";
  let lastSpeakAt = 0;
  let stableName = "";
  let stableSince = 0;
  let currentName = "";
  let rafId = 0;
  let germanVoice = null;
  let mode = "live"; // live | photo
  let lastRgb = { r: 0, g: 0, b: 0 };
  let probeX = 0.5;
  let probeY = 0.5;
  let pointing = false;
  let objectUrl = null;

  function isSecureContextOk() {
    return window.isSecureContext || location.hostname === "localhost" || location.hostname === "127.0.0.1";
  }

  function pickGermanVoice() {
    const voices = window.speechSynthesis ? speechSynthesis.getVoices() : [];
    germanVoice =
      voices.find((v) => /^de(-|_)/i.test(v.lang) && /female|anna|petra|hedda|katrin|samantha/i.test(v.name)) ||
      voices.find((v) => /^de(-|_)/i.test(v.lang)) ||
      null;
  }

  if (window.speechSynthesis) {
    pickGermanVoice();
    speechSynthesis.addEventListener("voiceschanged", pickGermanVoice);
  }

  function speak(name, force) {
    if (!window.speechSynthesis || !name || name === "—") return;
    if (!force && !speechOn) return;
    const now = performance.now();
    if (!force && name === lastSpoken && now - lastSpeakAt < SPEAK_COOLDOWN_MS) return;

    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(name);
    u.lang = "de-DE";
    u.rate = 0.95;
    u.pitch = 1;
    if (germanVoice) u.voice = germanVoice;
    speechSynthesis.speak(u);
    lastSpoken = name;
    lastSpeakAt = now;
  }

  function setSpeechUi() {
    speakToggle.setAttribute("aria-pressed", speechOn ? "true" : "false");
    speakLabel.textContent = speechOn ? "Stimme an" : "Stimme aus";
  }

  function showPermission(message) {
    loadingEl.hidden = true;
    permissionEl.hidden = false;
    permissionTextEl.textContent = message;
  }

  function hideOverlays() {
    loadingEl.hidden = true;
    permissionEl.hidden = true;
  }

  function setModeButtons() {
    liveBtn.setAttribute("aria-pressed", mode === "live" ? "true" : "false");
    captureBtn.setAttribute("aria-pressed", "false");
    galleryBtn.setAttribute("aria-pressed", "false");
  }

  function updateHint() {
    if (mode === "photo") {
      hintEl.textContent = "Mit dem Finger über das Bild fahren – die Farbe unter dem Kreuz wird genannt.";
    } else {
      hintEl.textContent =
        "Ziele mit dem Kreuz auf eine Farbe. Oder Foto aufnehmen / Galerie öffnen und mit dem Finger abtasten.";
    }
  }

  function placeCrosshair(nx, ny) {
    probeX = Math.min(1, Math.max(0, nx));
    probeY = Math.min(1, Math.max(0, ny));
    crosshair.style.left = `${probeX * 100}%`;
    crosshair.style.top = `${probeY * 100}%`;
  }

  function stopCameraTracks() {
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    video.srcObject = null;
  }

  function clearObjectUrl() {
    if (objectUrl) {
      URL.revokeObjectURL(objectUrl);
      objectUrl = null;
    }
  }

  function applyNamedColor(named, speakIfStable) {
    const avg = { r: named._r, g: named._g, b: named._b };
    const changed = colorDistance(avg, lastRgb) > STABLE_DELTA;

    if (changed) {
      lastRgb = avg;
      stableName = named.name;
      stableSince = performance.now();
    } else if (named.name !== currentName && named.name !== stableName) {
      stableName = named.name;
      stableSince = performance.now();
    }

    currentName = named.name;
    colorNameEl.textContent = named.name;
    colorHexEl.textContent = named.hex;
    colorCategoryEl.textContent = named.category;
    swatchEl.style.background = named.hex;
    swatchEl.setAttribute("aria-label", `${named.name}, ${named.hex}. Tippen zum Vorlesen`);

    if (
      speakIfStable &&
      speechOn &&
      stableName === named.name &&
      performance.now() - stableSince >= STABLE_MS &&
      named.name !== lastSpoken
    ) {
      speak(named.name, false);
    }
  }

  function sampleFromElement(el, naturalW, naturalH, fit) {
    if (!naturalW || !naturalH) return null;

    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;

    const scale =
      fit === "contain"
        ? Math.min(rect.width / naturalW, rect.height / naturalH)
        : Math.max(rect.width / naturalW, rect.height / naturalH);
    const dispW = naturalW * scale;
    const dispH = naturalH * scale;
    const offsetX = (rect.width - dispW) / 2;
    const offsetY = (rect.height - dispH) / 2;

    // probeX/Y are fractions of the viewfinder; map into natural image pixels
    const px = probeX * rect.width;
    const py = probeY * rect.height;
    const ix = (px - offsetX) / scale;
    const iy = (py - offsetY) / scale;
    if (ix < 0 || iy < 0 || ix >= naturalW || iy >= naturalH) return null;

    const size = SAMPLE;
    const sx = Math.min(naturalW - size, Math.max(0, Math.floor(ix - size / 2)));
    const sy = Math.min(naturalH - size, Math.max(0, Math.floor(iy - size / 2)));

    canvas.width = size;
    canvas.height = size;
    ctx.drawImage(el, sx, sy, size, size, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);
    return FarbblickColor.averageRgb(data);
  }

  function sampleLive() {
    return sampleFromElement(video, video.videoWidth, video.videoHeight, "cover");
  }

  function samplePhoto() {
    return sampleFromElement(still, still.naturalWidth, still.naturalHeight, "contain");
  }

  function colorDistance(a, b) {
    return Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b);
  }

  function tick() {
    const avg = mode === "photo" ? samplePhoto() : sampleLive();
    if (avg) {
      const named = FarbblickColor.nameColor(avg.r, avg.g, avg.b);
      named._r = avg.r;
      named._g = avg.g;
      named._b = avg.b;
      applyNamedColor(named, mode === "live" || pointing);
    }
    rafId = requestAnimationFrame(tick);
  }

  function startSampling() {
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(tick);
  }

  function stopSampling() {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }

  async function startCamera() {
    mode = "live";
    setModeButtons();
    updateHint();
    placeCrosshair(0.5, 0.5);
    still.hidden = true;
    still.removeAttribute("src");
    clearObjectUrl();
    video.hidden = false;
    loadingEl.hidden = false;
    permissionEl.hidden = true;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showPermission(
        "Dieses Gerät oder dieser Browser unterstützt keinen Kamerazugriff. Bitte Galerie nutzen oder Safari/Chrome verwenden."
      );
      return;
    }

    if (!isSecureContextOk()) {
      showPermission(
        "Die Kamera funktioniert nur über HTTPS (oder localhost). Bitte die Seite sicher öffnen oder ein Bild aus der Galerie laden."
      );
      return;
    }

    stopCameraTracks();

    const attempts = [
      {
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
      },
      { audio: false, video: { facingMode: "environment" } },
      { audio: false, video: true },
    ];

    let lastError = null;
    for (const constraints of attempts) {
      try {
        stream = await navigator.mediaDevices.getUserMedia(constraints);
        break;
      } catch (err) {
        lastError = err;
      }
    }

    if (!stream) {
      const name = lastError && lastError.name;
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        showPermission(
          "Kamerazugriff wurde verweigert. In Safari: aA → Website-Einstellungen → Kamera → Erlauben. Oder ein Bild aus der Galerie laden."
        );
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        showPermission("Keine Kamera gefunden. Bitte ein Bild aus der Galerie laden.");
      } else if (name === "NotReadableError" || name === "TrackStartError") {
        showPermission("Die Kamera wird bereits von einer anderen App verwendet. Andere Apps schließen und erneut versuchen.");
      } else {
        showPermission(
          "Kamera konnte nicht gestartet werden. Seite neu laden oder ein Bild aus der Galerie laden."
        );
      }
      return;
    }

    video.srcObject = stream;
    try {
      await video.play();
    } catch (_) {
      /* muted autoplay */
    }

    hideOverlays();
    startSampling();
  }

  function enterPhotoMode(sourceEl) {
    mode = "photo";
    setModeButtons();
    updateHint();
    placeCrosshair(0.5, 0.5);
    stopSampling();
    stopCameraTracks();
    video.hidden = true;
    still.hidden = false;
    hideOverlays();

    const finish = () => {
      startSampling();
      const avg = samplePhoto();
      if (avg) {
        const named = FarbblickColor.nameColor(avg.r, avg.g, avg.b);
        named._r = avg.r;
        named._g = avg.g;
        named._b = avg.b;
        applyNamedColor(named, true);
        speak(named.name, true);
      }
    };

    if (sourceEl.complete && sourceEl.naturalWidth) {
      finish();
    } else {
      sourceEl.onload = finish;
      sourceEl.onerror = () => {
        showPermission("Das Bild konnte nicht geladen werden. Bitte ein anderes Foto wählen.");
      };
    }
  }

  function captureStill() {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh || video.hidden) {
      // No live frame — open camera then user can tap Foto again, or use gallery
      if (mode !== "live") {
        startCamera().then(() => {
          /* wait for frames */
        });
      }
      return;
    }

    const snap = document.createElement("canvas");
    snap.width = vw;
    snap.height = vh;
    const sctx = snap.getContext("2d");
    sctx.drawImage(video, 0, 0, vw, vh);

    clearObjectUrl();
    objectUrl = snap.toDataURL("image/jpeg", 0.92);
    still.src = objectUrl;
    enterPhotoMode(still);
  }

  function loadGalleryFile(file) {
    if (!file || !file.type.startsWith("image/")) {
      showPermission("Bitte eine Bilddatei aus der Galerie wählen.");
      return;
    }
    clearObjectUrl();
    objectUrl = URL.createObjectURL(file);
    still.src = objectUrl;
    enterPhotoMode(still);
  }

  function pointerToNorm(clientX, clientY) {
    const rect = viewfinder.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: (clientX - rect.left) / rect.width,
      y: (clientY - rect.top) / rect.height,
    };
  }

  function onPointerDown(e) {
    if (mode !== "photo") return;
    if (e.target.closest("button")) return;
    pointing = true;
    viewfinder.setPointerCapture(e.pointerId);
    const p = pointerToNorm(e.clientX, e.clientY);
    if (p) {
      placeCrosshair(p.x, p.y);
      lastSpoken = "";
      stableSince = 0;
    }
    e.preventDefault();
  }

  function onPointerMove(e) {
    if (!pointing || mode !== "photo") return;
    const p = pointerToNorm(e.clientX, e.clientY);
    if (p) placeCrosshair(p.x, p.y);
    e.preventDefault();
  }

  function onPointerUp(e) {
    if (!pointing) return;
    pointing = false;
    try {
      viewfinder.releasePointerCapture(e.pointerId);
    } catch (_) {
      /* already released */
    }
    if (currentName) speak(currentName, true);
  }

  viewfinder.addEventListener("pointerdown", onPointerDown);
  viewfinder.addEventListener("pointermove", onPointerMove);
  viewfinder.addEventListener("pointerup", onPointerUp);
  viewfinder.addEventListener("pointercancel", onPointerUp);

  liveBtn.addEventListener("click", () => {
    startCamera();
  });

  captureBtn.addEventListener("click", () => {
    if (mode === "live" && video.videoWidth) {
      captureStill();
    } else {
      startCamera();
    }
  });

  galleryBtn.addEventListener("click", () => {
    galleryInput.value = "";
    galleryInput.click();
  });

  galleryInput.addEventListener("change", () => {
    const file = galleryInput.files && galleryInput.files[0];
    if (file) loadGalleryFile(file);
  });

  speakToggle.addEventListener("click", () => {
    speechOn = !speechOn;
    setSpeechUi();
    if (!speechOn && window.speechSynthesis) speechSynthesis.cancel();
    if (speechOn && currentName) speak(currentName, true);
  });

  speakNowBtn.addEventListener("click", () => {
    speak(currentName || colorNameEl.textContent, true);
  });

  swatchEl.addEventListener("click", () => {
    speak(currentName || colorNameEl.textContent, true);
  });

  colorNameEl.addEventListener("click", () => {
    speak(currentName || colorNameEl.textContent, true);
  });

  retryBtn.addEventListener("click", () => {
    startCamera();
  });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && window.speechSynthesis) speechSynthesis.cancel();
  });

  setSpeechUi();
  updateHint();
  placeCrosshair(0.5, 0.5);
  startCamera();
})();
