/*
 * doom-gif.js: turns <a data-doom><img ...></a> into a playable Doom canvas.
 *
 * Nothing but this file loads until the first click. On click it starts a module
 * worker (engine/worker.js), swaps the link's children for an 88x31 canvas, and
 * forwards keyboard input from that canvas to the engine. Escape, a failure, or
 * page hide puts the original nodes back. Without JavaScript the link is just a link.
 *
 * SPDX-License-Identifier: GPL-2.0-or-later
 */
(function () {
  'use strict';

  // Must be read synchronously; currentScript is null once the script has run.
  var script = document.currentScript;
  var base = script && script.src;
  if (!base) return;

  var WIDTH = 88;
  var HEIGHT = 31;
  var FRAME_BYTES = WIDTH * HEIGHT * 4;
  var LOAD_TIMEOUT_MS = 30000;
  var LABEL = 'Doom, an 88 by 31 pixel game. Arrow keys or W A S D to move, Space or Control to fire, ' +
    'E to use, Shift to run, 1 to 7 to switch weapons. Press Escape to exit and return to the link.';

  var CANVAS_STYLE = [
    'display:inline-block', 'box-sizing:content-box', 'width:88px', 'height:31px',
    'min-width:88px', 'max-width:88px', 'min-height:31px', 'max-height:31px',
    'margin:0', 'padding:0', 'border:0', 'position:static', 'float:none', 'flex:none',
    'transform:none', 'translate:none', 'scale:none', 'rotate:none', 'zoom:1',
    'aspect-ratio:auto', 'object-fit:fill', 'opacity:1', 'visibility:visible', 'filter:none',
    'image-rendering:pixelated', 'cursor:pointer'
  ].map(function (d) { return d + ' !important'; }).join(';');

  var HIDDEN_STYLE = 'position:absolute;width:1px;height:1px;margin:-1px;padding:0;border:0;' +
    'overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap';

  var NAMED_KEYS = {
    ArrowUp: [0xad], ArrowDown: [0xaf], ArrowLeft: [0xac], ArrowRight: [0xae],
    ' ': [0xa3], Control: [0xa3], Shift: [0xb6]
  };
  var LETTER_KEYS = { w: 0xad, s: 0xaf, a: 0xa0, d: 0xa1, e: 0xa2 };

  // Only one badge runs at a time.
  var active = null;
  // Anchors whose engine failed once; later clicks navigate normally.
  var failed = new WeakSet();
  var supported;

  function isSupported() {
    if (supported === undefined) {
      supported = false;
      try {
        supported = typeof Worker === 'function' && typeof WebAssembly === 'object' &&
          typeof URL === 'function' && !!document.createElement('canvas').getContext('2d');
      } catch (e) { /* unsupported */ }
    }
    return supported;
  }

  // Returns { id, codes } for a keyboard event, or null if the key is not ours.
  // Every letter also emits its ASCII code so original cheat codes keep working.
  function resolveKey(e) {
    var key = e.key;
    var code = e.code || '';
    var id = code || key;
    var codes = NAMED_KEYS[key];
    if (codes) return { id: id, codes: codes };

    var digit = /^Digit([1-7])$/.exec(code) || /^([1-7])$/.exec(key);
    if (digit) return { id: id, codes: [digit[1].charCodeAt(0)] };

    var letter = null;
    if (/^[a-zA-Z]$/.test(key)) letter = key.toLowerCase();
    else {
      var m = /^Key([A-Z])$/.exec(code);
      if (m) letter = m[1].toLowerCase();
    }
    if (!letter) return null;
    codes = LETTER_KEYS[letter] ? [LETTER_KEYS[letter], letter.charCodeAt(0)] : [letter.charCodeAt(0)];
    return { id: id, codes: codes };
  }

  // Swaps the anchor's children for the canvas and starts the worker.
  // Returns a session that can be stopped (restoring the originals) or re-activated.
  function launch(anchor) {
    var wadAttr = (anchor.getAttribute('data-doom-wad') || '').trim();
    var wad = wadAttr ? new URL(wadAttr, document.baseURI).href : new URL('doom1.wad', base).href;
    var worker = new Worker(new URL('engine/worker.js', base), { type: 'module' });

    var canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    canvas.setAttribute('style', CANVAS_STYLE);
    canvas.style.setProperty('vertical-align', getComputedStyle(anchor.querySelector('img')).verticalAlign, 'important');
    canvas.tabIndex = 0;
    canvas.setAttribute('aria-label', LABEL);
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);

    var originals = Array.prototype.slice.call(anchor.childNodes);
    var held = new Map(); // physical key id -> doom codes it pressed
    var refs = new Map(); // doom code -> number of physical keys holding it
    var running = null;
    var focused = false;
    var done = false;
    var timer = 0;

    function send(msg) {
      try { worker.postMessage(msg); } catch (e) { /* worker is going away */ }
    }

    function press(codes) {
      codes.forEach(function (c) {
        var n = (refs.get(c) || 0) + 1;
        refs.set(c, n);
        if (n === 1) send({ type: 'key', key: c, down: true });
      });
    }

    function release(codes) {
      codes.forEach(function (c) {
        var n = (refs.get(c) || 0) - 1;
        if (n > 0) { refs.set(c, n); return; }
        refs.delete(c);
        send({ type: 'key', key: c, down: false });
      });
    }

    function releaseAll() {
      held.forEach(release);
      held.clear();
    }

    // Run only while the canvas has focus, the window has focus, and the page is visible.
    function sync() {
      var want = focused && document.hasFocus() && document.visibilityState !== 'hidden';
      if (!want) releaseAll();
      if (want !== running) {
        running = want;
        send({ type: want ? 'resume' : 'pause' });
      }
    }

    function controlHeld() {
      var any = false;
      held.forEach(function (_, id) { if (/^Control/.test(id)) any = true; });
      return any;
    }

    function onKeyDown(e) {
      if (e.key === 'Escape' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        stop(true);
        return;
      }
      if (e.metaKey || e.altKey) { releaseAll(); return; }
      var k = resolveKey(e);
      if (!k) return;
      // Ctrl combos belong to the browser; only Control itself and arrows while firing are ours.
      if (e.ctrlKey && e.key !== 'Control' && !(/^Arrow/.test(e.key) && controlHeld())) return;
      e.preventDefault();
      if (held.has(k.id)) return;
      held.set(k.id, k.codes);
      press(k.codes);
    }

    function onKeyUp(e) {
      var codes = held.get(e.code || e.key);
      if (!codes) return;
      e.preventDefault();
      held.delete(e.code || e.key);
      release(codes);
    }

    function onFocus() { focused = true; canvas.style.setProperty('outline', '2px solid #fff', 'important'); sync(); }
    function onBlur() { focused = false; canvas.style.removeProperty('outline'); sync(); }
    function onVisibility() { sync(); }
    function onPageHide() { stop(false); }

    function onMessage(e) {
      var msg = e.data;
      if (!msg || done) return;
      if (msg.type === 'ready') {
        clearTimeout(timer);
        running = null;
        sync();
      } else if (msg.type === 'frame') {
        if (msg.pixels instanceof ArrayBuffer && msg.pixels.byteLength === FRAME_BYTES) {
          ctx.putImageData(new ImageData(new Uint8ClampedArray(msg.pixels), WIDTH, HEIGHT), 0, 0);
        }
      } else if (msg.type === 'error') {
        fail(msg.message);
      }
    }

    function onWorkerError() { fail('The game engine could not be loaded.'); }

    function stop(focusAnchor) {
      if (done) return;
      done = true;
      var hadFocus = document.activeElement === canvas;
      clearTimeout(timer);
      worker.removeEventListener('message', onMessage);
      worker.removeEventListener('error', onWorkerError);
      worker.removeEventListener('messageerror', onWorkerError);
      worker.terminate();
      canvas.removeEventListener('keydown', onKeyDown);
      canvas.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('focus', onFocus);
      canvas.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('blur', onVisibility);
      window.removeEventListener('focus', onVisibility);
      held.clear();
      refs.clear();

      if (canvas.parentNode) canvas.parentNode.removeChild(canvas);
      var frag = document.createDocumentFragment();
      originals.forEach(function (n) { frag.appendChild(n); });
      anchor.appendChild(frag);
      if (active === session) active = null;
      if (focusAnchor && hadFocus) anchor.focus({ preventScroll: true });
    }

    function fail(message) {
      if (done) return;
      failed.add(anchor);
      stop(true);
      announceFailure(anchor, message);
    }

    var session = { anchor: anchor, stop: stop, activate: function () { canvas.focus({ preventScroll: true }); sync(); } };

    // Listeners first so the initial focus drives the first pause/resume message.
    canvas.addEventListener('keydown', onKeyDown);
    canvas.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('focus', onFocus);
    canvas.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('blur', onVisibility);
    window.addEventListener('focus', onVisibility);
    worker.addEventListener('message', onMessage);
    worker.addEventListener('error', onWorkerError);
    worker.addEventListener('messageerror', onWorkerError);
    timer = setTimeout(function () { fail('The game took too long to start.'); }, LOAD_TIMEOUT_MS);

    originals.forEach(function (n) { anchor.removeChild(n); });
    anchor.appendChild(canvas);
    send({ type: 'init', wad: wad });
    session.activate();
    return session;
  }

  function announceFailure(anchor, message) {
    var node = document.createElement('span');
    node.setAttribute('role', 'status');
    node.setAttribute('style', HIDDEN_STYLE);
    anchor.parentNode.insertBefore(node, anchor.nextSibling);
    var text = 'Doom could not start' + (message ? ': ' + String(message).replace(/[.\s]+$/, '') : '') + '. The link works normally.';
    // Fill after insertion so assistive tech announces the change.
    setTimeout(function () { node.textContent = text; }, 100);
  }

  // One delegated listener, so badges added after load work too.
  function onClick(e) {
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    var target = e.target;
    var anchor = target && target.closest && target.closest('a[data-doom]');
    if (!anchor) return;

    if (active && active.anchor === anchor) {
      e.preventDefault();
      active.activate();
      return;
    }
    if (failed.has(anchor) || !anchor.querySelector('img') || !isSupported()) return;

    var previous = active;
    if (previous) previous.stop(false);
    try {
      active = launch(anchor);
    } catch (err) {
      failed.add(anchor);
      return;
    }
    e.preventDefault();
  }

  document.addEventListener('click', onClick);
})();
