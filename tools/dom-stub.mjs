// Minimal fake DOM so asset modules can be smoke-tested in node:
//   node --import ./tools/dom-stub.mjs your-test.mjs
const noop = () => {};
function fakeCtx() {
  const grad = { addColorStop: noop };
  const base = {
    createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => ({}),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
    measureText: () => ({ width: 10 }),
  };
  return new Proxy(base, { get: (t, k) => (k in t ? t[k] : noop), set: () => true });
}
globalThis.document = {
  createElement: () => ({ width: 64, height: 64, style: {}, getContext: fakeCtx, toDataURL: () => '' }),
};
