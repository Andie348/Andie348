/* global importScripts, FarbblickColor */
"use strict";

importScripts("color.js");

self.onmessage = function (event) {
  const msg = event.data;
  if (!msg || !msg.buffer || !msg.width || !msg.height) return;

  const { id, buffer, width, height, thorough, sketchLabelsEnabled } = msg;
  try {
    const pixels = new Uint8ClampedArray(buffer);
    const imageData = { width, height, data: pixels };
    const useThorough = thorough !== false;
    const sheet = sketchLabelsEnabled
      ? FarbblickColor.detectWorksheet(imageData)
      : { likely: false };
    const wantLabels = Boolean(sketchLabelsEnabled && (useThorough || sheet.likely));
    const opts = {
      labels: wantLabels,
      paintLabels: false,
      returnLabels: true,
    };

    const result = useThorough
      ? FarbblickColor.remapThorough(imageData, opts)
      : FarbblickColor.remapForRedGreen(imageData, opts);

    self.postMessage(
      {
        id,
        width,
        height,
        buffer: result.imageData.data.buffer,
        labels: result.labels || [],
      },
      [result.imageData.data.buffer]
    );
  } catch (err) {
    self.postMessage({
      id,
      error: err && err.message ? err.message : "Sehhilfe-Verarbeitung fehlgeschlagen",
    });
  }
};
