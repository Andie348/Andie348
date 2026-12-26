(function () {
  "use strict";

  const video = document.getElementById("video");
  const still = document.getElementById("still");
  const liveCvd = document.getElementById("liveCvd");
  const liveCvdCtx = liveCvd.getContext("2d", { alpha: false, willReadFrequently: true });
  const originalStill = document.getElementById("originalStill");
  const mediaLayer = document.getElementById("mediaLayer");
  const canvas = document.getElementById("sampleCanvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  const zoomCanvas = document.getElementById("zoomCanvas");
  const zctx = zoomCanvas.getContext("2d", { alpha: false });
  const viewfinder = document.getElementById("viewfinder");
  const crosshair = document.getElementById("crosshair");
  const colorNameEl = document.getElementById("colorName");
  const colorHexEl = document.getElementById("colorHex");
  const colorCategoryEl = document.getElementById("colorCategory");
  const colorNoteEl = document.getElementById("colorNote");
  const colorNoteSep = document.getElementById("colorNoteSep");
  const swatchEl = document.getElementById("swatch");
  const permissionEl = document.getElementById("permission");
  const permissionTextEl = document.getElementById("permissionText");
  const photoEmptyEl = document.getElementById("photoEmpty");
  const photoEmptyGalleryBtn = document.getElementById("photoEmptyGalleryBtn");
  const loadingEl = document.getElementById("loading");
  const processingEl = document.getElementById("processing");
  const retryBtn = document.getElementById("retryCamera");
  const modeLiveBtn = document.getElementById("modeLiveBtn");
  const modePhotoBtn = document.getElementById("modePhotoBtn");
  const primaryActionBtn = document.getElementById("primaryActionBtn");
  const primaryActionIcon = document.getElementById("primaryActionIcon");
  const primaryActionLabel = document.getElementById("primaryActionLabel");
  const galleryBtn = document.getElementById("galleryBtn");
  const galleryInput = document.getElementById("galleryInput");
  const cvdBtn = document.getElementById("cvdBtn");
  const torchBtn = document.getElementById("torchBtn");
  const torchHint = document.getElementById("torchHint");
  const torchHintText = document.getElementById("torchHintText");
  const sheetHint = document.getElementById("sheetHint");
  const sheetHintBtn = document.getElementById("sheetHintBtn");
  const optionsBtn = document.getElementById("optionsBtn");
  const optionsSheet = document.getElementById("optionsSheet");
  const optionsClose = document.getElementById("optionsClose");
  const sketchLabelsToggle = document.getElementById("sketchLabelsToggle");

  const SAMPLE = 11;
  const STABLE_DELTA = 14;
  const LOUPE_ZOOM = 2;
  const MIN_SCALE = 1;
  const MAX_SCALE = 6;
  const SHEET_CHECK_MS = 700;
  const SHEET_CONFIRM = 2;
  // Max quality/FPS: prefer full camera res; soft cap only for extreme 4K+.
  const LIVE_CVD_MAX = 2880;
  const PHOTO_CVD_MAX = 4096;
  const SKETCH_LABELS_KEY = "colorful.sketchLabels";
  const LEGACY_SKETCH_LABELS_KEY = "farbblick.sketchLabels";
  const TORCH_HINT_MS = 4000;

  const ICONS = {
    shutter:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/></svg>',
    camera:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.3-2h5.2l1.3 2h1.6A2.5 2.5 0 0 1 20 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-9Z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    gallery:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-4.5-4.5a1.5 1.5 0 0 0-2.1 0L6 19"/></svg>',
  };

  let stream = null;
  let torchOn = false;
  let torchBusy = false;
  let torchHintTimer = 0;
  let currentName = "";
  let rafId = 0;
  let mode = "live";
  let lastRgb = { r: 0, g: 0, b: 0 };
  let probeX = 0.5;
  let probeY = 0.5;
  let objectUrl = null;
  let originalStillUrl = null;
  let savedStillUrl = null;
  let cvdActive = false;
  let sheetHits = 0;
  let sheetHintVisible = false;
  let sheetTimer = 0;
  let pendingThorough = false;
  let liveCvdRaf = 0;
  let liveCvdBusy = false;
  let liveWork = null;
  let liveSheetCache = false;
  let liveSheetFrame = 0;
  let sketchLabelsEnabled = true;

  let viewScale = 1;
  let viewPanX = 0;
  let viewPanY = 0;

  const pointers = new Map();
  let dragOrigin = null;
  let pinch = null;

  function isSecureContextOk() {
    return window.isSecureContext || location.hostname === "localhost" || location.hostname === "127.0.0.1";
  }

  function hasLiveVideo() {
    return mode === "live" && !!stream && video.videoWidth > 0 && video.videoHeight > 0;
  }

  function hasPhotoLoaded() {
    return !!(savedStillUrl || (!still.hidden && still.naturalWidth > 0));
  }

  function clearZoomCanvas() {
    zctx.fillStyle = "#04091b";
    zctx.fillRect(0, 0, zoomCanvas.width, zoomCanvas.height);
  }

  function showPermission(message) {
    loadingEl.hidden = true;
    photoEmptyEl.hidden = true;
    permissionEl.hidden = false;
    permissionTextEl.textContent = message;
    updateModeUi();
  }

  function hideOverlays() {
    loadingEl.hidden = true;
    permissionEl.hidden = true;
    photoEmptyEl.hidden = true;
    processingEl.hidden = true;
  }

  function showProcessing(show) {
    processingEl.hidden = !show;
  }

  function setSheetHint(visible) {
    sheetHintVisible = visible;
    sheetHint.hidden = !visible;
  }

  function hideSheetHint() {
    sheetHits = 0;
    setSheetHint(false);
  }

  function stopSheetWatch() {
    if (sheetTimer) {
      clearInterval(sheetTimer);
      sheetTimer = 0;
    }
    hideSheetHint();
  }

  function sampleFrameForSheet() {
    if (mode !== "live" || !video.videoWidth || !stream) return null;
    const maxSide = 240;
    const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
    const w = Math.max(1, Math.round(video.videoWidth * scale));
    const h = Math.max(1, Math.round(video.videoHeight * scale));
    const work = document.createElement("canvas");
    work.width = w;
    work.height = h;
    const wctx = work.getContext("2d", { willReadFrequently: true });
    wctx.drawImage(video, 0, 0, w, h);
    return wctx.getImageData(0, 0, w, h);
  }

  function checkWorksheet() {
    if (mode !== "live" || permissionEl.hidden === false || loadingEl.hidden === false) {
      hideSheetHint();
      return;
    }
    const frame = sampleFrameForSheet();
    if (!frame) return;
    const result = FarbblickColor.detectWorksheet(frame);
    if (result.likely) {
      sheetHits += 1;
      if (sheetHits >= SHEET_CONFIRM) setSheetHint(true);
    } else {
      sheetHits = Math.max(0, sheetHits - 1);
      if (sheetHits === 0) setSheetHint(false);
    }
  }

  function startSheetWatch() {
    stopSheetWatch();
    sheetTimer = window.setInterval(checkWorksheet, SHEET_CHECK_MS);
  }

  function updateModeUi() {
    const isLive = mode === "live";
    modeLiveBtn.setAttribute("aria-checked", isLive ? "true" : "false");
    modePhotoBtn.setAttribute("aria-checked", isLive ? "false" : "true");

    if (isLive) {
      const ready = hasLiveVideo();
      primaryActionBtn.dataset.action = "capture";
      primaryActionBtn.disabled = !ready;
      primaryActionIcon.innerHTML = ICONS.shutter;
      primaryActionLabel.textContent = "Foto aufnehmen";
      primaryActionBtn.setAttribute("aria-label", "Foto aufnehmen");
      photoEmptyEl.hidden = true;
      crosshair.hidden = false;
      return;
    }

    const photoReady = hasPhotoLoaded();
    photoEmptyEl.hidden = photoReady;
    crosshair.hidden = !photoReady;
    primaryActionBtn.disabled = false;

    if (photoReady) {
      primaryActionBtn.dataset.action = "new-photo";
      primaryActionIcon.innerHTML = ICONS.camera;
      primaryActionLabel.textContent = "Neues Foto";
      primaryActionBtn.setAttribute("aria-label", "Neues Foto aufnehmen");
    } else {
      primaryActionBtn.dataset.action = "pick-gallery";
      primaryActionIcon.innerHTML = ICONS.gallery;
      primaryActionLabel.textContent = "Bild wählen";
      primaryActionBtn.setAttribute("aria-label", "Bild aus Galerie wählen");
    }
  }

  function placeCrosshair(nx, ny) {
    probeX = Math.min(1, Math.max(0, nx));
    probeY = Math.min(1, Math.max(0, ny));
    crosshair.style.left = `${probeX * 100}%`;
    crosshair.style.top = `${probeY * 100}%`;
  }

  function resetViewTransform() {
    viewScale = 1;
    viewPanX = 0;
    viewPanY = 0;
    applyMediaTransform();
  }

  function clampPan() {
    const rect = viewfinder.getBoundingClientRect();
    const w = rect.width;
    const h = rect.height;
    if (!w || !h) return;
    const maxX = w * (viewScale - 1);
    const maxY = h * (viewScale - 1);
    viewPanX = Math.min(0, Math.max(-maxX, viewPanX));
    viewPanY = Math.min(0, Math.max(-maxY, viewPanY));
  }

  function applyMediaTransform() {
    clampPan();
    mediaLayer.style.transform = `translate(${viewPanX}px, ${viewPanY}px) scale(${viewScale})`;
  }

  function setTorchUi(on) {
    torchOn = !!on;
    torchBtn.setAttribute("aria-pressed", torchOn ? "true" : "false");
    torchBtn.textContent = torchOn ? "Licht an" : "Licht";
    torchBtn.setAttribute("aria-label", torchOn ? "Licht ausschalten" : "Licht einschalten");
  }

  function hideTorchHint() {
    if (torchHintTimer) {
      clearTimeout(torchHintTimer);
      torchHintTimer = 0;
    }
    torchHint.hidden = true;
  }

  function showTorchHint(message) {
    hideTorchHint();
    torchHintText.textContent = message;
    torchHint.hidden = false;
    torchHintTimer = window.setTimeout(() => {
      torchHintTimer = 0;
      torchHint.hidden = true;
    }, TORCH_HINT_MS);
  }

  function getActiveVideoTrack() {
    if (!stream) return null;
    const tracks = stream.getVideoTracks();
    for (let i = 0; i < tracks.length; i += 1) {
      if (tracks[i].readyState === "live") return tracks[i];
    }
    return tracks[0] || null;
  }

  function trackSupportsTorch(track) {
    if (!track || track.readyState !== "live") return false;
    if (typeof track.getCapabilities !== "function") return false;
    try {
      const caps = track.getCapabilities();
      return !!(caps && caps.torch);
    } catch (_) {
      return false;
    }
  }

  async function toggleTorch() {
    if (torchBusy) return;
    if (mode !== "live") {
      setTorchUi(false);
      showTorchHint("Licht ist nur im Live-Modus verfügbar.");
      return;
    }

    const track = getActiveVideoTrack();
    if (!track || track.readyState !== "live") {
      setTorchUi(false);
      if (!permissionEl.hidden) {
        showTorchHint("Kamera zuerst freigeben, um das Licht zu nutzen.");
      } else if (!loadingEl.hidden) {
        showTorchHint("Kamera startet noch – bitte kurz warten.");
      } else {
        showTorchHint("Licht ist auf diesem Gerät nicht verfügbar.");
      }
      return;
    }

    if (!trackSupportsTorch(track)) {
      setTorchUi(false);
      showTorchHint("Licht ist auf diesem Gerät nicht verfügbar.");
      return;
    }

    const next = !torchOn;
    torchBusy = true;
    try {
      await track.applyConstraints({ advanced: [{ torch: next }] });
      if (mode !== "live" || getActiveVideoTrack() !== track || track.readyState !== "live") {
        setTorchUi(false);
        return;
      }
      setTorchUi(next);
      hideTorchHint();
    } catch (_) {
      setTorchUi(false);
      showTorchHint("Licht ist auf diesem Gerät nicht verfügbar.");
    } finally {
      torchBusy = false;
    }
  }

  function stopCameraTracks() {
    if (stream) {
      const wasOn = torchOn;
      stream.getTracks().forEach((t) => {
        if (wasOn && t.kind === "video" && t.readyState === "live" && typeof t.applyConstraints === "function") {
          try {
            Promise.resolve(t.applyConstraints({ advanced: [{ torch: false }] })).catch(() => {});
          } catch (_) {
            /* ignore */
          }
        }
        t.stop();
      });
      stream = null;
    }
    setTorchUi(false);
    video.srcObject = null;
  }

  function clearObjectUrl() {
    if (
      objectUrl &&
      objectUrl !== originalStillUrl &&
      objectUrl !== savedStillUrl &&
      objectUrl.startsWith("blob:")
    ) {
      URL.revokeObjectURL(objectUrl);
    }
    objectUrl = null;
  }

  function setSavedStillUrl(nextUrl) {
    if (
      savedStillUrl &&
      savedStillUrl !== nextUrl &&
      savedStillUrl !== objectUrl &&
      savedStillUrl !== originalStillUrl &&
      savedStillUrl.startsWith("blob:")
    ) {
      URL.revokeObjectURL(savedStillUrl);
    }
    savedStillUrl = nextUrl || null;
  }

  function setCvdUi(active) {
    cvdActive = active;
    cvdBtn.setAttribute("aria-pressed", active ? "true" : "false");
    cvdBtn.textContent = active ? "Original" : "Sehhilfe";
    cvdBtn.setAttribute(
      "aria-label",
      active ? "Originalansicht ohne Sehhilfe" : "Sehhilfe ein- oder ausschalten"
    );
    colorNoteEl.hidden = !active;
    colorNoteSep.hidden = !active;
  }

  function readSketchLabelsPref() {
    try {
      const raw = localStorage.getItem(SKETCH_LABELS_KEY);
      if (raw !== null) return raw === "1" || raw === "true";
      const legacy = localStorage.getItem(LEGACY_SKETCH_LABELS_KEY);
      if (legacy !== null) return legacy === "1" || legacy === "true";
      return true;
    } catch (_) {
      return true;
    }
  }

  function writeSketchLabelsPref(on) {
    try {
      localStorage.setItem(SKETCH_LABELS_KEY, on ? "1" : "0");
    } catch (_) {
      /* private mode */
    }
  }

  function setSketchLabelsUi(on) {
    sketchLabelsEnabled = !!on;
    sketchLabelsToggle.setAttribute("aria-checked", sketchLabelsEnabled ? "true" : "false");
    sketchLabelsToggle.textContent = sketchLabelsEnabled ? "An" : "Aus";
  }

  function openOptions() {
    optionsSheet.hidden = false;
    optionsBtn.setAttribute("aria-expanded", "true");
  }

  function closeOptions() {
    optionsSheet.hidden = true;
    optionsBtn.setAttribute("aria-expanded", "false");
  }

  function ensureLiveWork(w, h) {
    if (!liveWork || liveWork.width !== w || liveWork.height !== h) {
      liveWork = document.createElement("canvas");
      liveWork.width = w;
      liveWork.height = h;
    }
    return liveWork;
  }

  function stopLiveCvd() {
    if (liveCvdRaf) {
      cancelAnimationFrame(liveCvdRaf);
      liveCvdRaf = 0;
    }
    liveCvdBusy = false;
    liveSheetCache = false;
    liveSheetFrame = 0;
    liveCvd.hidden = true;
    liveCvd.width = 0;
    liveCvd.height = 0;
    if (mode === "live" && stream) video.hidden = false;
  }

  function processLiveCvdFrame() {
    if (liveCvdBusy || !cvdActive || mode !== "live" || !video.videoWidth || video.readyState < 2) {
      return;
    }
    liveCvdBusy = true;
    try {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      const scale = Math.min(1, LIVE_CVD_MAX / Math.max(vw, vh));
      const w = Math.max(1, Math.round(vw * scale));
      const h = Math.max(1, Math.round(vh * scale));
      const work = ensureLiveWork(w, h);
      const wctx = work.getContext("2d", { willReadFrequently: true, alpha: false });
      // Avoid smoothing when 1:1; high quality only when we must scale down.
      wctx.imageSmoothingEnabled = scale < 1;
      if (scale < 1 && "imageSmoothingQuality" in wctx) wctx.imageSmoothingQuality = "high";
      wctx.drawImage(video, 0, 0, w, h);
      const imageData = wctx.getImageData(0, 0, w, h);

      let wantLabels = false;
      if (sketchLabelsEnabled) {
        liveSheetFrame += 1;
        // Worksheet detect is cheaper than remapping; refresh every 4th frame.
        if (liveSheetFrame === 1 || liveSheetFrame % 4 === 0) {
          liveSheetCache = FarbblickColor.detectWorksheet(imageData).likely;
        }
        wantLabels = liveSheetCache;
      }

      FarbblickColor.remapForRedGreen(imageData, { labels: wantLabels });
      wctx.putImageData(imageData, 0, 0);

      if (liveCvd.width !== w || liveCvd.height !== h) {
        liveCvd.width = w;
        liveCvd.height = h;
      }
      // Same-size blit; CSS scales the canvas — keep smoothing on for clean upscale.
      liveCvdCtx.imageSmoothingEnabled = true;
      if ("imageSmoothingQuality" in liveCvdCtx) liveCvdCtx.imageSmoothingQuality = "high";
      liveCvdCtx.drawImage(work, 0, 0);
      liveCvd.hidden = false;
      video.hidden = true;
    } catch (_) {
      /* drop frame on transient decode errors */
    } finally {
      liveCvdBusy = false;
    }
  }

  function liveCvdLoop() {
    liveCvdRaf = 0;
    if (!cvdActive || mode !== "live") return;
    processLiveCvdFrame();
    liveCvdRaf = requestAnimationFrame(liveCvdLoop);
  }

  function startLiveCvd() {
    stopLiveCvd();
    if (mode !== "live" || !video.videoWidth) return;
    hideSheetHint();
    setCvdUi(true);
    liveSheetFrame = 0;
    processLiveCvdFrame();
    liveCvdRaf = requestAnimationFrame(liveCvdLoop);
  }

  function resetCvdState() {
    stopLiveCvd();
    if (
      originalStillUrl &&
      originalStillUrl.startsWith("blob:") &&
      originalStillUrl !== objectUrl &&
      originalStillUrl !== savedStillUrl
    ) {
      URL.revokeObjectURL(originalStillUrl);
    }
    originalStillUrl = null;
    originalStill.removeAttribute("src");
    setCvdUi(false);
  }

  function drawSourceToCanvas(el, w, h, maxSide) {
    const work = document.createElement("canvas");
    const limit = maxSide || PHOTO_CVD_MAX;
    const scale = Math.min(1, limit / Math.max(w, h));
    work.width = Math.max(1, Math.round(w * scale));
    work.height = Math.max(1, Math.round(h * scale));
    const wctx = work.getContext("2d", { willReadFrequently: true });
    wctx.imageSmoothingEnabled = scale < 1;
    if (scale < 1 && "imageSmoothingQuality" in wctx) wctx.imageSmoothingQuality = "high";
    wctx.drawImage(el, 0, 0, work.width, work.height);
    return work;
  }

  function applyCvdRemapFromElement(el, w, h, thorough) {
    if (!w || !h) return false;
    const useThorough = thorough !== false;
    showProcessing(true);
    hideSheetHint();

    // Yield so the processing overlay can paint before heavy pixel work.
    requestAnimationFrame(() => {
      const work = drawSourceToCanvas(el, w, h, PHOTO_CVD_MAX);
      const wctx = work.getContext("2d", { willReadFrequently: true });

      if (!originalStillUrl) {
        originalStillUrl = work.toDataURL("image/jpeg", 0.96);
      }
      originalStill.src = originalStillUrl;

      const imageData = wctx.getImageData(0, 0, work.width, work.height);
      const sheet = sketchLabelsEnabled ? FarbblickColor.detectWorksheet(imageData) : { likely: false };
      const labelOpts = {
        labels: sketchLabelsEnabled && (useThorough || sheet.likely),
      };
      if (useThorough) {
        FarbblickColor.remapThorough(imageData, labelOpts);
      } else {
        FarbblickColor.remapForRedGreen(imageData, labelOpts);
      }
      wctx.putImageData(imageData, 0, 0);

      clearObjectUrl();
      objectUrl = work.toDataURL("image/jpeg", 0.96);
      still.src = objectUrl;
      setCvdUi(true);
      enterPhotoMode(still);
      showProcessing(false);
    });
    return true;
  }

  function runCvdRemap() {
    // Live: toggle continuous remapping without leaving camera mode.
    if (mode === "live") {
      if (cvdActive) {
        stopLiveCvd();
        setCvdUi(false);
        return;
      }
      if (!video.videoWidth || !stream) {
        showPermission("Kamera ist noch nicht bereit. Bitte warten oder erneut versuchen.");
        return;
      }
      startLiveCvd();
      return;
    }

    if (cvdActive && originalStillUrl) {
      clearObjectUrl();
      still.src = originalStillUrl;
      originalStill.removeAttribute("src");
      setCvdUi(false);
      enterPhotoMode(still);
      return;
    }

    if (mode === "photo" && still.naturalWidth && !still.hidden) {
      applyCvdRemapFromElement(still, still.naturalWidth, still.naturalHeight, true);
      return;
    }

    showTorchHint("Bitte zuerst ein Foto aufnehmen oder ein Bild aus der Galerie laden.");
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

  function activeDisplaySource() {
    if (mode === "photo") {
      return {
        el: still,
        naturalW: still.naturalWidth,
        naturalH: still.naturalHeight,
        fit: "contain",
      };
    }
    if (cvdActive && !liveCvd.hidden && liveCvd.width) {
      return {
        el: liveCvd,
        naturalW: liveCvd.width,
        naturalH: liveCvd.height,
        fit: "cover",
      };
    }
    return {
      el: video,
      naturalW: video.videoWidth,
      naturalH: video.videoHeight,
      fit: "cover",
    };
  }

  function namingSource() {
    // Always name from the unremapped source so Originalfarbe stays truthful.
    if (cvdActive && mode === "photo" && originalStill.naturalWidth) {
      return {
        el: originalStill,
        naturalW: originalStill.naturalWidth,
        naturalH: originalStill.naturalHeight,
        fit: "contain",
      };
    }
    if (cvdActive && mode === "live" && video.videoWidth) {
      return {
        el: video,
        naturalW: video.videoWidth,
        naturalH: video.videoHeight,
        fit: "cover",
      };
    }
    return activeDisplaySource();
  }

  function viewfinderSize() {
    const rect = viewfinder.getBoundingClientRect();
    return { w: rect.width, h: rect.height, rect };
  }

  /** Map probe (viewfinder fraction) through pan/zoom + object-fit into image pixels. */
  function probeToImage(naturalW, naturalH, fit) {
    const { w: W, h: H } = viewfinderSize();
    if (!W || !H || !naturalW || !naturalH) return null;

    const lx = (probeX * W - viewPanX) / viewScale;
    const ly = (probeY * H - viewPanY) / viewScale;

    const scale =
      fit === "contain" ? Math.min(W / naturalW, H / naturalH) : Math.max(W / naturalW, H / naturalH);
    const dispW = naturalW * scale;
    const dispH = naturalH * scale;
    const offsetX = (W - dispW) / 2;
    const offsetY = (H - dispH) / 2;

    const ix = (lx - offsetX) / scale;
    const iy = (ly - offsetY) / scale;
    if (ix < 0 || iy < 0 || ix >= naturalW || iy >= naturalH) return null;
    return { ix, iy, layoutScale: scale };
  }

  function sampleFromSource(src) {
    const pt = probeToImage(src.naturalW, src.naturalH, src.fit);
    if (!pt) return null;

    const size = SAMPLE;
    const sx = Math.min(src.naturalW - size, Math.max(0, Math.floor(pt.ix - size / 2)));
    const sy = Math.min(src.naturalH - size, Math.max(0, Math.floor(pt.iy - size / 2)));

    canvas.width = size;
    canvas.height = size;
    ctx.drawImage(src.el, sx, sy, size, size, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);
    // Prefer ink / chromatic marks under the crosshair over paper + AA gray.
    return FarbblickColor.sampleMeaningfulRgb(data);
  }

  function updateZoomLoupe() {
    const src = activeDisplaySource();
    const pt = probeToImage(src.naturalW, src.naturalH, src.fit);
    if (!pt) return;

    const loupeCss = crosshair.offsetWidth || 88;
    const srcDisp = loupeCss / LOUPE_ZOOM;
    const srcPx = Math.max(4, srcDisp / (pt.layoutScale * viewScale));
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
    const avg = sampleFromSource(namingSource());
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
    resetCvdState();
    resetViewTransform();
    placeCrosshair(0.5, 0.5);
    pendingThorough = false;
    stopSheetWatch();
    hideTorchHint();
    still.hidden = true;
    still.removeAttribute("src");
    clearObjectUrl();
    liveCvd.hidden = true;
    video.hidden = false;
    loadingEl.hidden = false;
    permissionEl.hidden = true;
    photoEmptyEl.hidden = true;
    processingEl.hidden = true;
    clearZoomCanvas();
    updateModeUi();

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

    // If user switched to photo mode while getUserMedia was resolving, stop tracks cleanly.
    if (mode !== "live") {
      stopCameraTracks();
      return;
    }

    video.srcObject = stream;
    const activeTrack = getActiveVideoTrack();
    if (activeTrack) {
      activeTrack.addEventListener("ended", () => {
        if (!getActiveVideoTrack() || getActiveVideoTrack() === activeTrack) {
          setTorchUi(false);
          updateModeUi();
        }
      });
    }
    try {
      await video.play();
    } catch (_) {
      /* muted autoplay */
    }

    hideOverlays();
    updateModeUi();
    startSampling();
    startSheetWatch();
  }

  function enterEmptyPhotoMode() {
    mode = "photo";
    resetCvdState();
    resetViewTransform();
    placeCrosshair(0.5, 0.5);
    stopSampling();
    stopSheetWatch();
    hideTorchHint();
    stopCameraTracks();
    video.hidden = true;
    liveCvd.hidden = true;
    still.hidden = true;
    still.removeAttribute("src");
    clearObjectUrl();
    hideOverlays();
    clearZoomCanvas();
    updateModeUi();
  }

  function enterPhotoMode(sourceEl) {
    mode = "photo";
    resetViewTransform();
    placeCrosshair(0.5, 0.5);
    stopSampling();
    stopSheetWatch();
    hideTorchHint();
    stopLiveCvd();
    stopCameraTracks();
    video.hidden = true;
    liveCvd.hidden = true;
    still.hidden = false;
    hideOverlays();
    updateModeUi();

    const finish = () => {
      updateModeUi();
      if (pendingThorough) {
        pendingThorough = false;
        applyCvdRemapFromElement(still, still.naturalWidth, still.naturalHeight, true);
        return;
      }
      startSampling();
      const avg = sampleFromSource(namingSource());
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
        pendingThorough = false;
        setSavedStillUrl(null);
        enterEmptyPhotoMode();
        showTorchHint("Das Bild konnte nicht geladen werden. Bitte ein anderes Foto wählen.");
      };
    }
  }

  function captureStill(opts) {
    const wantThorough = !!(opts && opts.thorough);
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (mode !== "live" || !stream || !vw || !vh) {
      return;
    }

    const wasCvdActive = cvdActive;
    hideSheetHint();
    const snap = document.createElement("canvas");
    snap.width = vw;
    snap.height = vh;
    snap.getContext("2d").drawImage(video, 0, 0, vw, vh);

    resetCvdState();
    clearObjectUrl();
    const dataUrl = snap.toDataURL("image/jpeg", 0.96);
    setSavedStillUrl(dataUrl);
    objectUrl = dataUrl;
    still.src = objectUrl;
    pendingThorough = wantThorough || wasCvdActive || pendingThorough;
    enterPhotoMode(still);
  }

  function openGalleryPicker() {
    galleryInput.value = "";
    galleryInput.click();
  }

  function loadGalleryFile(file) {
    if (!file || !file.type.startsWith("image/")) {
      showTorchHint("Bitte eine Bilddatei aus der Galerie wählen.");
      return;
    }
    hideSheetHint();
    resetCvdState();
    clearObjectUrl();
    const nextUrl = URL.createObjectURL(file);
    setSavedStillUrl(nextUrl);
    objectUrl = nextUrl;
    still.src = objectUrl;
    enterPhotoMode(still);
  }

  function switchToLiveMode() {
    if (mode === "live" && stream && getActiveVideoTrack()) return;
    startCamera();
  }

  function switchToPhotoMode() {
    if (mode === "photo") return;
    if (savedStillUrl) {
      hideSheetHint();
      resetCvdState();
      clearObjectUrl();
      objectUrl = savedStillUrl;
      still.src = objectUrl;
      enterPhotoMode(still);
      return;
    }
    if (hasLiveVideo()) {
      captureStill({ thorough: sheetHintVisible });
      return;
    }
    enterEmptyPhotoMode();
  }

  function pointerToNorm(clientX, clientY) {
    const rect = viewfinder.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return {
      x: (clientX - rect.left) / rect.width,
      y: (clientY - rect.top) / rect.height,
    };
  }

  function pointerDistance(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    return Math.hypot(dx, dy);
  }

  function pointerMid(a, b) {
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }

  function beginPinch() {
    const pts = [...pointers.values()];
    if (pts.length < 2) return;
    const dist = pointerDistance(pts[0], pts[1]);
    const mid = pointerMid(pts[0], pts[1]);
    const vf = viewfinder.getBoundingClientRect();
    pinch = {
      startDist: Math.max(1, dist),
      startScale: viewScale,
      startPanX: viewPanX,
      startPanY: viewPanY,
      startMidX: mid.x - vf.left,
      startMidY: mid.y - vf.top,
    };
    dragOrigin = null;
  }

  function updatePinch() {
    if (!pinch || pointers.size < 2) return;
    const pts = [...pointers.values()];
    const dist = Math.max(1, pointerDistance(pts[0], pts[1]));
    const mid = pointerMid(pts[0], pts[1]);
    const vf = viewfinder.getBoundingClientRect();
    const midX = mid.x - vf.left;
    const midY = mid.y - vf.top;

    const nextScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, pinch.startScale * (dist / pinch.startDist)));
    const contentX = (pinch.startMidX - pinch.startPanX) / pinch.startScale;
    const contentY = (pinch.startMidY - pinch.startPanY) / pinch.startScale;

    viewScale = nextScale;
    viewPanX = midX - contentX * nextScale;
    viewPanY = midY - contentY * nextScale;
    applyMediaTransform();
  }

  function onPointerDown(e) {
    if (e.target.closest("button, .top-chrome, .bottom-chrome, .options-sheet, .permission, .photo-empty")) return;
    if (crosshair.hidden) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      viewfinder.setPointerCapture(e.pointerId);
    } catch (_) {
      /* ignore */
    }

    if (pointers.size >= 2) {
      beginPinch();
    } else {
      const p = pointerToNorm(e.clientX, e.clientY);
      if (p) dragOrigin = { x: p.x, y: p.y, probeX, probeY };
    }
    e.preventDefault();
  }

  function onPointerMove(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.size >= 2) {
      if (!pinch) beginPinch();
      updatePinch();
    } else if (dragOrigin && pointers.size === 1) {
      const p = pointerToNorm(e.clientX, e.clientY);
      if (p) {
        placeCrosshair(dragOrigin.probeX + (p.x - dragOrigin.x), dragOrigin.probeY + (p.y - dragOrigin.y));
      }
    }
    e.preventDefault();
  }

  function onPointerUp(e) {
    pointers.delete(e.pointerId);
    try {
      viewfinder.releasePointerCapture(e.pointerId);
    } catch (_) {
      /* ignore */
    }

    if (pointers.size < 2) pinch = null;
    if (pointers.size === 1) {
      const remaining = [...pointers.entries()][0];
      const p = pointerToNorm(remaining[1].x, remaining[1].y);
      if (p) dragOrigin = { x: p.x, y: p.y, probeX, probeY };
    }
    if (pointers.size === 0) dragOrigin = null;
  }

  video.addEventListener("loadedmetadata", updateModeUi);
  video.addEventListener("playing", updateModeUi);

  viewfinder.addEventListener("pointerdown", onPointerDown);
  viewfinder.addEventListener("pointermove", onPointerMove);
  viewfinder.addEventListener("pointerup", onPointerUp);
  viewfinder.addEventListener("pointercancel", onPointerUp);

  modeLiveBtn.addEventListener("click", () => {
    switchToLiveMode();
  });

  modePhotoBtn.addEventListener("click", () => {
    switchToPhotoMode();
  });

  primaryActionBtn.addEventListener("click", () => {
    const action = primaryActionBtn.dataset.action;
    if (action === "capture") {
      if (hasLiveVideo()) {
        captureStill({ thorough: sheetHintVisible });
      }
      return;
    }
    if (action === "pick-gallery") {
      openGalleryPicker();
      return;
    }
    // "new-photo": return to live camera to capture a fresh still.
    startCamera();
  });

  galleryBtn.addEventListener("click", () => {
    openGalleryPicker();
  });

  photoEmptyGalleryBtn.addEventListener("click", () => {
    openGalleryPicker();
  });

  galleryInput.addEventListener("change", () => {
    const file = galleryInput.files && galleryInput.files[0];
    if (file) loadGalleryFile(file);
  });

  cvdBtn.addEventListener("click", () => {
    runCvdRemap();
  });

  torchBtn.addEventListener("click", () => {
    toggleTorch();
  });

  sheetHintBtn.addEventListener("click", () => {
    if (hasLiveVideo()) {
      captureStill({ thorough: true });
    }
  });

  retryBtn.addEventListener("click", () => {
    startCamera();
  });

  optionsBtn.addEventListener("click", () => {
    if (optionsSheet.hidden) openOptions();
    else closeOptions();
  });

  optionsClose.addEventListener("click", () => {
    closeOptions();
  });

  optionsSheet.addEventListener("click", (e) => {
    if (e.target === optionsSheet) closeOptions();
  });

  sketchLabelsToggle.addEventListener("click", () => {
    const next = !sketchLabelsEnabled;
    setSketchLabelsUi(next);
    writeSketchLabelsPref(next);
    // Live picks up on next frame; photo re-runs from the unremapped original.
    if (cvdActive && mode === "photo" && originalStill.naturalWidth) {
      applyCvdRemapFromElement(
        originalStill,
        originalStill.naturalWidth,
        originalStill.naturalHeight,
        true
      );
    }
  });

  setSketchLabelsUi(readSketchLabelsPref());
  clearZoomCanvas();
  placeCrosshair(0.5, 0.5);
  applyMediaTransform();
  updateModeUi();
  startCamera();
})();
