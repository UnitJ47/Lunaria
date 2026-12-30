// Pixel work runs in its own thread. Only the ordered outlines go back to the reader.
'use strict';
importScripts('regions14.js','comic-reader.js');
self.onmessage = ({ data: { pixels, width, height, rtl, neural } }) => {
  try {
    const { boxes, mask, darkMask } = NexoComic.detect(pixels, width, height);
    const detected = neural ? NexoComic.mergeNeural(boxes, neural, width, height) : boxes;
    const ordered = NexoComic.order(detected, rtl, mask, width, height, darkMask);
    self.postMessage(
      { ordered },
      ordered.flatMap((b) => [b.left.buffer, b.right.buffer]),
    );
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
