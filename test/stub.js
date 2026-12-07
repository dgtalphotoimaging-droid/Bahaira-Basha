/* minimal DOM + 2D canvas stub for headless logic tests */
function makeCtx() {
  const grad = { addColorStop() {} };
  const noop = () => {};
  return new Proxy({}, {
    get(t, k) {
      if (k === 'createRadialGradient' || k === 'createLinearGradient' || k === 'createPattern') return () => grad;
      if (k === 'canvas') return { width: 1280, height: 720 };
      if (k === 'measureText') return () => ({ width: 40 });
      if (k in t) return t[k];
      return noop;
    },
    set(t, k, v) { t[k] = v; return true; }
  });
}
const CTX2D = makeCtx();
function el(id) {
  return {
    id, textContent: '', innerHTML: '', style: {},
    classList: { add() {}, remove() {}, contains() { return false; } },
    addEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
    getContext: () => CTX2D,
    width: 1280, height: 720
  };
}
const ELS = {};
function byId(id) { return (ELS[id] = ELS[id] || el(id)); }
global.document = {
  getElementById: byId, createElement: (t) => el(t),
  addEventListener() {}, body: el('body'), documentElement: el('html')
};
global.window = { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1, addEventListener() {} };
global.requestAnimationFrame = () => 0;
global.screen = { orientation: { lock: () => Promise.resolve() } };
global.localStorage = { _d: {}, getItem(k) { return this._d[k] ?? null; }, setItem(k, v) { this._d[k] = String(v); } };
global.performance = { now: () => Date.now() };
