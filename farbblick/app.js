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
  const topChrome = document.getElementById("topChrome");
  const bottomChrome = document.getElementById("bottomChrome");
  const crosshair = document.getElementById("crosshair");
  const readoutCopyBtn = document.getElementById("readoutCopyBtn");
  const copyBadge = document.getElementById("copyBadge");
  const speakBtn = document.getElementById("speakBtn");
  const srAnnounce = document.getElementById("srAnnounce");
  const appVersionEl = document.getElementById("appVersion");
  const colorNameEl = document.getElementById("colorName");
  const colorHexEl = document.getElementById("colorHex");
  const colorCategoryEl = document.getElementById("colorCategory");
  const colorNoteEl = document.getElementById("colorNote");
  const colorWbEl = document.getElementById("colorWbNote");
  const swatchEl = document.getElementById("swatch");
  const permissionEl = document.getElementById("permission");
  const permissionTextEl = document.getElementById("permissionText");
  const photoEmptyEl = document.getElementById("photoEmpty");
  const photoEmptyGalleryBtn = document.getElementById("photoEmptyGalleryBtn");
  const loadingEl = document.getElementById("loading");
  const processingEl = document.getElementById("processing");
  const retryBtn = document.getElementById("retryCamera");
  const modeLiveStatus = document.getElementById("modeLiveStatus");
  const modePhotoStatus = document.getElementById("modePhotoStatus");
  const primaryActionBtn = document.getElementById("primaryActionBtn");
  const primaryActionIcon = document.getElementById("primaryActionIcon");
  const primaryActionLabel = document.getElementById("primaryActionLabel");
  const actionBar = document.getElementById("actionBar");
  const galleryBtn = document.getElementById("galleryBtn");
  const galleryInput = document.getElementById("galleryInput");
  const cvdBtn = document.getElementById("cvdBtn");
  const shareBtn = document.getElementById("shareBtn");
  const torchBtn = document.getElementById("torchBtn");
  const torchHint = document.getElementById("torchHint");
  const torchHintText = document.getElementById("torchHintText");
  const sheetHint = document.getElementById("sheetHint");
  const sheetHintBtn = document.getElementById("sheetHintBtn");
  const sheetHintClose = document.getElementById("sheetHintClose");
  const wbBtn = document.getElementById("wbBtn");
  const wbBtnLabel = document.getElementById("wbBtnLabel");
  const zoomResetBtn = document.getElementById("zoomResetBtn");
  const zoomResetScale = document.getElementById("zoomResetScale");
  const optionsBtn = document.getElementById("optionsBtn");
  const optionsSheet = document.getElementById("optionsSheet");
  const optionsClose = document.getElementById("optionsClose");
  const sketchLabelsToggle = document.getElementById("sketchLabelsToggle");
  const voiceToggle = document.getElementById("voiceToggle");
  const voiceHint = document.getElementById("voiceHint");
  const smartColorToggle = document.getElementById("smartColorToggle");
  const optionsWbBtn = document.getElementById("optionsWbBtn");
  const optionsWbHint = document.getElementById("optionsWbHint");


  if (appVersionEl && typeof COLORFUL_CACHE_NAME === "string") {
    appVersionEl.textContent = COLORFUL_CACHE_NAME.replace(/^colorful-/, "");
  }

  const SAMPLE = 1;
  const SMART_PATCH_MIN = 25;
  const SMART_PATCH_MAX = 81;
  const STABLE_DELTA = 14;
  const LOUPE_ZOOM = 2;
  const MIN_SCALE = 1;
  const MAX_SCALE = 6;
  const DOUBLE_TAP_ZOOM = 2.5;
  const SHEET_CHECK_MS = 700;
  const SHEET_CONFIRM = 2;
  // Balanced live preview resolution + frame pacing to keep iPhones cool;
  // full still photos still run up to 4096 px off the main thread in a worker.
  const LIVE_CVD_MAX = 1080;
  const LIVE_CVD_INTERVAL_MS = 75;
  const PHOTO_CVD_MAX = 4096;
  const SKETCH_LABELS_KEY = "colorful.sketchLabels";
  const LEGACY_SKETCH_LABELS_KEY = "farbblick.sketchLabels";
  const VOICE_KEY = "colorful.voiceEnabled";
  const SMART_COLOR_KEY = "colorful.smartColor";
  const TORCH_HINT_MS = 3500;
  const COPY_BADGE_MS = 1800;
  const SPEECH_DEBOUNCE_MS = 480;
  const SR_DEBOUNCE_MS = 1200;
  const TAP_MAX_MS = 300;
  const TAP_MAX_MOVE_PX = 10;
  const DOUBLE_TAP_MS = 320;
  const DOUBLE_TAP_DIST_PX = 32;

  const ICONS = {
    shutter:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4" fill="currentColor" stroke="none"/></svg>',
    camera:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6l1.3-2h5.2l1.3 2h1.6A2.5 2.5 0 0 1 20 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5v-9Z"/><circle cx="12" cy="13" r="3.5"/></svg>',
    gallery:
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-4.5-4.5a1.5 1.5 0 0 0-2.1 0L6 19"/></svg>',
  };

  const speechSupported =
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof window.SpeechSynthesisUtterance === "function";

  let stream = null;
  let torchOn = false;
  let torchBusy = false;
  let torchHintTimer = 0;
  let copyBadgeTimer = 0;
  let currentName = "";
  let currentHex = "";
  let rafId = 0;
  let mode = "live";
  let lastRgb = { r: 0, g: 0, b: 0 };
  let probeX = 0.5;
  let probeY = 0.5;
  let objectUrl = null;
  let originalStillUrl = null;
  let originalStillBlob = null;
  let remappedStillUrl = null;
  let remappedStillBlob = null;
  let remappedLabelsKey = null;
  let remappedPreload = null;
  let savedStillUrl = null;
  let stillFit = "contain";
  let heldStill = false;
  let cameraStartId = 0;
  let stillLoadId = 0;
  let cvdActive = false;
  let sheetHits = 0;
  let sheetHintVisible = false;
  let sheetHintDismissed = false;
  let sheetTimer = 0;
  let pendingThorough = false;
  let liveCvdRaf = 0;
  let liveCvdBusy = false;
  let liveCvdLastMs = 0;
  let liveWork = null;
  let liveSheetCache = false;
  let liveSheetFrame = 0;
  let sketchLabelsEnabled = true;
  let voiceEnabled = false;
  let smartColorEnabled = false;
  let speechTimer = 0;
  let lastSpokenName = "";
  let srTimer = 0;
  let lastSrName = "";
  let whiteBalance = null;
  let optionsOpen = false;
  let needsCameraRestart = false;
  let resumeLiveCvdOnVisible = false;

  let cvdWorker = null;
  let cvdWorkerBroken = false;
  let cvdJobId = 0;
  const cvdPendingJobs = new Map();

  let viewScale = 1;
  let viewPanX = 0;
  let viewPanY = 0;

  const pointers = new Map();
  let dragOrigin = null;
  let pinch = null;
  let tapCandidate = null;
  let lastShortTap = null;

  function isSecureContextOk() {
    return window.isSecureContext || location.hostname === "localhost" || location.hostname === "127.0.0.1";
  }

  function isIosWebKit() {
    const ua = navigator.userAgent || "";
    const isIosDevice =
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    return isIosDevice && /AppleWebKit/i.test(ua);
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

  function announceSr(text) {
    if (!text) return;
    srAnnounce.textContent = "";
    requestAnimationFrame(() => {
      srAnnounce.textContent = text;
    });
  }

  function scheduleSrColorName(name) {
    if (srTimer) {
      clearTimeout(srTimer);
      srTimer = 0;
    }
    if (!name || name === "—" || name === lastSrName) return;
    srTimer = window.setTimeout(() => {
      srTimer = 0;
      if (optionsOpen || document.hidden) return;
      if (currentName === name && name !== lastSrName) {
        lastSrName = name;
        announceSr(name);
      }
    }, SR_DEBOUNCE_MS);
  }

  function showPermission(message) {
    releaseHeldStill();
    loadingEl.hidden = true;
    photoEmptyEl.hidden = true;
    permissionEl.hidden = false;
    permissionTextEl.textContent = message;
    updateModeUi();
    updateTorchAvailability();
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
    clampCrosshairIntoBounds();
  }

  function hideSheetHint() {
    sheetHits = 0;
    setSheetHint(false);
  }

  function pauseSheetWatch() {
    if (sheetTimer) {
      clearInterval(sheetTimer);
      sheetTimer = 0;
    }
  }

  function stopSheetWatch() {
    pauseSheetWatch();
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
    if (
      mode !== "live" ||
      optionsOpen ||
      document.hidden ||
      cvdActive ||
      sheetHintDismissed ||
      permissionEl.hidden === false ||
      loadingEl.hidden === false
    ) {
      if (cvdActive || sheetHintDismissed || mode !== "live") hideSheetHint();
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
    pauseSheetWatch();
    if (mode !== "live" || optionsOpen || document.hidden || sheetHintDismissed || cvdActive) return;
    sheetTimer = window.setInterval(checkWorksheet, SHEET_CHECK_MS);
  }

  function updateShareUi() {
    const canShow = mode === "photo" && hasPhotoLoaded();
    shareBtn.hidden = !canShow;
    actionBar.classList.toggle("has-share", canShow);
    shareBtn.setAttribute(
      "aria-label",
      cvdActive ? "Sehhilfe-Foto teilen oder sichern" : "Foto teilen oder sichern"
    );
  }

  function updateZoomUi() {
    const show = mode === "photo" && hasPhotoLoaded() && viewScale > 1.02;
    zoomResetBtn.hidden = !show;
    if (show) {
      zoomResetScale.textContent = `${viewScale.toFixed(1).replace(".", ",")}×`;
    }
  }

  function updateModeUi() {
    const isLive = mode === "live";
    modeLiveStatus.setAttribute("data-active", isLive ? "true" : "false");
    modePhotoStatus.setAttribute("data-active", isLive ? "false" : "true");

    if (isLive) {
      const ready = hasLiveVideo();
      primaryActionBtn.dataset.action = "capture";
      primaryActionBtn.disabled = !ready;
      primaryActionIcon.innerHTML = ICONS.shutter;
      primaryActionLabel.textContent = "Foto aufnehmen";
      primaryActionBtn.setAttribute("aria-label", "Live, Foto aufnehmen");
      photoEmptyEl.hidden = true;
      crosshair.hidden = false;
      updateShareUi();
      updateZoomUi();
      updateTorchAvailability();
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
      primaryActionBtn.setAttribute("aria-label", "Foto, neues Foto aufnehmen");
    } else {
      primaryActionBtn.dataset.action = "pick-gallery";
      primaryActionIcon.innerHTML = ICONS.gallery;
      primaryActionLabel.textContent = "Bild wählen";
      primaryActionBtn.setAttribute("aria-label", "Foto, Bild aus Galerie wählen");
    }
    updateShareUi();
    updateZoomUi();
    updateTorchAvailability();
  }

  function getCrosshairBounds() {
    const vf = viewfinder.getBoundingClientRect();
    if (!vf.width || !vf.height) {
      return { minX: 0.1, maxX: 0.9, minY: 0.16, maxY: 0.62 };
    }
    const topRect = topChrome.getBoundingClientRect();
    const bottomRect = bottomChrome.getBoundingClientRect();
    const halfW = (crosshair.offsetWidth || 84) / 2;
    const halfH = (crosshair.offsetHeight || 84) / 2;
    const pad = 6;

    const minPxX = Math.min(vf.width / 2, halfW + pad);
    const maxPxX = Math.max(vf.width / 2, vf.width - halfW - pad);
    const topLimit = Math.max(0, topRect.bottom - vf.top) + halfH + pad;
    const bottomLimit = Math.min(vf.height, bottomRect.top - vf.top) - halfH - pad;

    const minPxY = topLimit <= bottomLimit ? topLimit : vf.height * 0.36;
    const maxPxY = topLimit <= bottomLimit ? bottomLimit : vf.height * 0.52;

    return {
      minX: minPxX / vf.width,
      maxX: maxPxX / vf.width,
      minY: minPxY / vf.height,
      maxY: maxPxY / vf.height,
    };
  }

  function placeCrosshair(nx, ny) {
    const b = getCrosshairBounds();
    probeX = Math.min(b.maxX, Math.max(b.minX, nx));
    probeY = Math.min(b.maxY, Math.max(b.minY, ny));
    crosshair.style.left = `${probeX * 100}%`;
    crosshair.style.top = `${probeY * 100}%`;
  }

  function clampCrosshairIntoBounds() {
    placeCrosshair(probeX, probeY);
  }

  function centerCrosshair() {
    const b = getCrosshairBounds();
    placeCrosshair(0.5, (b.minY + b.maxY) / 2);
  }

  function resetViewTransform() {
    viewScale = 1;
    viewPanX = 0;
    viewPanY = 0;
    applyMediaTransform();
    updateZoomUi();
  }

  function zoomAtClientPoint(targetScale, clientX, clientY) {
    const rect = viewfinder.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nextScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, targetScale));
    const localX = clientX - rect.left;
    const localY = clientY - rect.top;
    const contentX = (localX - viewPanX) / viewScale;
    const contentY = (localY - viewPanY) / viewScale;
    viewScale = nextScale;
    viewPanX = localX - contentX * nextScale;
    viewPanY = localY - contentY * nextScale;
    applyMediaTransform();
    updateZoomUi();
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
    if (!torchBtn.disabled) {
      torchBtn.setAttribute("aria-label", torchOn ? "Licht ausschalten" : "Licht einschalten");
    }
  }

  function hideTorchHint() {
    if (torchHintTimer) {
      clearTimeout(torchHintTimer);
      torchHintTimer = 0;
    }
    torchHint.hidden = true;
    clampCrosshairIntoBounds();
  }

  function showTorchHint(message) {
    hideTorchHint();
    torchHintText.textContent = message;
    torchHint.hidden = false;
    clampCrosshairIntoBounds();
    torchHintTimer = window.setTimeout(() => {
      torchHintTimer = 0;
      torchHint.hidden = true;
      clampCrosshairIntoBounds();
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

  function updateTorchAvailability() {
    if (mode !== "live") {
      torchBtn.disabled = true;
      torchBtn.dataset.unavailable = "photo";
      setTorchUi(false);
      torchBtn.title = "Licht ist nur im Live-Modus verfügbar";
      torchBtn.setAttribute("aria-label", "Licht (im Foto-Modus nicht verfügbar)");
      return;
    }

    const track = getActiveVideoTrack();
    const supported = trackSupportsTorch(track);

    if (supported) {
      torchBtn.disabled = false;
      delete torchBtn.dataset.unavailable;
      torchBtn.title = "Kamera-Licht ein- oder ausschalten";
      torchBtn.setAttribute("aria-label", torchOn ? "Licht ausschalten" : "Licht einschalten");
      return;
    }

    torchBtn.disabled = true;
    setTorchUi(false);
    if (isIosWebKit()) {
      torchBtn.dataset.unavailable = "ios-webkit";
      torchBtn.title = "Taschenlampe wird in iOS-Browsern (WebKit) nicht unterstützt";
      torchBtn.setAttribute("aria-label", "Licht (im iPhone-Browser nicht verfügbar)");
    } else if (track && track.readyState === "live") {
      torchBtn.dataset.unavailable = "unsupported";
      torchBtn.title = "Licht ist auf diesem Gerät nicht verfügbar";
      torchBtn.setAttribute("aria-label", "Licht (auf diesem Gerät nicht verfügbar)");
    } else {
      torchBtn.dataset.unavailable = "camera";
      torchBtn.title = "Licht erst verfügbar, sobald die Kamera aktiv ist";
      torchBtn.setAttribute("aria-label", "Licht (nicht verfügbar)");
    }
  }

  async function toggleTorch() {
    if (torchBusy || torchBtn.disabled) return;
    if (mode !== "live") {
      updateTorchAvailability();
      return;
    }

    const track = getActiveVideoTrack();
    if (!track || track.readyState !== "live" || !trackSupportsTorch(track)) {
      updateTorchAvailability();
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
      torchBtn.disabled = true;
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
    updateTorchAvailability();
  }

  function revokeBlobUrl(url, keepList) {
    if (!url || !url.startsWith("blob:")) return;
    if (keepList && keepList.includes(url)) return;
    URL.revokeObjectURL(url);
  }

  function clearObjectUrl() {
    revokeBlobUrl(objectUrl, [originalStillUrl, remappedStillUrl, savedStillUrl]);
    objectUrl = null;
  }

  function setStillFit(fit) {
    stillFit = fit === "cover" ? "cover" : "contain";
    still.dataset.fit = stillFit;
  }

  // Foto -> Live keeps the last photo on top of the starting camera until its first
  // frame is painted, so the switch never flashes the empty navy viewfinder.
  function releaseHeldStill() {
    if (!heldStill) return;
    heldStill = false;
    still.hidden = true;
    still.removeAttribute("src");
    clearObjectUrl();
  }

  function waitForVideoFrame(timeoutMs) {
    return new Promise((resolve) => {
      let done = false;
      let timer = 0;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve();
      };
      timer = window.setTimeout(finish, timeoutMs);
      if (typeof video.requestVideoFrameCallback === "function") {
        video.requestVideoFrameCallback(() => requestAnimationFrame(finish));
        return;
      }
      const check = () => {
        if (video.readyState >= 2 && video.videoWidth > 0) {
          requestAnimationFrame(() => requestAnimationFrame(finish));
        } else {
          video.addEventListener("loadeddata", check, { once: true });
        }
      };
      check();
    });
  }

  function whenImageReady(img) {
    const loaded = () => img.complete && img.naturalWidth > 0;
    if (typeof img.decode === "function") {
      return img.decode().then(() => true, () => loaded());
    }
    return new Promise((resolve) => {
      if (img.complete) {
        resolve(img.naturalWidth > 0);
        return;
      }
      img.addEventListener("load", () => resolve(true), { once: true });
      img.addEventListener("error", () => resolve(false), { once: true });
    });
  }

  function setSavedStillUrl(nextUrl) {
    revokeBlobUrl(savedStillUrl, [nextUrl, objectUrl, originalStillUrl, remappedStillUrl]);
    savedStillUrl = nextUrl || null;
  }

  function clearPhotoCvdCache() {
    cvdJobId += 1;
    revokeBlobUrl(originalStillUrl, [objectUrl, savedStillUrl, remappedStillUrl]);
    revokeBlobUrl(remappedStillUrl, [objectUrl, savedStillUrl, originalStillUrl]);
    originalStillUrl = null;
    originalStillBlob = null;
    remappedStillUrl = null;
    remappedStillBlob = null;
    remappedLabelsKey = null;
    remappedPreload = null;
    originalStill.removeAttribute("src");
  }

  function invalidateRemappedCache() {
    revokeBlobUrl(remappedStillUrl, [objectUrl, savedStillUrl, originalStillUrl]);
    remappedStillUrl = null;
    remappedStillBlob = null;
    remappedLabelsKey = null;
    remappedPreload = null;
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
    updateShareUi();
  }

  function updateWhiteBalanceUi() {
    const active = !!whiteBalance;
    wbBtn.setAttribute("aria-pressed", active ? "true" : "false");
    wbBtnLabel.textContent = active ? "WB ✓" : "WB";
    wbBtn.setAttribute(
      "aria-label",
      active ? "Weißabgleich aktiv – tippen zum Zurücksetzen" : "Weißabgleich auf weißem Papier"
    );
    colorWbEl.hidden = !active;
    optionsWbBtn.textContent = active ? "Zurücksetzen" : "Kalibrieren";
    optionsWbHint.textContent = active
      ? "Aktiv – Farben sind auf weißes Papier abgestimmt"
      : "Mit dem WB-Knopf kurz auf weißes Papier kalibrieren";
  }

  function calibrateOrResetWhiteBalance(opts) {
    const fromOptions = !!(opts && opts.fromOptions);
    if (whiteBalance) {
      whiteBalance = null;
      updateWhiteBalanceUi();
      sampleAndUpdateNow({ force: true });
      showTorchHint("Weißabgleich zurückgesetzt.");
      announceSr("Weißabgleich zurückgesetzt");
      return;
    }

    const raw = sampleFromSource(namingSource());
    if (!raw) {
      showTorchHint("Kein Bild zum Kalibrieren verfügbar.");
      return;
    }
    const wb = FarbblickColor.computeWhiteBalance(raw.r, raw.g, raw.b);
    if (!wb) {
      showTorchHint("Bitte Kreuz auf weißes Papier halten.");
      announceSr("Bitte Kreuz auf weißes Papier halten");
      return;
    }
    whiteBalance = wb;
    updateWhiteBalanceUi();
    if (fromOptions) closeOptions();
    sampleAndUpdateNow({ force: true });
    showTorchHint("Weißabgleich aktiv – erneut tippen zum Zurücksetzen.");
    announceSr("Weißabgleich auf weißem Papier aktiviert");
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
  }

  // Voice MUST be OFF by default when starting the web app; user enables manually in Optionen, persisted.
  function readVoicePref() {
    try {
      const raw = localStorage.getItem(VOICE_KEY);
      if (raw === null) return false;
      return raw === "1" || raw === "true";
    } catch (_) {
      return false;
    }
  }

  function writeVoicePref(on) {
    try {
      localStorage.setItem(VOICE_KEY, on ? "1" : "0");
    } catch (_) {
      /* private mode */
    }
  }

  // Smart neighborhood naming stays off by default; point mode remains the 1×1 measurement.
  function readSmartColorPref() {
    try {
      const raw = localStorage.getItem(SMART_COLOR_KEY);
      if (raw === null) return false;
      return raw === "1" || raw === "true";
    } catch (_) {
      return false;
    }
  }

  function writeSmartColorPref(on) {
    try {
      localStorage.setItem(SMART_COLOR_KEY, on ? "1" : "0");
    } catch (_) {
      /* private mode */
    }
  }

  function setSmartColorUi(on) {
    smartColorEnabled = !!on;
    smartColorToggle.setAttribute("aria-checked", smartColorEnabled ? "true" : "false");
  }

  function setVoiceUi(on) {
    voiceEnabled = Boolean(on && speechSupported);
    voiceToggle.disabled = !speechSupported;
    voiceToggle.setAttribute("aria-checked", voiceEnabled ? "true" : "false");
    speakBtn.hidden = !voiceEnabled;
    if (!speechSupported) {
      voiceHint.textContent = "Sprachausgabe wird von diesem Browser nicht unterstützt.";
    } else {
      voiceHint.textContent = "Erkannte Farben auf Deutsch vorlesen (beim Start aus)";
    }
  }

  function pickGermanVoice() {
    if (!speechSupported) return null;
    try {
      const voices = window.speechSynthesis.getVoices() || [];
      return (
        voices.find((v) => v.lang && v.lang.toLowerCase() === "de-de") ||
        voices.find((v) => v.lang && v.lang.toLowerCase().startsWith("de")) ||
        null
      );
    } catch (_) {
      return null;
    }
  }

  function cancelSpeech() {
    if (speechTimer) {
      clearTimeout(speechTimer);
      speechTimer = 0;
    }
    if (speechSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch (_) {
        /* ignore */
      }
    }
  }

  function speakGerman(text, force) {
    if (!speechSupported || !text || text === "—") return;
    if (!force && (!voiceEnabled || optionsOpen || document.hidden)) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new window.SpeechSynthesisUtterance(text);
      utter.lang = "de-DE";
      const deVoice = pickGermanVoice();
      if (deVoice) utter.voice = deVoice;
      utter.rate = 1.0;
      lastSpokenName = text;
      window.speechSynthesis.speak(utter);
    } catch (_) {
      /* ignore speech errors */
    }
  }

  function scheduleSpeech(name) {
    if (!voiceEnabled || !speechSupported || optionsOpen || document.hidden) return;
    if (!name || name === "—" || name === lastSpokenName) return;
    if (speechTimer) clearTimeout(speechTimer);
    speechTimer = window.setTimeout(() => {
      speechTimer = 0;
      if (!voiceEnabled || optionsOpen || document.hidden) return;
      if (currentName === name && name !== lastSpokenName) {
        speakGerman(name, false);
      }
    }, SPEECH_DEBOUNCE_MS);
  }

  function pauseLiveCvd() {
    if (liveCvdRaf) {
      cancelAnimationFrame(liveCvdRaf);
      liveCvdRaf = 0;
    }
    liveCvdBusy = false;
  }

  function openOptions() {
    optionsOpen = true;
    optionsSheet.hidden = false;
    optionsBtn.setAttribute("aria-expanded", "true");
    // Pause camera sampling, live Sehhilfe, and worksheet detection while Optionen covers the screen.
    stopSampling();
    pauseLiveCvd();
    pauseSheetWatch();
    cancelSpeech();
    updateWhiteBalanceUi();
    optionsClose.focus();
  }

  function closeOptions(restoreFocus) {
    if (!optionsOpen) return;
    optionsOpen = false;
    optionsSheet.hidden = true;
    optionsBtn.setAttribute("aria-expanded", "false");
    if (restoreFocus) {
      optionsBtn.focus();
    } else if (document.activeElement && optionsSheet.contains(document.activeElement)) {
      document.activeElement.blur();
    }

    if (document.hidden) return;
    if (mode === "live" && hasLiveVideo()) {
      startSampling();
      if (cvdActive) {
        liveCvdLastMs = 0;
        liveCvdRaf = requestAnimationFrame(liveCvdLoop);
      } else {
        startSheetWatch();
      }
    } else if (mode === "photo" && hasPhotoLoaded()) {
      startSampling();
      sampleAndUpdateNow({ force: false });
    }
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
    pauseLiveCvd();
    liveCvdLastMs = 0;
    liveSheetCache = false;
    liveSheetFrame = 0;
    liveCvd.hidden = true;
    liveCvd.width = 0;
    liveCvd.height = 0;
    if (mode === "live" && stream) video.hidden = false;
  }

  function processLiveCvdFrame() {
    if (
      liveCvdBusy ||
      optionsOpen ||
      document.hidden ||
      !cvdActive ||
      mode !== "live" ||
      !video.videoWidth ||
      video.readyState < 2
    ) {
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

      const result = FarbblickColor.remapForRedGreen(imageData, {
        labels: wantLabels,
        paintLabels: false,
        returnLabels: true,
      });
      wctx.putImageData(result.imageData, 0, 0);
      if (result.labels && result.labels.length) {
        FarbblickColor.paintSketchLabelsOnCanvas(wctx, w, h, result.labels);
      }

      if (liveCvd.width !== w || liveCvd.height !== h) {
        liveCvd.width = w;
        liveCvd.height = h;
      }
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

  function liveCvdLoop(now) {
    liveCvdRaf = 0;
    if (!cvdActive || mode !== "live" || optionsOpen || document.hidden) return;
    if (!liveCvdLastMs || now - liveCvdLastMs >= LIVE_CVD_INTERVAL_MS) {
      liveCvdLastMs = now;
      processLiveCvdFrame();
    }
    liveCvdRaf = requestAnimationFrame(liveCvdLoop);
  }

  function startLiveCvd() {
    stopLiveCvd();
    if (mode !== "live" || !video.videoWidth) return;
    hideSheetHint();
    pauseSheetWatch();
    setCvdUi(true);
    liveSheetFrame = 0;
    liveCvdLastMs = 0;
    if (!optionsOpen && !document.hidden) {
      processLiveCvdFrame();
      liveCvdRaf = requestAnimationFrame(liveCvdLoop);
    }
  }

  function resetCvdState() {
    stopLiveCvd();
    clearPhotoCvdCache();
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

  function canvasToBlob(canvasEl, quality) {
    return new Promise((resolve, reject) => {
      if (typeof canvasEl.toBlob === "function") {
        canvasEl.toBlob(
          (blob) => {
            if (blob) resolve(blob);
            else reject(new Error("toBlob returned null"));
          },
          "image/jpeg",
          quality
        );
        return;
      }
      try {
        const dataUrl = canvasEl.toDataURL("image/jpeg", quality);
        const parts = dataUrl.split(",");
        const bin = atob(parts[1]);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
        resolve(new Blob([bytes], { type: "image/jpeg" }));
      } catch (err) {
        reject(err);
      }
    });
  }

  function ensureCvdWorker() {
    if (cvdWorkerBroken || typeof Worker === "undefined") return null;
    if (cvdWorker) return cvdWorker;
    try {
      cvdWorker = new Worker("cvd-worker.js");
      cvdWorker.onmessage = (event) => {
        const data = event.data;
        if (!data || typeof data.id !== "number") return;
        const job = cvdPendingJobs.get(data.id);
        if (!job) return;
        cvdPendingJobs.delete(data.id);
        if (data.error) {
          job.reject(new Error(data.error));
          return;
        }
        job.resolve({
          imageData: new ImageData(new Uint8ClampedArray(data.buffer), data.width, data.height),
          labels: data.labels || [],
        });
      };
      cvdWorker.onerror = () => {
        cvdWorkerBroken = true;
        if (cvdWorker) {
          try {
            cvdWorker.terminate();
          } catch (_) {
            /* ignore */
          }
          cvdWorker = null;
        }
        cvdPendingJobs.forEach((job) => job.reject(new Error("Worker failed")));
        cvdPendingJobs.clear();
      };
      return cvdWorker;
    } catch (_) {
      cvdWorkerBroken = true;
      return null;
    }
  }

  function processPhotoInWorker(imageData, useThorough, wantSketchLabels, jobId) {
    const worker = ensureCvdWorker();
    if (!worker) {
      return Promise.resolve().then(() => {
        const sheet = wantSketchLabels
          ? FarbblickColor.detectWorksheet(imageData)
          : { likely: false };
        const opts = {
          labels: Boolean(wantSketchLabels && (useThorough || sheet.likely)),
          paintLabels: false,
          returnLabels: true,
        };
        return useThorough
          ? FarbblickColor.remapThorough(imageData, opts)
          : FarbblickColor.remapForRedGreen(imageData, opts);
      });
    }

    return new Promise((resolve, reject) => {
      cvdPendingJobs.set(jobId, { resolve, reject });
      try {
        worker.postMessage(
          {
            id: jobId,
            buffer: imageData.data.buffer,
            width: imageData.width,
            height: imageData.height,
            thorough: useThorough,
            sketchLabelsEnabled: wantSketchLabels,
          },
          [imageData.data.buffer]
        );
      } catch (err) {
        cvdPendingJobs.delete(jobId);
        reject(err);
      }
    });
  }

  function swapStillImagePreservingView(nextUrl, activeCvd) {
    setCvdUi(activeCvd);
    still.onload = () => {
      updateModeUi();
      sampleAndUpdateNow({ force: true });
      updateZoomLoupe();
    };
    still.onerror = () => {
      showTorchHint("Bildansicht konnte nicht gewechselt werden.");
    };
    still.src = nextUrl;
    if (still.complete && still.naturalWidth) {
      still.onload = null;
      updateModeUi();
      sampleAndUpdateNow({ force: true });
      updateZoomLoupe();
    }
  }

  function applyCvdRemapFromElement(el, w, h, thorough, opts) {
    if (!w || !h) return false;
    const useThorough = thorough !== false;
    const preserveView = !!(opts && opts.preserveView);
    const jobId = ++cvdJobId;
    const labelsSnapshot = sketchLabelsEnabled;

    showProcessing(true);
    hideSheetHint();

    // Yield one frame so the processing indicator paints before encoding/transferring.
    requestAnimationFrame(async () => {
      if (jobId !== cvdJobId) return;
      try {
        const work = drawSourceToCanvas(el, w, h, PHOTO_CVD_MAX);
        const wctx = work.getContext("2d", { willReadFrequently: true });

        if (!originalStillUrl) {
          const origBlob = await canvasToBlob(work, 0.94);
          if (jobId !== cvdJobId) return;
          originalStillBlob = origBlob;
          originalStillUrl = URL.createObjectURL(origBlob);
          originalStill.src = originalStillUrl;
        }

        const imageData = wctx.getImageData(0, 0, work.width, work.height);
        let result;
        try {
          result = await processPhotoInWorker(imageData, useThorough, labelsSnapshot, jobId);
        } catch (_) {
          if (jobId !== cvdJobId) return;
          // Fallback to main thread if worker failed mid-flight.
          const fallbackData = wctx.getImageData(0, 0, work.width, work.height);
          const sheet = labelsSnapshot
            ? FarbblickColor.detectWorksheet(fallbackData)
            : { likely: false };
          const fallbackOpts = {
            labels: Boolean(labelsSnapshot && (useThorough || sheet.likely)),
            paintLabels: false,
            returnLabels: true,
          };
          result = useThorough
            ? FarbblickColor.remapThorough(fallbackData, fallbackOpts)
            : FarbblickColor.remapForRedGreen(fallbackData, fallbackOpts);
        }

        if (jobId !== cvdJobId) return;

        wctx.putImageData(result.imageData, 0, 0);
        if (result.labels && result.labels.length) {
          FarbblickColor.paintSketchLabelsOnCanvas(wctx, work.width, work.height, result.labels);
        }

        const remappedBlob = await canvasToBlob(work, 0.94);
        if (jobId !== cvdJobId) return;

        invalidateRemappedCache();
        remappedStillBlob = remappedBlob;
        remappedStillUrl = URL.createObjectURL(remappedBlob);
        remappedLabelsKey = labelsSnapshot;
        remappedPreload = new Image();
        remappedPreload.src = remappedStillUrl;

        clearObjectUrl();
        objectUrl = remappedStillUrl;

        if (preserveView && mode === "photo") {
          swapStillImagePreservingView(remappedStillUrl, true);
        } else {
          still.src = remappedStillUrl;
          setCvdUi(true);
          enterPhotoMode(still, { preserveView: false });
        }
      } catch (_) {
        if (jobId === cvdJobId) {
          showTorchHint("Sehhilfe konnte nicht berechnet werden.");
        }
      } finally {
        if (jobId === cvdJobId) {
          showProcessing(false);
        }
      }
    });
    return true;
  }

  function runCvdRemap() {
    // Live: toggle continuous remapping without leaving camera mode.
    if (mode === "live") {
      if (cvdActive) {
        stopLiveCvd();
        setCvdUi(false);
        startSheetWatch();
        return;
      }
      if (!video.videoWidth || !stream) {
        showPermission("Kamera ist noch nicht bereit. Bitte warten oder erneut versuchen.");
        return;
      }
      startLiveCvd();
      return;
    }

    // Photo mode: instant swap between cached Original and Sehhilfe, preserving zoom & crosshair.
    if (cvdActive && originalStillUrl) {
      swapStillImagePreservingView(originalStillUrl, false);
      return;
    }

    if (!cvdActive && remappedStillUrl && remappedLabelsKey === sketchLabelsEnabled) {
      swapStillImagePreservingView(remappedStillUrl, true);
      return;
    }

    if (mode === "photo" && hasPhotoLoaded()) {
      const srcEl = originalStill.naturalWidth ? originalStill : still;
      if (srcEl.naturalWidth) {
        applyCvdRemapFromElement(srcEl, srcEl.naturalWidth, srcEl.naturalHeight, true, {
          preserveView: true,
        });
        return;
      }
    }

    showTorchHint("Bitte zuerst ein Foto aufnehmen oder ein Bild aus der Galerie laden.");
  }

  async function shareCurrentPhoto() {
    if (mode !== "photo" || !hasPhotoLoaded()) return;

    let blob = cvdActive ? remappedStillBlob : originalStillBlob;
    if (!blob) {
      const srcEl = still.naturalWidth ? still : originalStill;
      if (!srcEl || !srcEl.naturalWidth) {
        showTorchHint("Kein Foto zum Teilen verfügbar.");
        return;
      }
      try {
        const work = drawSourceToCanvas(srcEl, srcEl.naturalWidth, srcEl.naturalHeight, PHOTO_CVD_MAX);
        blob = await canvasToBlob(work, 0.94);
        if (!cvdActive && !originalStillBlob) originalStillBlob = blob;
      } catch (_) {
        showTorchHint("Foto konnte nicht vorbereitet werden.");
        return;
      }
    }

    const filename = cvdActive ? "colorful-sehhilfe.jpg" : "colorful-foto.jpg";
    const title = cvdActive ? "Colorful Sehhilfe" : "Colorful Foto";

    try {
      if (typeof File === "function" && typeof navigator.share === "function") {
        const file = new File([blob], filename, { type: "image/jpeg" });
        const shareData = { files: [file], title };
        if (!navigator.canShare || navigator.canShare({ files: [file] })) {
          await navigator.share(shareData);
          return;
        }
      }
    } catch (err) {
      if (err && err.name === "AbortError") return;
    }

    // Fallback: direct download when Web Share file sharing is unavailable.
    const dlUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = dlUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(dlUrl), 1500);
    showTorchHint("Foto wird gespeichert…");
  }

  async function copyColorText(name, hex) {
    if (!name || name === "—" || !hex || hex === "#------") return;
    const text = `${name} ${hex}`;
    let copied = false;
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
        await navigator.clipboard.writeText(text);
        copied = true;
      }
    } catch (_) {
      /* fallback below */
    }
    if (!copied) {
      try {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.setAttribute("readonly", "");
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ta.setSelectionRange(0, text.length);
        copied = document.execCommand("copy");
        ta.remove();
      } catch (_) {
        copied = false;
      }
    }

    if (copied) {
      if (copyBadgeTimer) clearTimeout(copyBadgeTimer);
      copyBadge.hidden = false;
      copyBadgeTimer = window.setTimeout(() => {
        copyBadgeTimer = 0;
        copyBadge.hidden = true;
      }, COPY_BADGE_MS);
      announceSr(`${text} kopiert`);
    } else {
      showTorchHint(`Konnte nicht kopiert werden: ${text}`);
    }
  }

  function applyNamedColor(named) {
    const avg = { r: named._r, g: named._g, b: named._b };
    const nameChanged = named.name !== currentName;
    lastRgb = avg;
    currentName = named.name;
    currentHex = named.hex;
    colorNameEl.textContent = named.name;
    colorHexEl.textContent = named.hex;
    colorCategoryEl.textContent =
      named.detail || FarbblickColor.formatLightnessSaturation(named.hsl);
    swatchEl.style.background = named.hex;
    swatchEl.setAttribute("aria-label", `${named.name}, ${named.hex}`);
    readoutCopyBtn.setAttribute(
      "aria-label",
      `${named.name}, ${named.hex}, ${colorCategoryEl.textContent}. Tippen zum Kopieren`
    );

    if (nameChanged) {
      scheduleSrColorName(named.name);
      scheduleSpeech(named.name);
    }
  }

  function activeDisplaySource() {
    if (mode === "photo") {
      return {
        el: still,
        naturalW: still.naturalWidth,
        naturalH: still.naturalHeight,
        fit: stillFit,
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
        fit: stillFit,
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
    const sx = Math.min(src.naturalW - size, Math.max(0, Math.floor(pt.ix)));
    const sy = Math.min(src.naturalH - size, Math.max(0, Math.floor(pt.iy)));

    if (canvas.width !== size || canvas.height !== size) {
      canvas.width = size;
      canvas.height = size;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#04091b";
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(src.el, sx, sy, size, size, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);
    return FarbblickColor.samplePointRgb(data);
  }

  function smartPatchSize(src) {
    const minSide = Math.min(src.naturalW, src.naturalH);
    let size = Math.round(minSide * 0.07);
    if (size % 2 === 0) size += 1;
    size = Math.min(SMART_PATCH_MAX, Math.max(SMART_PATCH_MIN, size));
    size = Math.min(size, src.naturalW, src.naturalH);
    if (size % 2 === 0) size -= 1;
    return Math.max(1, size);
  }

  function sampleSmartFromSource(src) {
    const pt = probeToImage(src.naturalW, src.naturalH, src.fit);
    if (!pt) return null;

    const size = smartPatchSize(src);
    const half = (size / 2) | 0;
    const sx = Math.min(src.naturalW - size, Math.max(0, Math.floor(pt.ix) - half));
    const sy = Math.min(src.naturalH - size, Math.max(0, Math.floor(pt.iy) - half));

    if (canvas.width !== size || canvas.height !== size) {
      canvas.width = size;
      canvas.height = size;
    }
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#04091b";
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(src.el, sx, sy, size, size, 0, 0, size, size);
    const imageData = ctx.getImageData(0, 0, size, size);
    FarbblickColor.applyWhiteBalanceToImageData(imageData, whiteBalance);
    return FarbblickColor.analyzeSmartPatch(imageData);
  }

  function updateZoomLoupe() {
    const src = activeDisplaySource();
    const pt = probeToImage(src.naturalW, src.naturalH, src.fit);
    if (!pt) {
      clearZoomCanvas();
      return;
    }

    const loupeCss = zoomCanvas.offsetWidth || Math.max(1, (crosshair.offsetWidth || 84) - 6);
    const srcDisp = loupeCss / LOUPE_ZOOM;
    const srcPx = Math.max(4, srcDisp / (pt.layoutScale * viewScale));
    const half = srcPx / 2;
    const sx0 = pt.ix - half;
    const sy0 = pt.iy - half;

    const csx0 = Math.max(0, sx0);
    const csy0 = Math.max(0, sy0);
    const csx1 = Math.min(src.naturalW, sx0 + srcPx);
    const csy1 = Math.min(src.naturalH, sy0 + srcPx);

    const Z = zoomCanvas.width;
    zctx.fillStyle = "#04091b";
    zctx.fillRect(0, 0, Z, Z);
    if (csx1 <= csx0 || csy1 <= csy0) return;

    const dx = ((csx0 - sx0) / srcPx) * Z;
    const dy = ((csy0 - sy0) / srcPx) * Z;
    const dw = ((csx1 - csx0) / srcPx) * Z;
    const dh = ((csy1 - csy0) / srcPx) * Z;
    zctx.imageSmoothingEnabled = true;
    zctx.drawImage(src.el, csx0, csy0, csx1 - csx0, csy1 - csy0, dx, dy, dw, dh);
  }

  function colorDistance(a, b) {
    return Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b);
  }

  function sampleAndUpdateNow(opts) {
    const force = !!(opts && opts.force);
    const src = namingSource();
    let named;
    let rgb;

    if (smartColorEnabled) {
      named = sampleSmartFromSource(src);
      if (!named) return null;
      rgb = { r: named._r, g: named._g, b: named._b };
    } else {
      const raw = sampleFromSource(src);
      if (!raw) return null;
      rgb = FarbblickColor.applyWhiteBalance(raw, whiteBalance);
      named = FarbblickColor.nameColor(rgb.r, rgb.g, rgb.b);
      named._r = rgb.r;
      named._g = rgb.g;
      named._b = rgb.b;
    }

    const threshold = force || mode === "photo" ? 0 : STABLE_DELTA;
    if (force || colorDistance(rgb, lastRgb) > threshold || named.name !== currentName) {
      applyNamedColor(named);
    }
    updateZoomLoupe();
    return named;
  }

  function tick() {
    if (optionsOpen || document.hidden) {
      rafId = 0;
      return;
    }
    sampleAndUpdateNow({ force: false });
    rafId = requestAnimationFrame(tick);
  }

  function startSampling() {
    cancelAnimationFrame(rafId);
    if (optionsOpen || document.hidden) {
      rafId = 0;
      return;
    }
    rafId = requestAnimationFrame(tick);
  }

  function stopSampling() {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }

  async function startCamera(opts) {
    const resumeCvd = !!(opts && opts.resumeCvd);
    const keepCrosshair = !!(opts && opts.keepCrosshair);
    const startId = ++cameraStartId;
    const holdStill = !still.hidden && still.complete && still.naturalWidth > 0;

    mode = "live";
    stillLoadId += 1;
    resetCvdState();
    resetViewTransform();
    if (!keepCrosshair) centerCrosshair();
    pendingThorough = false;
    sheetHintDismissed = false;
    needsCameraRestart = false;
    stopSheetWatch();
    hideTorchHint();
    still.onload = null;
    still.onerror = null;
    if (holdStill) {
      heldStill = true;
    } else {
      heldStill = false;
      still.hidden = true;
      still.removeAttribute("src");
      clearObjectUrl();
      clearZoomCanvas();
    }
    liveCvd.hidden = true;
    video.hidden = false;
    loadingEl.hidden = holdStill;
    permissionEl.hidden = true;
    photoEmptyEl.hidden = true;
    processingEl.hidden = true;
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

    // Request Full HD first for sharper stills and 2× loupe, falling back gracefully.
    const attempts = [
      {
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      },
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
    let nextStream = null;
    for (const constraints of attempts) {
      try {
        nextStream = await navigator.mediaDevices.getUserMedia(constraints);
        break;
      } catch (err) {
        lastError = err;
      }
    }

    // A newer startCamera() owns the view now; drop this one's camera.
    if (startId !== cameraStartId) {
      if (nextStream) nextStream.getTracks().forEach((t) => t.stop());
      return;
    }
    stream = nextStream;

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

    // If user switched to photo mode or backgrounded while getUserMedia was resolving, stop cleanly.
    if (mode !== "live" || document.hidden) {
      needsCameraRestart = mode === "live";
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
    await waitForVideoFrame(1500);
    if (startId !== cameraStartId || mode !== "live") return;

    releaseHeldStill();
    hideOverlays();
    updateModeUi();
    startSampling();
    if (resumeCvd) {
      startLiveCvd();
    } else {
      startSheetWatch();
    }
  }

  function enterEmptyPhotoMode() {
    mode = "photo";
    heldStill = false;
    resetCvdState();
    resetViewTransform();
    centerCrosshair();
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

  function enterPhotoMode(sourceEl, opts) {
    const preserveView = !!(opts && opts.preserveView);
    mode = "photo";
    heldStill = false;
    if (!preserveView) {
      resetViewTransform();
      centerCrosshair();
    }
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
        applyCvdRemapFromElement(still, still.naturalWidth, still.naturalHeight, true, {
          preserveView: false,
        });
        return;
      }
      startSampling();
      sampleAndUpdateNow({ force: true });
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
    const loadId = ++stillLoadId;
    hideSheetHint();
    const snap = document.createElement("canvas");
    snap.width = vw;
    snap.height = vh;
    snap.getContext("2d").drawImage(video, 0, 0, vw, vh);
    // Freeze the preview on the captured moment while the photo encodes and decodes.
    video.pause();

    const isCurrent = () => loadId === stillLoadId && mode === "live";

    canvasToBlob(snap, 0.94)
      .then((blob) => {
        if (!isCurrent()) return;
        resetCvdState();
        clearObjectUrl();
        const nextUrl = URL.createObjectURL(blob);
        originalStillBlob = blob;
        originalStillUrl = nextUrl;
        originalStill.src = nextUrl;
        setSavedStillUrl(nextUrl);
        objectUrl = nextUrl;
        setStillFit("cover");
        heldStill = false;
        still.hidden = true;
        still.onload = null;
        still.onerror = null;
        still.src = nextUrl;
        return whenImageReady(still).then((ok) => {
          if (!isCurrent()) return;
          if (!ok) throw new Error("still decode failed");
          pendingThorough = wantThorough || wasCvdActive || pendingThorough;
          enterPhotoMode(still, { preserveView: false });
        });
      })
      .catch(() => {
        if (!isCurrent()) return;
        video.play().catch(() => {});
        showTorchHint("Foto konnte nicht aufgenommen werden.");
      });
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
    // Different scene/lighting for gallery photos -> reset white balance.
    if (whiteBalance) {
      whiteBalance = null;
      updateWhiteBalanceUi();
    }
    resetCvdState();
    clearObjectUrl();
    const nextUrl = URL.createObjectURL(file);
    originalStillBlob = file;
    originalStillUrl = nextUrl;
    originalStill.src = nextUrl;
    setSavedStillUrl(nextUrl);
    objectUrl = nextUrl;
    const loadId = ++stillLoadId;
    heldStill = false;
    still.onload = null;
    still.onerror = null;
    // A visible still keeps painting its current image until the new one decodes.
    still.src = objectUrl;
    whenImageReady(still).then((ok) => {
      if (loadId !== stillLoadId) return;
      if (!ok) {
        pendingThorough = false;
        setSavedStillUrl(null);
        enterEmptyPhotoMode();
        showTorchHint("Das Bild konnte nicht geladen werden. Bitte ein anderes Foto wählen.");
        return;
      }
      setStillFit("contain");
      enterPhotoMode(still, { preserveView: false });
    });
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
    tapCandidate = null;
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
    updateZoomUi();
  }

  function onPointerDown(e) {
    if (
      e.target.closest(
        "button, .top-chrome, .bottom-chrome, .options-sheet, .permission, .photo-empty, .zoom-reset-btn"
      )
    ) {
      return;
    }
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
      if (p) {
        dragOrigin = { x: p.x, y: p.y, probeX, probeY };
        tapCandidate = {
          pointerId: e.pointerId,
          x: e.clientX,
          y: e.clientY,
          time: performance.now(),
          moved: false,
        };
      }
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
      if (
        tapCandidate &&
        tapCandidate.pointerId === e.pointerId &&
        Math.hypot(e.clientX - tapCandidate.x, e.clientY - tapCandidate.y) > TAP_MAX_MOVE_PX
      ) {
        tapCandidate.moved = true;
      }
      if (!tapCandidate || tapCandidate.moved) {
        const p = pointerToNorm(e.clientX, e.clientY);
        if (p) {
          placeCrosshair(dragOrigin.probeX + (p.x - dragOrigin.x), dragOrigin.probeY + (p.y - dragOrigin.y));
        }
      }
    }
    e.preventDefault();
  }

  function onPointerUp(e) {
    const wasMoved = tapCandidate && tapCandidate.moved;
    const isShortTap =
      tapCandidate &&
      tapCandidate.pointerId === e.pointerId &&
      !tapCandidate.moved &&
      performance.now() - tapCandidate.time <= TAP_MAX_MS;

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
      tapCandidate = null;
      return;
    }

    if (pointers.size === 0) {
      if (mode === "photo" && hasPhotoLoaded()) {
        if (isShortTap) {
          const now = performance.now();
          const isDoubleTap =
            lastShortTap &&
            now - lastShortTap.time <= DOUBLE_TAP_MS &&
            Math.hypot(e.clientX - lastShortTap.x, e.clientY - lastShortTap.y) <= DOUBLE_TAP_DIST_PX;

          if (isDoubleTap) {
            lastShortTap = null;
            if (viewScale > 1.02) {
              resetViewTransform();
            } else {
              zoomAtClientPoint(DOUBLE_TAP_ZOOM, e.clientX, e.clientY);
            }
            sampleAndUpdateNow({ force: true });
          } else {
            lastShortTap = { x: e.clientX, y: e.clientY, time: now };
            const p = pointerToNorm(e.clientX, e.clientY);
            if (p) {
              placeCrosshair(p.x, p.y);
              sampleAndUpdateNow({ force: true });
            }
          }
        } else if (wasMoved) {
          sampleAndUpdateNow({ force: true });
        }
      }
      dragOrigin = null;
      tapCandidate = null;
    }
  }

  function handleVisibilityChange() {
    if (document.hidden) {
      stopSampling();
      pauseLiveCvd();
      pauseSheetWatch();
      cancelSpeech();
      if (mode === "live") {
        resumeLiveCvdOnVisible = cvdActive;
        needsCameraRestart = true;
        stopCameraTracks();
      }
      return;
    }

    // Returned from app switch or iPhone lock screen.
    if (mode === "live") {
      const track = getActiveVideoTrack();
      const dead = !stream || !track || track.readyState !== "live" || video.paused;
      if (needsCameraRestart || dead) {
        const wantCvd = resumeLiveCvdOnVisible;
        resumeLiveCvdOnVisible = false;
        startCamera({ resumeCvd: wantCvd, keepCrosshair: true });
      } else if (!optionsOpen) {
        startSampling();
        if (cvdActive) {
          liveCvdLastMs = 0;
          liveCvdRaf = requestAnimationFrame(liveCvdLoop);
        } else {
          startSheetWatch();
        }
      }
      return;
    }

    if (mode === "photo" && hasPhotoLoaded() && !optionsOpen) {
      startSampling();
      sampleAndUpdateNow({ force: false });
    }
  }

  function registerServiceWorker() {
    if (!("serviceWorker" in navigator) || !isSecureContextOk()) return;
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }

  video.addEventListener("loadedmetadata", () => {
    updateModeUi();
    updateTorchAvailability();
  });
  video.addEventListener("playing", () => {
    updateModeUi();
    updateTorchAvailability();
  });

  viewfinder.addEventListener("pointerdown", onPointerDown);
  viewfinder.addEventListener("pointermove", onPointerMove);
  viewfinder.addEventListener("pointerup", onPointerUp);
  viewfinder.addEventListener("pointercancel", onPointerUp);

  document.addEventListener("visibilitychange", handleVisibilityChange);
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) handleVisibilityChange();
  });
  window.addEventListener("resize", () => {
    applyMediaTransform();
    clampCrosshairIntoBounds();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && optionsOpen) {
      closeOptions(true);
    }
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

  shareBtn.addEventListener("click", () => {
    shareCurrentPhoto();
  });

  torchBtn.addEventListener("click", () => {
    toggleTorch();
  });

  wbBtn.addEventListener("click", () => {
    calibrateOrResetWhiteBalance({ fromOptions: false });
  });

  optionsWbBtn.addEventListener("click", () => {
    calibrateOrResetWhiteBalance({ fromOptions: true });
  });

  zoomResetBtn.addEventListener("click", () => {
    resetViewTransform();
    sampleAndUpdateNow({ force: true });
  });

  readoutCopyBtn.addEventListener("click", () => {
    copyColorText(currentName, currentHex);
  });

  speakBtn.addEventListener("click", () => {
    if (currentName && currentName !== "—") {
      speakGerman(currentName, true);
    }
  });

  sheetHintBtn.addEventListener("click", () => {
    if (hasLiveVideo()) {
      captureStill({ thorough: true });
    }
  });

  sheetHintClose.addEventListener("click", () => {
    sheetHintDismissed = true;
    hideSheetHint();
    announceSr("Hinweis Arbeitsblatt erkannt geschlossen");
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
    invalidateRemappedCache();
    // Live picks up on next frame; photo re-runs from the unremapped original preserving view.
    if (cvdActive && mode === "photo" && originalStill.naturalWidth) {
      applyCvdRemapFromElement(
        originalStill,
        originalStill.naturalWidth,
        originalStill.naturalHeight,
        true,
        { preserveView: true }
      );
    }
  });

  smartColorToggle.addEventListener("click", () => {
    const next = !smartColorEnabled;
    setSmartColorUi(next);
    writeSmartColorPref(next);
    sampleAndUpdateNow({ force: true });
  });

  voiceToggle.addEventListener("click", () => {
    if (!speechSupported) return;
    const next = !voiceEnabled;
    setVoiceUi(next);
    writeVoicePref(next);
    if (next) {
      // Unlock Web Speech inside user gesture (important on iOS Safari).
      const phrase = currentName && currentName !== "—" ? currentName : "Vorlesen eingeschaltet";
      speakGerman(phrase, true);
    } else {
      cancelSpeech();
    }
  });

  if (speechSupported && typeof window.speechSynthesis.addEventListener === "function") {
    window.speechSynthesis.addEventListener("voiceschanged", () => {
      pickGermanVoice();
    });
  }

  setSketchLabelsUi(readSketchLabelsPref());
  setVoiceUi(readVoicePref());
  setSmartColorUi(readSmartColorPref());
  updateWhiteBalanceUi();
  clearZoomCanvas();
  centerCrosshair();
  applyMediaTransform();
  updateModeUi();
  updateTorchAvailability();
  registerServiceWorker();
  startCamera();
})();
