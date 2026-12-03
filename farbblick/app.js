(function () {
  "use strict";

  const video = document.getElementById("video");
  const canvas = document.getElementById("sampleCanvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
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

  const SAMPLE = 9; // sample SAMPLE×SAMPLE around center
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

  async function startCamera() {
    loadingEl.hidden = false;
    permissionEl.hidden = true;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      showPermission(
        "Dieses Gerät oder dieser Browser unterstützt keinen Kamerazugriff. Bitte Safari auf dem iPhone/iPad oder Chrome auf Android nutzen."
      );
      return;
    }

    if (!isSecureContextOk()) {
      showPermission(
        "Die Kamera funktioniert nur über HTTPS (oder localhost). Bitte die Seite sicher öffnen."
      );
      return;
    }

    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }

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
          "Kamerazugriff wurde verweigert. In Safari: aA → Website-Einstellungen → Kamera → Erlauben, dann neu laden. Auf dem iPhone auch unter Einstellungen → Safari → Kamera prüfen."
        );
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        showPermission("Keine Kamera gefunden. Bitte ein Gerät mit Kamera verwenden.");
      } else if (name === "NotReadableError" || name === "TrackStartError") {
        showPermission("Die Kamera wird bereits von einer anderen App verwendet. Andere Apps schließen und erneut versuchen.");
      } else {
        showPermission(
          "Kamera konnte nicht gestartet werden. Seite neu laden oder Berechtigung in den Browser-Einstellungen erlauben."
        );
      }
      return;
    }

    video.srcObject = stream;
    try {
      await video.play();
    } catch (_) {
      /* autoplay policies usually allow muted */
    }

    hideOverlays();
    startSampling();
  }

  function sampleCenter() {
    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return null;

    const size = SAMPLE;
    const sx = Math.floor(vw / 2 - size / 2);
    const sy = Math.floor(vh / 2 - size / 2);

    canvas.width = size;
    canvas.height = size;
    ctx.drawImage(video, sx, sy, size, size, 0, 0, size, size);
    const { data } = ctx.getImageData(0, 0, size, size);
    return FarbblickColor.averageRgb(data);
  }

  function colorDistance(a, b) {
    return Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b);
  }

  let lastRgb = { r: 0, g: 0, b: 0 };

  function tick() {
    const avg = sampleCenter();
    if (avg) {
      const named = FarbblickColor.nameColor(avg.r, avg.g, avg.b);
      const changed = colorDistance(avg, lastRgb) > STABLE_DELTA;

      if (changed) {
        lastRgb = avg;
        stableName = named.name;
        stableSince = performance.now();
      } else if (named.name !== currentName) {
        // small drift but name may flip near boundaries — treat as candidate
        if (named.name !== stableName) {
          stableName = named.name;
          stableSince = performance.now();
        }
      }

      currentName = named.name;
      colorNameEl.textContent = named.name;
      colorHexEl.textContent = named.hex;
      colorCategoryEl.textContent = named.category;
      swatchEl.style.background = named.hex;
      swatchEl.setAttribute("aria-label", `${named.name}, ${named.hex}. Tippen zum Vorlesen`);

      if (
        speechOn &&
        stableName === named.name &&
        performance.now() - stableSince >= STABLE_MS &&
        named.name !== lastSpoken
      ) {
        speak(named.name, false);
      }
    }
    rafId = requestAnimationFrame(tick);
  }

  function startSampling() {
    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(tick);
  }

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
  startCamera();
})();
