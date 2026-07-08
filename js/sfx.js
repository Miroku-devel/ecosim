'use strict';

var SFX = {
    _ctx: null,
    _buffers: {},
    _sounds: {},
    _loops: {},
    _masterGain: null,
    _fadeDuration: 30,
    _canvas: null,
    _inited: false,
    _isFile: false,
    _muted: false,
    setMuted: function (val) {
        SFX._muted = val;
        if (SFX._masterGain) {
            SFX._masterGain.gain.value = val ? 0 : 1;
        }
        for (var key in SFX._loops) {
            var entry = SFX._loops[key];
            if (entry.audio) {
                entry.audio.muted = val;
            }
        }
    },
    init: function () {
        if (SFX._inited) return;
        SFX._inited = true;
        SFX._isFile = window.location.protocol === 'file:';
        try {
            var AC = window.AudioContext || window.webkitAudioContext;
            SFX._ctx = new AC();
            SFX._masterGain = SFX._ctx.createGain();
            SFX._masterGain.gain.value = 1;
            SFX._masterGain.connect(SFX._ctx.destination);
        } catch (e) {
            SFX._ctx = null;
        }
        function resume() {
            if (SFX._ctx && SFX._ctx.state === 'suspended') {
                SFX._ctx.resume();
            }
        }
        document.addEventListener('click', resume);
        document.addEventListener('touchstart', resume);
        document.addEventListener('keydown', resume);
    },
    _registry: {},
    load: function (name, path, opts) {
        opts = opts || {};
        SFX._registry[name] = { path: path, loaded: false, opts: opts };
        if (opts.lazy) return;
        SFX._doLoad(name, path);
    },
    _ensureLoaded: function (name) {
        var entry = SFX._registry[name];
        if (!entry || entry.loaded) return;
        entry.loaded = true;
        SFX._doLoad(name, entry.path);
    },
    _doLoad: function (name, path) {
        if (SFX._isFile) {
            if (!SFX._sounds[name]) {
                var a = new Audio(path);
                a.preload = 'auto';
                SFX._sounds[name] = a;
            }
            return Promise.resolve();
        }
        if (!SFX._ctx || SFX._buffers[name]) return Promise.resolve();
        return new Promise(function (resolve) {
            var xhr = new XMLHttpRequest();
            xhr.open('GET', path, true);
            xhr.responseType = 'arraybuffer';
            xhr.onload = function () {
                if (xhr.status === 200) {
                    SFX._ctx.decodeAudioData(xhr.response, function (buf) {
                        SFX._buffers[name] = buf;
                        resolve();
                    }, function () { resolve(); });
                } else {
                    resolve();
                }
            };
            xhr.onerror = function () { resolve(); };
            xhr.send();
        });
    },
    preloadAll: function () {
        var priority = ['bg', 'wind'];
        var promises = [];
        var i, name;
        for (i = 0; i < priority.length; i++) {
            name = priority[i];
            if (SFX._registry[name] && !SFX._registry[name].opts.lazy) {
                SFX._registry[name].loaded = true;
                promises.push(SFX._doLoad(name, SFX._registry[name].path));
            }
        }
        for (name in SFX._registry) {
            if (priority.indexOf(name) !== -1) continue;
            if (!SFX._registry[name].opts.lazy) {
                SFX._registry[name].loaded = true;
                promises.push(SFX._doLoad(name, SFX._registry[name].path));
            }
        }
        return Promise.all(promises);
    },
    _getCanvas: function () {
        if (!SFX._canvas) {
            SFX._canvas = document.getElementById('c');
        }
        return SFX._canvas;
    },
    _visWeight: function (wx, wy) {
        var cam = ECOSIM.Renderer.cam;
        var canvas = SFX._getCanvas();
        if (!canvas) return 0;
        var halfW = (canvas.width / 2) / cam.z;
        var halfH = (canvas.height / 2) / cam.z;
        var dx = Math.abs(wx - cam.x);
        var dy = Math.abs(wy - cam.y);
        var margin = 40 / cam.z;
        if (dx > halfW + margin || dy > halfH + margin) return 0;
        var edgeX = Math.max(0, (dx - halfW * 0.3) / (halfW * 0.7));
        var edgeY = Math.max(0, (dy - halfH * 0.3) / (halfH * 0.7));
        return Math.max(0, 1 - Math.max(edgeX, edgeY));
    },
    _audible: function (wx, wy) {
        var cam = ECOSIM.Renderer.cam;
        var vol;
        if (cam.z <= 0.25) {
            vol = 0;
        } else if (cam.z >= 3.0) {
            vol = 1.0;
        } else {
            vol = (cam.z - 0.25) / (3.0 - 0.25);
        }
        return vol * vol * SFX._visWeight(wx, wy);
    },
    _audibleWind: function (wx, wy) {
        var cam = ECOSIM.Renderer.cam;
        var vol;
        if (cam.z >= 0.25) {
            vol = 0;
        } else if (cam.z <= 0.15) {
            vol = 1.0;
        } else {
            vol = Math.max(0, 1 - (cam.z - 0.15) / (0.25 - 0.15));
        }
        return vol * SFX._visWeight(wx, wy);
    },
    play: function (name, wx, wy) {
        var vol = SFX._audible(wx, wy);
        if (vol <= 0) return;
        SFX._ensureLoaded(name);
        if (!SFX._isFile && SFX._ctx && SFX._buffers[name]) {
            var source = SFX._ctx.createBufferSource();
            source.buffer = SFX._buffers[name];
            var gain = SFX._ctx.createGain();
            gain.gain.value = vol;
            source.connect(gain);
            gain.connect(SFX._masterGain);
            source.start(0);
            source.onended = function () {
                source.disconnect();
                gain.disconnect();
            };
            return;
        }
        var a = SFX._sounds[name];
        if (!a) return;
        a.volume = Math.max(0, Math.min(1, vol));
        a.muted = SFX._muted;
        a.currentTime = 0;
        a.play().catch(function () {});
    },
    playUI: function (name) {
        SFX._ensureLoaded(name);
        if (!SFX._isFile && SFX._ctx && SFX._buffers[name]) {
            var source = SFX._ctx.createBufferSource();
            source.buffer = SFX._buffers[name];
            var gain = SFX._ctx.createGain();
            gain.gain.value = 1;
            source.connect(gain);
            gain.connect(SFX._masterGain);
            source.start(0);
            source.onended = function () {
                source.disconnect();
                gain.disconnect();
            };
            return;
        }
        var a = SFX._sounds[name];
        if (!a) return;
        a.volume = 1;
        a.muted = SFX._muted;
        a.currentTime = 0;
        a.play().catch(function () {});
    },
    startLoop: function (key, name, wx, wy, audibleFn) {
        audibleFn = audibleFn || SFX._audible;
        var existing = SFX._loops[key];
        if (existing) {
            if (existing.state === 'fadeout') {
                var vol = (existing.audibleFn || SFX._audible)(wx, wy);
                if (vol > 0) {
                    existing.state = 'fadein';
                    existing.fadeTimer = existing.fadeDuration - existing.fadeTimer;
                }
            }
            existing.volTarget = (existing.audibleFn || SFX._audible)(wx, wy);
            if (existing.volTarget <= 0 && existing.state !== 'fadeout') {
                existing.state = 'fadeout';
                existing.fadeTimer = 0;
            }
            return;
        }
        if (wx === undefined) return;
        var vol = audibleFn(wx, wy);
        if (vol <= 0) return;
        if (SFX._ctx && SFX._ctx.state === 'suspended') return;
        SFX._ensureLoaded(name);
        if (!SFX._isFile && SFX._ctx && SFX._buffers[name]) {
            var source = SFX._ctx.createBufferSource();
            source.buffer = SFX._buffers[name];
            source.loop = true;
            var gain = SFX._ctx.createGain();
            gain.gain.value = 0;
            source.connect(gain);
            gain.connect(SFX._masterGain);
            source.start(0);
            SFX._loops[key] = {
                source: source,
                gain: gain,
                state: 'fadein',
                fadeTimer: 0,
                fadeDuration: SFX._fadeDuration,
                volTarget: vol,
                audibleFn: audibleFn
            };
            return;
        }
        var a = SFX._sounds[name];
        if (!a) return;
        var loop = a.cloneNode();
        loop.loop = true;
        loop.volume = 0;
        loop.muted = SFX._muted;
        var entry = {
            audio: loop,
            state: 'fadein',
            fadeTimer: 0,
            fadeDuration: SFX._fadeDuration,
            volTarget: vol,
            audibleFn: audibleFn
        };
        SFX._loops[key] = entry;
        var p = loop.play();
        if (p) p.catch(function () {});
    },
    stopLoop: function (key) {
        var entry = SFX._loops[key];
        if (!entry) return;
        if (entry.state === 'fadeout') return;
        entry.state = 'fadeout';
        entry.fadeTimer = 0;
    },
    tick: function (dt) {
        for (var key in SFX._loops) {
            var entry = SFX._loops[key];
            entry.fadeTimer += dt;
            var t = entry.fadeTimer / entry.fadeDuration;
            var vol;
            if (entry.state === 'fadein') {
                if (t >= 1) { entry.state = 'playing'; vol = entry.volTarget; }
                else vol = entry.volTarget * t;
            } else if (entry.state === 'fadeout') {
                vol = entry.volTarget * Math.max(0, 1 - t);
                if (t >= 1) {
                    if (entry.source) {
                        try { entry.source.stop(0); } catch (e) {}
                        entry.source.disconnect();
                        entry.gain.disconnect();
                    } else if (entry.audio) {
                        entry.audio.pause();
                        entry.audio.currentTime = 0;
                    }
                    delete SFX._loops[key];
                    continue;
                }
            } else {
                vol = entry.volTarget;
            }
            vol = Math.max(0, Math.min(1, vol));
            if (entry.gain) {
                entry.gain.gain.value = vol;
            } else if (entry.audio) {
                entry.audio.volume = vol;
            }
        }
    }
};
SFX.init();
SFX.load('c_eat', 'sfx/c_eat.ogg');
SFX.load('e_eat', 'sfx/e_eat.ogg');
SFX.load('spit', 'sfx/spit.ogg');
SFX.load('trail', 'sfx/trail.ogg');
SFX.load('hit', 'sfx/hit.ogg');
SFX.load('lead', 'sfx/lead.ogg');
SFX.load('ice', 'sfx/ice.ogg');
SFX.load('bg', 'sfx/bg.ogg');
SFX.load('wind', 'sfx/wind.ogg');
SFX.load('btn', 'sfx/btn.ogg');
ECOSIM.SFX = SFX;
