(function () {
  "use strict";

  const video = document.getElementById("video");
  const still = document.getElementById("still");
  const canvas = document.getElementById("sampleCanvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const zoomCanvas = document.getElementById("zoomCanvas");
  const zctx = zoomCanvas.getContext("2d", { alpha: false });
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
  const liveBtn = document.getElementById("liveBtn");
  const captureBtn = document.getElementById("captureBtn");
  const galleryBtn = document.getElementById("galleryBtn");
  const galleryInput = document.getElementById("galleryInput");
  const cvdBtn = document.getElementById("cvdBtn");

  const SAMPLE = 9;
  const STABLE_DELTA = 14;
  const ZOOM = 2;

  let stream = null;
  let currentName = "";
  let rafId = 0;
  let mode = "live"; // live | photo
  let lastRgb = { r: 0, g: 0, b: 0 };
  let probeX = 0.5;
  let probeY = 0.5;
  let pointing = false;
  let dragOrigin = null;
  let objectUrl = null;
  let originalStillUrl = null;
  let cvdActive = false;

  function isSecureContextOk() {
    return window.isSecureContext || location.hostname === "localhost" || location.hostname === "127.0.0.1";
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
    if (objectUrl && objectUrl !== originalStillUrl && objectUrl.startsWith("blob:")) {
      URL.revokeObjectURL(objectUrl);
    }
    objectUrl = null;
  }

  function setCvdUi(active) {
    cvdActive = active;
    cvdBtn.setAttribute("aria-pressed", active ? "true" : "false");
    cvdBtn.textContent = active ? "Original zeigen" : "Rot-Grün-sicher";
  }

  function resetCvdState() {
    if (originalStillUrl && originalStillUrl.startsWith("blob:") && originalStillUrl !== objectUrl) {
      URL.revokeObjectURL(originalStillUrl);
    }
    originalStillUrl = null;
    setCvdUi(false);
  }

  function drawSourceToCanvas(el, w, h) {
    const work = document.createElement("canvas");
    const maxSide = 1600;
    const scale = Math.min(1, maxSide / Math.max(w, h));
    work.width = Math.max(1, Math.round(w * scale));
    work.height = Math.max(1, Math.round(h * scale));
    const wctx = work.getContext("2d", { willReadFrequently: true });
    wctx.drawImage(el, 0, 0, work.width, work.height);
    return work;
  }

  function applyCvdRemapFromElement(el, w, h) {
    if (!w || !h) return false;
    const work = drawSourceToCanvas(el, w, h);
    const wctx = work.getContext("2d", { willReadFrequently: true });

    if (!originalStillUrl) {
      originalStillUrl = work.toDataURL("image/jpeg", 0.92);
    }

    const imageData = wctx.getImageData(0, 0, work.width, work.height);
    FarbblickColor.remapForRedGreen(imageData);
    wctx.putImageData(imageData, 0, 0);

    clearObjectUrl();
    objectUrl = work.toDataURL("image/jpeg", 0.92);
    still.src = objectUrl;
    setCvdUi(true);
    enterPhotoMode(still);
    return true;
  }

  function runCvdRemap() {
    if (cvdActive && originalStillUrl) {
      clearObjectUrl();
      still.src = originalStillUrl;
      setCvdUi(false);
      enterPhotoMode(still);
      return;
    }

    if (mode === "photo" && still.naturalWidth) {
      applyCvdRemapFromElement(still, still.naturalWidth, still.naturalHeight);
      return;
    }

    if (mode === "live" && video.videoWidth) {
      applyCvdRemapFromElement(video, video.videoWidth, video.videoHeight);
      return;
    }

    showPermission("Bitte zuerst ein Foto aufnehmen oder ein Bild aus der Galerie laden.");
  }

  function applyNamedColor(named) {
    const avg = { r: named._r, g: named._g, b: named._b };
    lastRgb = avg;
    currentName = named.name;
    colorNameEl.textContent = named.name;
    colorHexEl.textContent = named.hex;
    colorCategoryEl.textContent = named.category;
    swatchEl.style.background = named.hex;
    swatchEl.setAttribute("aria-label", `${named.name}, ${named.hex}`);
  }

  function activeSource() {
    if (mode === "photo") {
      return {
        el: still,
        naturalW: still.naturalWidth,
        naturalH: still.naturalHeight,
        fit: "contain",
      };
    }
    return {
      el: video,
      naturalW: video.videoWidth,
      naturalH: video.videoHeight,
      fit: "cover",
    };
  }

  function mapLayout(el, naturalW, naturalH, fit) {
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height || !naturalW || !naturalH) return null;
    const scale =
      fit === "contain"
        ? Math.min(rect.width / naturalW, rect.height / naturalH)
        : Math.max(rect.width / naturalW, rect.height / naturalH);
    const dispW = naturalW * scale;
    const dispH = naturalH * scale;
    const offsetX = (rect.width - dispW) / 2;
    const offsetY = (rect.height - dispH) / 2;
    return { rect, scale, offsetX, offsetY };
  }

  function probeToImage(layout, naturalW, naturalH) {
    const px = probeX * layout.rect.width;
    const py = probeY * layout.rect.height;
    const ix = (px - layout.offsetX) / layout.scale;
    const iy = (py - layout.offsetY) / layout.scale;
    if (ix < 0 || iy < 0 || ix >= naturalW || iy >= naturalH) return null;
    return { ix, iy };
  }

  function sampleFromElement(el, naturalW, naturalH, fit) {
    const layout = mapLayout(el, naturalW, naturalH, fit);
    if (!layout) return null;
    const pt = probeToImage(layout, naturalW, naturalH);
    if (!pt) return null;

    const size = SAMPLE;
    const sx = Math.min(naturalW - size, Math.max(0, Math.floor(pt.ix - size / 2)));
    const sy = Math.min(naturalH - size, Math.max(0, Math.floor(pt.iy - size / 2)));

    canvas.width = size;
    canvas.height = size;
    ctx.drawImage(el, sx, sy, size, size, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);
    return FarbblickColor.averageRgb(data);
  }

  function updateZoomLoupe() {
    const src = activeSource();
    const layout = mapLayout(src.el, src.naturalW, src.naturalH, src.fit);
    if (!layout) return;
    const pt = probeToImage(layout, src.naturalW, src.naturalH);
    if (!pt) return;

    const loupeCss = crosshair.offsetWidth || 88;
    // 2× zoom: source patch is half the loupe footprint on screen
    const srcDisp = loupeCss / ZOOM;
    const srcPx = Math.max(4, srcDisp / layout.scale);
    const half = srcPx / 2;
    let sx = pt.ix - half;
    let sy = pt.iy - half;
    sx = Math.min(src.naturalW - srcPx, Math.max(0, sx));
    sy = Math.min(src.naturalH - srcPx, Math.max(0, sy));

    const Z = zoomCanvas.width;
    zctx.imageSmoothingEnabled = true;
    zctx.drawImage(src.el, sx, sy, srcPx, srcPx, 0, 0, Z, Z);
  }

  function colorDistance(a, b) {
    return Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b);
  }

  function tick() {
    const src = activeSource();
    const avg = sampleFromElement(src.el, src.naturalW, src.naturalH, src.fit);
    if (avg) {
      const named = FarbblickColor.nameColor(avg.r, avg.g, avg.b);
      named._r = avg.r;
      named._g = avg.g;
      named._b = avg.b;
      if (colorDistance(avg, lastRgb) > STABLE_DELTA || named.name !== currentName) {
        applyNamedColor(named);
      }
    }
    updateZoomLoupe();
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
    resetCvdState();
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
    placeCrosshair(0.5, 0.5);
    stopSampling();
    stopCameraTracks();
    video.hidden = true;
    still.hidden = false;
    hideOverlays();

    const finish = () => {
      startSampling();
      const avg = sampleFromElement(still, still.naturalWidth, still.naturalHeight, "contain");
      if (avg) {
        const named = FarbblickColor.nameColor(avg.r, avg.g, avg.b);
        named._r = avg.r;
        named._g = avg.g;
        named._b = avg.b;
        applyNamedColor(named);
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
      if (mode !== "live") {
        startCamera();
      }
      return;
    }

    const snap = document.createElement("canvas");
    snap.width = vw;
    snap.height = vh;
    const sctx = snap.getContext("2d");
    sctx.drawImage(video, 0, 0, vw, vh);

    resetCvdState();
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
    resetCvdState();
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
    if (e.target.closest("button")) return;
    pointing = true;
    viewfinder.setPointerCapture(e.pointerId);
    const p = pointerToNorm(e.clientX, e.clientY);
    // Keep cursor where it is; only remember drag origin for relative moves
    if (p) dragOrigin = { x: p.x, y: p.y, probeX, probeY };
    e.preventDefault();
  }

  function onPointerMove(e) {
    if (!pointing || !dragOrigin) return;
    const p = pointerToNorm(e.clientX, e.clientY);
    if (!p) return;
    placeCrosshair(dragOrigin.probeX + (p.x - dragOrigin.x), dragOrigin.probeY + (p.y - dragOrigin.y));
    e.preventDefault();
  }

  function onPointerUp(e) {
    if (!pointing) return;
    pointing = false;
    dragOrigin = null;
    try {
      viewfinder.releasePointerCapture(e.pointerId);
    } catch (_) {
      /* already released */
    }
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

  cvdBtn.addEventListener("click", () => {
    runCvdRemap();
  });

  retryBtn.addEventListener("click", () => {
    startCamera();
  });

  placeCrosshair(0.5, 0.5);
  startCamera();
})();
