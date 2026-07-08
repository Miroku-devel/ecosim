'use strict';

var Renderer = (function () {
    var gl;
    var canvas;
    var cam = { x: 1500, y: 1500, z: CONST.DEFAULT_ZOOM };
    var _sortFrame = 0;
    var _sortedHerb = [];
    var _sortedCarn = [];
    var _aliveBuf = [];
    var _aliveBuf2 = [];
    var _l2wResult1 = { x: 0, y: 0 };
    var _l2wResult2 = { x: 0, y: 0 };
    var _l2wToggle = false;
    var _creatureColors = new WeakMap();
    function _getCachedColors(c) {
        var cached = _creatureColors.get(c);
        if (cached && cached.gen === c.gen) return cached;
        var d = c.dna;
        var legColor = [d.r * 220, d.g * 220, d.b * 220];
        var earColor = [d.r * 180, d.g * 180, d.b * 180];
        var noseColor = [d.r * 150 + 50, d.g * 100 + 30, d.b * 80 + 20];
        var bodyR = d.r * 255, bodyG = d.g * 255, bodyB = d.b * 255;
        var result = { gen: c.gen, legColor: legColor, earColor: earColor, noseColor: noseColor, bodyR: bodyR, bodyG: bodyG, bodyB: bodyB };
        _creatureColors.set(c, result);
        return result;
    }
    var MAX_SPRITES = 4000, MAX_LINES = 2000, MAX_GLOWS = 500, MAX_ICES = 500, MAX_TRAIL_VERTS = 8000, SF = 13, LF = 6, GF = 11, IF = 11, TF = 8;
    var spriteData;
    var lineData;
    var glowData;
    var iceData;
    var trailData;
    var trailCache;
    var trailCacheVerts = 0;
    var trailRebuildSkip = 0;
    var spriteVerts = 0;
    var lineVerts = 0;
    var glowVerts = 0;
    var iceVerts = 0;
    var trailVerts = 0;
    var spriteBuf;
    var lineBuf;
    var glowBuf;
    var iceBuf;
    var trailBuf;
    var progSprite;
    var progLine;
    var progGlow;
    var progIce;
    var progTrail;
    var uIceView;
    var uIceCam;
    var uIceZoom;
    var uIceTime;
    var aIcePos;
    var aIceCol;
    var aIceCtr;
    var aIceRot;
    var aIceScl;
    var uSprView;
    var uSprCam;
    var uSprZoom;
    var uSprTex;
    var aSprPos;
    var aSprTex;
    var aSprCol;
    var aSprCtr;
    var aSprRot;
    var aSprScl;
    var uLinView;
    var uLinCam;
    var uLinZoom;
    var aLinPos;
    var aLinCol;
    var uGlowView;
    var uGlowCam;
    var uGlowZoom;
    var aGlowPos;
    var aGlowCol;
    var aGlowCtr;
    var aGlowRot;
    var aGlowScl;
    var uTrailView;
    var uTrailCam;
    var uTrailZoom;
    var uTrailTime;
    var aTrailPos;
    var aTrailUv;
    var aTrailCol;
    var atlasTex = null;
    var R = {};
    var AS = 512;
    var fbo;
    var fboTex;
    var fboW = 0;
    var fboH = 0;
    var fboTemp;
    var fboTempTex;
    var fboBlur;
    var fboBlurTex;
    var progCloud;
    var uCloudTime;
    var uCloudRes;
    var uCloudFade;
    var uCloudScale;
    var aCloudPos;
    var cloudBuf;
    var progBlur;
    var uBlurScene;
    var uBlurKernel;
    var uBlurDimension;
    var uBlurDir;
    var aBlurPos;
    var blurQuad;
    var progMix;
    var uMixOrig;
    var uMixBlur;
    var uMixCenter;
    var uMixIntensity;
    var aMixPos;
    var blurKernel;
    var _rewardCanvas = null;
    var _rewardCtx = null;
    function compileShader(type, src) {
        var s = gl.createShader(type);
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
            console.error(gl.getShaderInfoLog(s));
            gl.deleteShader(s);
            return null;
        }
        return s;
    }
    function createProgram(vsSrc, fsSrc) {
        var vs = compileShader(gl.VERTEX_SHADER, vsSrc);
        var fs = compileShader(gl.FRAGMENT_SHADER, fsSrc);
        if (!vs || !fs) {
            console.error('Shader compilation failed, program not created');
            return null;
        }
        var p = gl.createProgram();
        gl.attachShader(p, vs);
        gl.attachShader(p, fs);
        gl.linkProgram(p);
        if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
            console.error(gl.getProgramInfoLog(p));
            return null;
        }
        return p;
    }
    function defRegion(name, x, y, w, h, draw) {
        var c = document.createElement('canvas');
        c.width = w; c.height = h;
        var cx = c.getContext('2d');
        cx.save();
        cx.translate(w / 2, h / 2);
        draw(cx, w, h);
        cx.restore();
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, atlasTex);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, gl.RGBA, gl.UNSIGNED_BYTE, c);
        R[name] = { u: x / AS, v: y / AS, w: w / AS, h: h / AS };
    }
    function initAtlas() {
        atlasTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, atlasTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, AS, AS, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(AS * AS * 4));
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        defRegion('herbBody', 0, 0, 64, 64, function (ctx, w, h) {
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.arc(0, 0, 28, 0, Math.PI * 2);
            ctx.fill();
        });
        defRegion('carnBody', 64, 0, 64, 64, function (ctx, w, h) {
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.moveTo(30, 0);
            ctx.lineTo(10, -26);
            ctx.lineTo(-22, -18);
            ctx.lineTo(-22, 18);
            ctx.lineTo(10, 26);
            ctx.closePath();
            ctx.fill();
        });
        defRegion('carnOutline', 128, 0, 64, 64, function (ctx, w, h) {
            ctx.strokeStyle = '#ff3c1e';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(30, 0);
            ctx.lineTo(10, -26);
            ctx.lineTo(-22, -18);
            ctx.lineTo(-22, 18);
            ctx.lineTo(10, 26);
            ctx.closePath();
            ctx.stroke();
        });
        defRegion('eye', 192, 0, 32, 32, function (ctx, w, h) {
            ctx.fillStyle = '#dce6f0';
            ctx.beginPath();
            ctx.arc(0, 0, 13, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#0a0f19';
            ctx.beginPath();
            ctx.arc(4, 0, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.6)';
            ctx.beginPath();
            ctx.arc(-3, -3, 3, 0, Math.PI * 2);
            ctx.fill();
        });
        defRegion('food', 224, 0, 32, 32, function (ctx, w, h) {
            ctx.fillStyle = '#50c850';
            ctx.fillRect(-12, -12, 24, 24);
        });
        defRegion('pheromone', 256, 0, 32, 32, function (ctx, w, h) {
            var g = ctx.createRadialGradient(0, 0, 0, 0, 0, 14);
            g.addColorStop(0, 'rgba(200,150,255,1)');
            g.addColorStop(0.85, 'rgba(200,150,255,1)');
            g.addColorStop(1, 'rgba(200,150,255,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(0, 0, 14, 0, Math.PI * 2);
            ctx.fill();
        });
        defRegion('poison', 288, 0, 32, 32, function (ctx, w, h) {
            var g = ctx.createRadialGradient(0, 0, 0, 0, 0, 14);
            g.addColorStop(0, 'rgba(255,255,255,1)');
            g.addColorStop(0.85, 'rgba(255,255,255,1)');
            g.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(0, 0, 14, 0, Math.PI * 2);
            ctx.fill();
        });
        defRegion('ear', 0, 64, 24, 24, function (ctx, w, h) {
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.ellipse(0, 0, 7, 10, 0, 0, Math.PI * 2);
            ctx.fill();
        });
        defRegion('nose', 24, 64, 24, 24, function (ctx, w, h) {
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.ellipse(0, 0, 7, 5, 0, 0, Math.PI * 2);
            ctx.fill();
        });
        defRegion('mouth', 48, 64, 24, 24, function (ctx, w, h) {
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 2;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.arc(9, 0, 5, -0.4, 0.4);
            ctx.stroke();
        });
        defRegion('gender', 96, 64, 16, 16, function (ctx, w, h) {
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.arc(0, 0, 5, 0, Math.PI * 2);
            ctx.fill();
        });
        defRegion('carry', 112, 64, 16, 16, function (ctx, w, h) {
            ctx.fillStyle = '#fff';
            ctx.fillRect(-6, -6, 12, 12);
        });
        defRegion('hpBg', 128, 64, 64, 16, function (ctx, w, h) {
            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(-32, -8, 64, 16);
        });
        defRegion('hpFill', 192, 64, 64, 16, function (ctx, w, h) {
            ctx.fillStyle = '#fff';
            ctx.fillRect(-32, -8, 64, 16);
        });
        gl.bindTexture(gl.TEXTURE_2D, null);
    }
    function initFBO() {
        fbo = gl.createFramebuffer();
        fboTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, fboTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboTex, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        fboW = canvas.width;
        fboH = canvas.height;
        fboTemp = gl.createFramebuffer();
        fboTempTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, fboTempTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fboTemp);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboTempTex, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        fboBlur = gl.createFramebuffer();
        fboBlurTex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, fboBlurTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fboBlur);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fboBlurTex, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        blurQuad = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, blurQuad);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
            -1, -1, 1, -1, 1, 1,
            -1, -1, 1, 1, -1, 1
        ]), gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        var sigma = 1.5, halfSize = 11;
        blurKernel = new Float32Array(halfSize);
        var sum = 0, SS2 = sigma * sigma * 2;
        blurKernel[0] = 1; sum = 1;
        for (var x = 1; x < halfSize; x++) {
            var r = Math.exp(-(x * x) / SS2);
            blurKernel[x] = r;
            sum += r * 2;
        }
        for (var i = 0; i < halfSize; i++) blurKernel[i] /= sum;
        progBlur = createProgram(blurVertSrc, blurFragSrc);
        gl.useProgram(progBlur);
        uBlurScene = gl.getUniformLocation(progBlur, 'u_scene');
        uBlurKernel = gl.getUniformLocation(progBlur, 'u_kernel');
        uBlurDimension = gl.getUniformLocation(progBlur, 'u_imageDimension');
        uBlurDir = gl.getUniformLocation(progBlur, 'u_direction');
        aBlurPos = gl.getAttribLocation(progBlur, 'a_pos');
        gl.useProgram(null);
        progMix = createProgram(blurVertSrc, mixFragSrc);
        gl.useProgram(progMix);
        uMixOrig = gl.getUniformLocation(progMix, 'u_original');
        uMixBlur = gl.getUniformLocation(progMix, 'u_blurred');
        uMixCenter = gl.getUniformLocation(progMix, 'u_center');
        uMixIntensity = gl.getUniformLocation(progMix, 'u_intensity');
        aMixPos = gl.getAttribLocation(progMix, 'a_pos');
        gl.useProgram(null);
    }
    function _showWebGLError() {
        var el = document.getElementById('loading');
        if (el) {
            el.innerHTML = '<div style="color:#ff4444;padding:40px;text-align:center;font-family:sans-serif">' +
                '<h2>WebGL required</h2>' +
                '<p>Ecosim requires WebGL 2.0 to render. Your browser or device does not support it.</p>' +
                '<p style="font-size:12px;color:#8899aa;margin-top:20px">Try a modern browser like Firefox, Chrome or Safari.</p>' +
                '</div>';
            el.style.display = 'flex';
        }
    }
    function init() {
        canvas = document.getElementById('c');
        gl = canvas.getContext('webgl2', { alpha: false, antialias: true });
        if (!gl) {
            _showWebGLError();
            return false;
        }
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        resize();
        progSprite = createProgram(spriteVertSrc, spriteFragSrc);
        gl.useProgram(progSprite);
        uSprView = gl.getUniformLocation(progSprite, 'u_view');
        uSprCam = gl.getUniformLocation(progSprite, 'u_cam');
        uSprZoom = gl.getUniformLocation(progSprite, 'u_zoom');
        uSprTex = gl.getUniformLocation(progSprite, 'u_tex');
        aSprPos = gl.getAttribLocation(progSprite, 'a_pos');
        aSprTex = gl.getAttribLocation(progSprite, 'a_tex');
        aSprCol = gl.getAttribLocation(progSprite, 'a_col');
        aSprCtr = gl.getAttribLocation(progSprite, 'a_ctr');
        aSprRot = gl.getAttribLocation(progSprite, 'a_rot');
        aSprScl = gl.getAttribLocation(progSprite, 'a_scl');
        progLine = createProgram(lineVertSrc, lineFragSrc);
        gl.useProgram(progLine);
        uLinView = gl.getUniformLocation(progLine, 'u_view');
        uLinCam = gl.getUniformLocation(progLine, 'u_cam');
        uLinZoom = gl.getUniformLocation(progLine, 'u_zoom');
        aLinPos = gl.getAttribLocation(progLine, 'a_pos');
        aLinCol = gl.getAttribLocation(progLine, 'a_col');
        progGlow = createProgram(glowVertSrc, glowFragSrc);
        gl.useProgram(progGlow);
        uGlowView = gl.getUniformLocation(progGlow, 'u_view');
        uGlowCam = gl.getUniformLocation(progGlow, 'u_cam');
        uGlowZoom = gl.getUniformLocation(progGlow, 'u_zoom');
        aGlowPos = gl.getAttribLocation(progGlow, 'a_pos');
        aGlowCol = gl.getAttribLocation(progGlow, 'a_col');
        aGlowCtr = gl.getAttribLocation(progGlow, 'a_ctr');
        aGlowRot = gl.getAttribLocation(progGlow, 'a_rot');
        aGlowScl = gl.getAttribLocation(progGlow, 'a_scl');
        progIce = createProgram(iceVertSrc, iceFragSrc);
        gl.useProgram(progIce);
        uIceView = gl.getUniformLocation(progIce, 'u_view');
        uIceCam = gl.getUniformLocation(progIce, 'u_cam');
        uIceZoom = gl.getUniformLocation(progIce, 'u_zoom');
        uIceTime = gl.getUniformLocation(progIce, 'u_time');
        aIcePos = gl.getAttribLocation(progIce, 'a_pos');
        aIceCol = gl.getAttribLocation(progIce, 'a_col');
        aIceCtr = gl.getAttribLocation(progIce, 'a_ctr');
        aIceRot = gl.getAttribLocation(progIce, 'a_rot');
        aIceScl = gl.getAttribLocation(progIce, 'a_scl');
        gl.useProgram(null);
        progTrail = createProgram(trailVertSrc, trailFragSrc);
        gl.useProgram(progTrail);
        uTrailView = gl.getUniformLocation(progTrail, 'u_view');
        uTrailCam = gl.getUniformLocation(progTrail, 'u_cam');
        uTrailZoom = gl.getUniformLocation(progTrail, 'u_zoom');
        uTrailTime = gl.getUniformLocation(progTrail, 'u_time');
        aTrailPos = gl.getAttribLocation(progTrail, 'a_pos');
        aTrailUv = gl.getAttribLocation(progTrail, 'a_uv');
        aTrailCol = gl.getAttribLocation(progTrail, 'a_col');
        gl.useProgram(null);
        progCloud = createProgram(cloudVertSrc, cloudFragSrc);
        gl.useProgram(progCloud);
        uCloudTime = gl.getUniformLocation(progCloud, 'u_time');
        uCloudRes = gl.getUniformLocation(progCloud, 'u_res');
        uCloudFade = gl.getUniformLocation(progCloud, 'u_fade');
        uCloudScale = gl.getUniformLocation(progCloud, 'u_scale');
        aCloudPos = gl.getAttribLocation(progCloud, 'a_pos');
        cloudBuf = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, cloudBuf);
        var cloudVerts = new Float32Array([-1,-1, 1,-1, 1,1, -1,-1, 1,1, -1,1]);
        gl.bufferData(gl.ARRAY_BUFFER, cloudVerts, gl.STATIC_DRAW);
        gl.useProgram(null);
        var sb = MAX_SPRITES * 6 * SF, lb = MAX_LINES * 2 * LF, gb = MAX_GLOWS * 6 * GF, ib = MAX_ICES * 6 * IF, tb = MAX_TRAIL_VERTS * TF;
        spriteData = new Float32Array(sb);
        lineData = new Float32Array(lb);
        glowData = new Float32Array(gb);
        iceData = new Float32Array(ib);
        trailData = new Float32Array(tb);
        trailCache = new Float32Array(tb);
        spriteBuf = gl.createBuffer();
        lineBuf = gl.createBuffer();
        glowBuf = gl.createBuffer();
        iceBuf = gl.createBuffer();
        trailBuf = gl.createBuffer();
        initAtlas();
        initFBO();
        _rewardCanvas = document.createElement('canvas');
        _rewardCanvas.id = 'reward-canvas';
        _rewardCtx = _rewardCanvas.getContext('2d');
        _rewardCanvas.width = canvas.width;
        _rewardCanvas.height = canvas.height;
        document.body.appendChild(_rewardCanvas);
        window.addEventListener('resize', resize);
        window.addEventListener('orientationchange', function () {
            setTimeout(resize, 150);
        });
        return true;
    }
    function resize() {
        canvas.width = document.documentElement.clientWidth;
        canvas.height = document.documentElement.clientHeight;
        if (gl) {
            gl.viewport(0, 0, canvas.width, canvas.height);
            if (fboTex) {
                gl.bindTexture(gl.TEXTURE_2D, fboTex);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
                gl.bindTexture(gl.TEXTURE_2D, fboTempTex);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
                gl.bindTexture(gl.TEXTURE_2D, fboBlurTex);
                gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, canvas.width, canvas.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
                fboW = canvas.width;
                fboH = canvas.height;
            }
        }
        if (_rewardCanvas) {
            _rewardCanvas.width = canvas.width;
            _rewardCanvas.height = canvas.height;
        }
    }
    function screenToWorld(sx, sy) {
        return {
            x: (sx - canvas.width / 2) / cam.z + cam.x,
            y: (sy - canvas.height / 2) / cam.z + cam.y,
        };
    }
    function updateRewardLabels(herbivores, carnivores) {
        if (!_rewardCtx) return;
        if (!ECOSIM.nnEnabled) return;
        var z = cam.z, cx = cam.x, cy = cam.y;
        var w2 = canvas.width / 2, h2 = canvas.height / 2;
        var vx1 = cx - w2 / z - 40, vy1 = cy - h2 / z - 40;
        var vx2 = cx + w2 / z + 40, vy2 = cy + h2 / z + 40;
        var ctx = _rewardCtx;
        ctx.font = '9px Michroma, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        function process(c) {
            if (!c.alive || !c.brain || c.x < vx1 || c.x > vx2 || c.y < vy1 || c.y > vy2) return;
            if (c._lastReward === undefined) return;
            var sx = (c.x - cx) * z + w2;
            var sy = (c.y - cy) * z + h2;
            var r = c._lastReward;
            var text = 'R:' + (r >= 0 ? '+' : '') + r.toFixed(2);
            var color = r > 0.1 ? '#5f5' : r < -0.1 ? '#f55' : '#aaa';
            var ty = sy - c.currentSize * z - 8;
            var tw = ctx.measureText(text).width;
            ctx.fillStyle = 'rgba(0,0,0,0.55)';
            ctx.fillRect(sx - tw / 2 - 3, ty - 10, tw + 6, 13);
            ctx.fillStyle = color;
            ctx.fillText(text, sx, ty);
        }
        for (var i = 0; i < herbivores.length; i++) process(herbivores[i]);
        for (var i = 0; i < carnivores.length; i++) process(carnivores[i]);
    }
    function addSprite(reg, x, y, angle, sx, sy, r, g, b, a) {
        if (spriteVerts + 6 > MAX_SPRITES * 6) return;
        var i = spriteVerts * SF, d = spriteData;
        var u0 = reg.u, v0 = reg.v, u1 = reg.u + reg.w, v1 = reg.v + reg.h;
        function v(lx, ly, tu, tv) {
            d[i++] = lx; d[i++] = ly;
            d[i++] = tu; d[i++] = tv;
            d[i++] = r; d[i++] = g; d[i++] = b; d[i++] = a;
            d[i++] = x; d[i++] = y;
            d[i++] = angle;
            d[i++] = sx; d[i] = sy; i++;
        }
        v(-0.5, -0.5, u0, v1);
        v(0.5, -0.5, u1, v1);
        v(0.5, 0.5, u1, v0);
        v(-0.5, -0.5, u0, v1);
        v(0.5, 0.5, u1, v0);
        v(-0.5, 0.5, u0, v0);
        spriteVerts += 6;
    }
    function addLine(x1, y1, x2, y2, r, g, b, a) {
        if (lineVerts + 2 > MAX_LINES * 2) return;
        var i = lineVerts * LF, d = lineData;
        d[i++] = x1; d[i++] = y1;
        d[i++] = r; d[i++] = g; d[i++] = b; d[i++] = a;
        d[i++] = x2; d[i++] = y2;
        d[i++] = r; d[i++] = g; d[i] = b; d[i + 1] = a;
        lineVerts += 2;
    }
    function addGlow(x, y, angle, sx, sy, r, g, b, a) {
        if (glowVerts + 6 > MAX_GLOWS * 6) return;
        var i = glowVerts * GF, d = glowData;
        function v(lx, ly) {
            d[i++] = lx; d[i++] = ly;
            d[i++] = r; d[i++] = g; d[i++] = b; d[i++] = a;
            d[i++] = x; d[i++] = y;
            d[i++] = angle;
            d[i++] = sx; d[i] = sy; i++;
        }
        v(-0.5, -0.5);
        v(0.5, -0.5);
        v(0.5, 0.5);
        v(-0.5, -0.5);
        v(0.5, 0.5);
        v(-0.5, 0.5);
        glowVerts += 6;
    }
    function addIce(x, y, angle, sx, sy, r, g, b, a) {
        if (iceVerts + 6 > MAX_ICES * 6) return;
        var i = iceVerts * IF, d = iceData;
        function v(lx, ly) {
            d[i++] = lx; d[i++] = ly;
            d[i++] = r; d[i++] = g; d[i++] = b; d[i++] = a;
            d[i++] = x; d[i++] = y;
            d[i++] = angle;
            d[i++] = sx; d[i] = sy; i++;
        }
        v(-0.5, -0.5);
        v(0.5, -0.5);
        v(0.5, 0.5);
        v(-0.5, -0.5);
        v(0.5, 0.5);
        v(-0.5, 0.5);
        iceVerts += 6;
    }
    function flushSprites() {
        if (spriteVerts === 0) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, spriteBuf);
        gl.bufferData(gl.ARRAY_BUFFER, spriteData.subarray(0, spriteVerts * SF), gl.DYNAMIC_DRAW);
        gl.useProgram(progSprite);
        var st = SF * 4;
        gl.uniform2f(uSprView, canvas.width, canvas.height);
        gl.uniform2f(uSprCam, cam.x, cam.y);
        gl.uniform1f(uSprZoom, cam.z);
        gl.uniform1i(uSprTex, 0);
        gl.enableVertexAttribArray(aSprPos);
        gl.vertexAttribPointer(aSprPos, 2, gl.FLOAT, false, st, 0);
        gl.enableVertexAttribArray(aSprTex);
        gl.vertexAttribPointer(aSprTex, 2, gl.FLOAT, false, st, 8);
        gl.enableVertexAttribArray(aSprCol);
        gl.vertexAttribPointer(aSprCol, 4, gl.FLOAT, false, st, 16);
        gl.enableVertexAttribArray(aSprCtr);
        gl.vertexAttribPointer(aSprCtr, 2, gl.FLOAT, false, st, 32);
        gl.enableVertexAttribArray(aSprRot);
        gl.vertexAttribPointer(aSprRot, 1, gl.FLOAT, false, st, 40);
        gl.enableVertexAttribArray(aSprScl);
        gl.vertexAttribPointer(aSprScl, 2, gl.FLOAT, false, st, 44);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, atlasTex);
        gl.drawArrays(gl.TRIANGLES, 0, spriteVerts);
        spriteVerts = 0;
    }
    function flushLines() {
        if (lineVerts === 0) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
        gl.bufferData(gl.ARRAY_BUFFER, lineData.subarray(0, lineVerts * LF), gl.DYNAMIC_DRAW);
        gl.useProgram(progLine);
        var st = LF * 4;
        gl.uniform2f(uLinView, canvas.width, canvas.height);
        gl.uniform2f(uLinCam, cam.x, cam.y);
        gl.uniform1f(uLinZoom, cam.z);
        gl.enableVertexAttribArray(aLinPos);
        gl.vertexAttribPointer(aLinPos, 2, gl.FLOAT, false, st, 0);
        gl.enableVertexAttribArray(aLinCol);
        gl.vertexAttribPointer(aLinCol, 4, gl.FLOAT, false, st, 8);
        gl.drawArrays(gl.LINES, 0, lineVerts);
        lineVerts = 0;
    }
    function flushGlows() {
        if (glowVerts === 0) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, glowBuf);
        gl.bufferData(gl.ARRAY_BUFFER, glowData.subarray(0, glowVerts * GF), gl.DYNAMIC_DRAW);
        gl.useProgram(progGlow);
        var st = GF * 4;
        gl.uniform2f(uGlowView, canvas.width, canvas.height);
        gl.uniform2f(uGlowCam, cam.x, cam.y);
        gl.uniform1f(uGlowZoom, cam.z);
        gl.enableVertexAttribArray(aGlowPos);
        gl.vertexAttribPointer(aGlowPos, 2, gl.FLOAT, false, st, 0);
        gl.enableVertexAttribArray(aGlowCol);
        gl.vertexAttribPointer(aGlowCol, 4, gl.FLOAT, false, st, 8);
        gl.enableVertexAttribArray(aGlowCtr);
        gl.vertexAttribPointer(aGlowCtr, 2, gl.FLOAT, false, st, 24);
        gl.enableVertexAttribArray(aGlowRot);
        gl.vertexAttribPointer(aGlowRot, 1, gl.FLOAT, false, st, 32);
        gl.enableVertexAttribArray(aGlowScl);
        gl.vertexAttribPointer(aGlowScl, 2, gl.FLOAT, false, st, 36);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.drawArrays(gl.TRIANGLES, 0, glowVerts);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        glowVerts = 0;
    }
    function flushIces(tick) {
        if (iceVerts === 0) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, iceBuf);
        gl.bufferData(gl.ARRAY_BUFFER, iceData.subarray(0, iceVerts * IF), gl.DYNAMIC_DRAW);
        gl.useProgram(progIce);
        var st = IF * 4;
        gl.uniform2f(uIceView, canvas.width, canvas.height);
        gl.uniform2f(uIceCam, cam.x, cam.y);
        gl.uniform1f(uIceZoom, cam.z);
        gl.uniform1f(uIceTime, tick);
        gl.enableVertexAttribArray(aIcePos);
        gl.vertexAttribPointer(aIcePos, 2, gl.FLOAT, false, st, 0);
        gl.enableVertexAttribArray(aIceCol);
        gl.vertexAttribPointer(aIceCol, 4, gl.FLOAT, false, st, 8);
        gl.enableVertexAttribArray(aIceCtr);
        gl.vertexAttribPointer(aIceCtr, 2, gl.FLOAT, false, st, 24);
        gl.enableVertexAttribArray(aIceRot);
        gl.vertexAttribPointer(aIceRot, 1, gl.FLOAT, false, st, 32);
        gl.enableVertexAttribArray(aIceScl);
        gl.vertexAttribPointer(aIceScl, 2, gl.FLOAT, false, st, 36);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.drawArrays(gl.TRIANGLES, 0, iceVerts);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        iceVerts = 0;
    }
    function addTrailVerts(x, y, u, v, a, r, g, b) {
        var off = trailVerts * TF;
        trailData[off] = x;
        trailData[off + 1] = y;
        trailData[off + 2] = u;
        trailData[off + 3] = v;
        trailData[off + 4] = r;
        trailData[off + 5] = g;
        trailData[off + 6] = b;
        trailData[off + 7] = a;
        trailVerts++;
    }
    function buildTrailGeometry() {
        trailRebuildSkip++;
        if (trailRebuildSkip < 3 && trailCacheVerts > 0) {
            trailData.set(trailCache.subarray(0, trailCacheVerts * TF));
            trailVerts = trailCacheVerts;
            return;
        }
        trailRebuildSkip = 0;
        trailVerts = 0;
        var r = 0.863, g = 0.784, b = 0.196;
        ECOSIM.TrailSystem.forEachTrail( function (trail, creature) {
            var n = trail.count;
            if (n < 2) return;
            var start = (trail.head - n + trail.maxLen) % trail.maxLen;
            var tw = ECOSIM.TrailSystem.trailWidth;
            var headW = tw * (0.3 + creature.currentSize * 0.06);
            var tailW = tw * 0.3;
            for (var i = 0; i < n - 1; i++) {
                if (trailVerts + 6 > MAX_TRAIL_VERTS) break;
                var p0 = trail.buf[(start + i) % trail.maxLen], p1 = trail.buf[(start + i + 1) % trail.maxLen];
                var prog0 = i / (n - 1);
                var prog1 = (i + 1) / (n - 1);
                var w0 = tailW + (headW - tailW) * prog0;
                var w1 = tailW + (headW - tailW) * prog1;
                var dx = p1.x - p0.x, dy = p1.y - p0.y;
                var len = Math.sqrt(dx * dx + dy * dy);
                if (len < 0.001) continue;
                var nx = -dy / len, ny = dx / len;
                var trailFade = trail.fadeTimer > 0 ? ECOSIM.fadeOut(trail.fadeTimer, CONST.TRAIL_FADE_DURATION) : 1;
                var a0 = (0.3 + prog0 * 0.7) * trailFade, a1 = (0.3 + prog1 * 0.7) * trailFade;
                var lx0 = p0.x - nx * w0, ly0 = p0.y - ny * w0;
                var rx0 = p0.x + nx * w0, ry0 = p0.y + ny * w0;
                var lx1 = p1.x - nx * w1, ly1 = p1.y - ny * w1;
                var rx1 = p1.x + nx * w1, ry1 = p1.y + ny * w1;
                addTrailVerts(lx0, ly0, prog0, -1, a0, r, g, b);
                addTrailVerts(rx0, ry0, prog0, 1, a0, r, g, b);
                addTrailVerts(lx1, ly1, prog1, -1, a1, r, g, b);
                addTrailVerts(rx0, ry0, prog0, 1, a0, r, g, b);
                addTrailVerts(rx1, ry1, prog1, 1, a1, r, g, b);
                addTrailVerts(lx1, ly1, prog1, -1, a1, r, g, b);
            }
        });
        var byteLen = trailVerts * TF;
        trailCache.set(trailData.subarray(0, byteLen));
        trailCacheVerts = trailVerts;
    }
    function flushTrails(tick) {
        if (trailVerts === 0) return;
        gl.bindBuffer(gl.ARRAY_BUFFER, trailBuf);
        gl.bufferData(gl.ARRAY_BUFFER, trailData.subarray(0, trailVerts * TF), gl.DYNAMIC_DRAW);
        gl.useProgram(progTrail);
        var st = TF * 4;
        gl.uniform2f(uTrailView, canvas.width, canvas.height);
        gl.uniform2f(uTrailCam, cam.x, cam.y);
        gl.uniform1f(uTrailZoom, cam.z);
        gl.uniform1f(uTrailTime, tick);
        gl.enableVertexAttribArray(aTrailPos);
        gl.vertexAttribPointer(aTrailPos, 2, gl.FLOAT, false, st, 0);
        gl.enableVertexAttribArray(aTrailUv);
        gl.vertexAttribPointer(aTrailUv, 2, gl.FLOAT, false, st, 8);
        gl.enableVertexAttribArray(aTrailCol);
        gl.vertexAttribPointer(aTrailCol, 4, gl.FLOAT, false, st, 16);
        gl.drawArrays(gl.TRIANGLES, 0, trailVerts);
        trailVerts = 0;
    }
    function _smoothstep(e0, e1, x) {
        var t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
        return t * t * (3 - 2 * t);
    }
    function l2w(cx, cy, ca, sa, lx, ly) {
        _l2wToggle = !_l2wToggle;
        var r = _l2wToggle ? _l2wResult1 : _l2wResult2;
        r.x = cx + lx * ca - ly * sa;
        r.y = cy + lx * sa + ly * ca;
        return r;
    }
    function draw(world, tick, selected, followMode) {
        if (!gl) return;
        if (canvas.width !== document.documentElement.clientWidth || canvas.height !== document.documentElement.clientHeight) {
            resize();
        }
        if (isNaN(cam.x) || isNaN(cam.y) || isNaN(cam.z) || !isFinite(cam.x) || !isFinite(cam.y) || !isFinite(cam.z)) {
            cam.x = 1500; cam.y = 1500; cam.z = CONST.DEFAULT_ZOOM;
        }
        if (_rewardCtx) _rewardCtx.clearRect(0, 0, _rewardCanvas.width, _rewardCanvas.height);
        var useBlur = followMode && selected && selected.alive && fboTex && cam.z >= 1.0;
        if (useBlur) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
            gl.viewport(0, 0, fboW, fboH);
        }
        gl.clearColor(0.024, 0.039, 0.071, 1);
        gl.clear(gl.COLOR_BUFFER_BIT);
        var vm = 40, w2 = canvas.width / 2, h2 = canvas.height / 2;
        var z = cam.z, cx = cam.x, cy = cam.y;
        var lod = z > 1.0 ? 0 : z > 0.39 ? 1 : 2;
        var cloudFade = lod === 2 ? 1.0 - _smoothstep(0.15, 0.25, z) : 0.0;
        if (cloudFade > 0.0 && progCloud) {
            var cloudScale = 1.0 + _smoothstep(0.15, 0.25, z) * 2.0;
            gl.useProgram(progCloud);
            gl.uniform1f(uCloudTime, tick);
            gl.uniform2f(uCloudRes, canvas.width, canvas.height);
            gl.uniform1f(uCloudFade, cloudFade);
            gl.uniform1f(uCloudScale, cloudScale);
            gl.bindBuffer(gl.ARRAY_BUFFER, cloudBuf);
            gl.enableVertexAttribArray(aCloudPos);
            gl.vertexAttribPointer(aCloudPos, 2, gl.FLOAT, false, 0, 0);
            gl.drawArrays(gl.TRIANGLES, 0, 6);
            gl.useProgram(null);
        }
        var vx1 = cx - w2 / z - vm, vy1 = cy - h2 / z - vm;
        var vx2 = cx + w2 / z + vm, vy2 = cy + h2 / z + vm;
        function vis(x, y) { return x >= vx1 && x <= vx2 && y >= vy1 && y <= vy2; }
        var gs = lod === 0 ? 100 : lod === 1 ? 500 : 1000;
        var gsx = Math.floor((cx - w2 / z) / gs) * gs;
        var gsy = Math.floor((cy - h2 / z) / gs) * gs;
        var gex = cx + w2 / z, gey = cy + h2 / z;
        for (var gx = gsx; gx <= gex; gx += gs) addLine(gx, gsy, gx, gey, 0.06, 0.1, 0.16, 0.5);
        for (var gy = gsy; gy <= gey; gy += gs) addLine(gsx, gy, gex, gy, 0.06, 0.1, 0.16, 0.5);
        var wr = world.R || 1500, wcx = world.CX || 1500, wcy = world.CY || 1500;
        if (cloudFade > 0.001 && vis(wcx, wcy)) {
            var segs = 48, ba = 0.6 * cloudFade;
            for (var j = 0; j < segs; j++) {
                var a1 = (j / segs) * Math.PI * 2, a2 = ((j + 1) / segs) * Math.PI * 2;
                addLine(wcx + Math.cos(a1) * wr, wcy + Math.sin(a1) * wr,
                    wcx + Math.cos(a2) * wr, wcy + Math.sin(a2) * wr, 0.15, 0.2, 0.35, ba);
            }
        }
        flushLines();
        for (var i = 0; i < world.food.length; i++) {
            var f = world.food[i];
            if (!vis(f.x, f.y)) continue;
            var fa = ECOSIM.fadeIn(f.age, CONST.BIRTH_FADE_DURATION);
            if (f._fadeTimer !== undefined) fa *= ECOSIM.fadeOut(f._fadeTimer, CONST.FOOD_FADE_DURATION);
            addSprite(R.food, f.x, f.y, f.rotation, f.size * 2, f.size * 2, 1, 1, 1, fa);
        }
        for (var i = 0; i < world.pheromones.length; i++) {
            var p = world.pheromones[i];
            if (!vis(p.x, p.y)) continue;
            var pa = ECOSIM.fadeOut(CONST.PHEROMONE_LIFETIME - p.lifetime, CONST.PHEROMONE_LIFETIME) * 0.4;
            addSprite(R.pheromone, p.x, p.y, 0, p.creatorSize, p.creatorSize, 1, 1, 1, pa);
        }
        var sparks = ECOSIM.SparksSystem.getSparks();
        for (var i = 0; i < sparks.length; i++) {
            var s = sparks[i];
            if (!vis(s.x, s.y)) continue;
            var sa = ECOSIM.fadeIn(s.maxLife - s.life, 10) * ECOSIM.fadeOut(s.life, s.maxLife);
            var ss = s.size * (0.5 + sa * 0.5);
            addGlow(s.x, s.y, 0, ss * 0.5, ss * 0.5, 1, 0.85, 0.4, sa * 0.6);
        }
        if (world.poison) {
            for (var i = 0; i < world.poison.length; i++) {
                var pel = world.poison[i];
                if (!vis(pel.x, pel.y)) continue;
                var isCarn = pel.source === 'carnivore';
                var fa = ECOSIM.fadeIn(pel.lifetime, CONST.POISON_LIFETIME) * 0.6;
                if (isCarn) {
                    addIce(pel.x, pel.y, 0, pel.creatorSize * 1.0, pel.creatorSize * 1.0, 0.4, 0.7, 1, fa * 0.8);
                } else {
                    addSprite(R.poison, pel.x, pel.y, 0, pel.creatorSize, pel.creatorSize, 0.863, 0.784, 0.196, fa);
                }
            }
        }
        flushSprites();
        buildTrailGeometry();
        flushTrails(tick);
        for (var i = 0; i < world.packs.length; i++) {
            var pack = world.packs[i];
            var members = [];
            if (pack.leader && pack.leader.alive && pack.leader.pack === pack) members.push(pack.leader);
            if (pack.partner && pack.partner.alive && pack.partner.pack === pack) members.push(pack.partner);
            for (var j = 0; j < pack.children.length; j++) {
                if (pack.children[j].alive && pack.children[j].pack === pack) members.push(pack.children[j]);
            }
            if (members.length < 2) continue;
            var pcx = 0, pcy = 0;
            for (var j = 0; j < members.length; j++) { pcx += members[j].x; pcy += members[j].y; }
            pcx /= members.length; pcy /= members.length;
            if (!vis(pcx, pcy)) continue;
            var radius = 40;
            for (var j = 0; j < members.length; j++) {
                var dx = members[j].x - pcx, dy = members[j].y - pcy;
                var d = Math.sqrt(dx * dx + dy * dy) + 30;
                if (d > radius) radius = d;
            }
            var hasCarn = false;
            for (var j = 0; j < members.length; j++) {
                if (members[j].creatureType === 'carnivore') { hasCarn = true; break; }
            }
            var pr = hasCarn ? 1 : 0.314, pg = hasCarn ? 0.235 : 0.784, pb = hasCarn ? 0.118 : 0.314;
            for (var j = 0; j < 32; j++) {
                var a1 = (j / 32) * Math.PI * 2, a2 = ((j + 1) / 32) * Math.PI * 2;
                addLine(pcx + Math.cos(a1) * radius, pcy + Math.sin(a1) * radius,
                    pcx + Math.cos(a2) * radius, pcy + Math.sin(a2) * radius, pr, pg, pb, 0.25);
            }
        }
        flushLines();
        _sortFrame++;
        if (_sortedHerb.length === 0 || _sortFrame % 30 === 0) {
            _aliveBuf.length = 0;
            for (var si = 0; si < world.herbivores.length; si++) {
                if (world.herbivores[si].alive) _aliveBuf.push(world.herbivores[si]);
            }
            _aliveBuf.sort(function (a, b) { return a.currentSize - b.currentSize; });
            _sortedHerb = _aliveBuf;
            if (world.carnivores) {
                _aliveBuf2.length = 0;
                for (var si = 0; si < world.carnivores.length; si++) {
                    if (world.carnivores[si].alive) _aliveBuf2.push(world.carnivores[si]);
                }
                _aliveBuf2.sort(function (a, b) { return a.currentSize - b.currentSize; });
                _sortedCarn = _aliveBuf2;
            }
        }
        for (var i = 0; i < _sortedHerb.length; i++) {
            var c = _sortedHerb[i];
            if (c.x < vx1 || c.x > vx2 || c.y < vy1 || c.y > vy2) continue;
            drawCreature(c, selected, lod, false);
            drawFightEffects(c, tick);
        }
        for (var i = 0; i < _sortedCarn.length; i++) {
            var c = _sortedCarn[i];
            if (c.x < vx1 || c.x > vx2 || c.y < vy1 || c.y > vy2) continue;
            drawCreature(c, selected, lod, true);
            drawFightEffects(c, tick);
        }
        flushGlows();
        flushSprites();
        flushIces(tick);
        flushLines();
        if (useBlur) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
            gl.viewport(0, 0, canvas.width, canvas.height);
            gl.clearColor(0.024, 0.039, 0.071, 1);
            gl.clear(gl.COLOR_BUFFER_BIT);
            _applyBlur(selected);
        }
        updateRewardLabels(world.herbivores, world.carnivores);
    }
    function drawCreature(c, selected, lod, isCarn) {
        if (!c.alive) return;
        var d = c.dna;
        var ef = Math.max(0.35, c.energy / 150);
        var a = 0.8 + ef * 0.2;
        if (c.deathTimer > 0) a *= ECOSIM.fadeOut(CONST.DEATH_FADE_DURATION - c.deathTimer, CONST.DEATH_FADE_DURATION);
        a *= ECOSIM.fadeIn(c.age, CONST.BIRTH_FADE_DURATION);
        var sz = c.currentSize, angle = c.angle;
        var ca = Math.cos(angle), sa = Math.sin(angle);
        var colors = _getCachedColors(c);
        var cx = c.x, cy = c.y;
        var br = Math.floor(colors.bodyR * ef) / 255;
        var bg = Math.floor(colors.bodyG * ef) / 255;
        var bb = Math.floor(colors.bodyB * ef) / 255;
        var bodyReg = isCarn ? R.carnBody : R.herbBody;
        if (lod < 2) {
            var legCount = lod === 0 ? 2 + Math.floor(c.currentSize / 4) : 1;
            var ll = colors.legColor[0] / 255, lg = colors.legColor[1] / 255, lb = colors.legColor[2] / 255;
            var legLen = sz * 0.5;
            for (var li = 0; li < legCount; li++) {
                var lx = (li / legCount - 0.5) * sz * 1.0;
                var wave = Math.sin(c.wiggle * 5 + li * 2) * sz * 0.4;
                var p1 = l2w(cx, cy, ca, sa, lx, sz * 0.3);
                var p2 = l2w(cx, cy, ca, sa, lx + wave * 0.3, sz * 0.3 + legLen);
                addLine(p1.x, p1.y, p2.x, p2.y, ll, lg, lb, a);
                var p3 = l2w(cx, cy, ca, sa, lx, -sz * 0.3);
                var p4 = l2w(cx, cy, ca, sa, lx - wave * 0.3, -sz * 0.3 - legLen);
                addLine(p3.x, p3.y, p4.x, p4.y, ll, lg, lb, a);
            }
        }
        if (c._glowTimer === undefined) c._glowTimer = 0;
        var isLeader = c.pack && c.pack.leader === c;
        if (isLeader) {
            c._glowTimer = Math.min(c._glowTimer + 1, CONST.GLOW_FADE_DURATION);
        } else {
            c._glowTimer = Math.max(c._glowTimer - 1, 0);
        }
        if (c._glowTimer > 0) {
            addGlow(cx, cy, angle, sz * 8.0, sz * 8.0, br, bg, bb, a * ECOSIM.fadeIn(c._glowTimer, CONST.GLOW_FADE_DURATION));
        }
        addSprite(bodyReg, cx, cy, angle, sz * 2.2, sz * 2.2, br, bg, bb, a);
        if (isCarn) {
            addSprite(R.carnOutline, cx, cy, angle, sz * 2.4, sz * 2.4, 1, 1, 1, a * 0.4);
        }
        if (c.poisonTimer > 0) {
            var poisonFade = ECOSIM.fadeIn(60 - c.poisonTimer, 10) * ECOSIM.fadeIn(c.poisonTimer, 10);
            addSprite(bodyReg, cx, cy, angle, sz * 2.2, sz * 2.2, 0.863, 0.784, 0.196, a * 0.35 * poisonFade);
        }
        if (c.paralyzeTimer > 0) {
            var fade = ECOSIM.fadeIn(60 - c.paralyzeTimer, 10) * ECOSIM.fadeIn(c.paralyzeTimer, 10);
            addIce(cx, cy, angle, sz * 2.2, sz * 2.2, 0.4, 0.7, 1, a * 0.6 * fade);
        }
        if (lod <= 1) {
            if (d.eyes > 0) {
                var eyeCount = Math.min(d.eyes, 3);
                for (var ei = 0; ei < eyeCount; ei++) {
                    var ey = (ei - (eyeCount - 1) / 2) * sz * 0.3;
                    var ep = l2w(cx, cy, ca, sa, sz * 0.6, ey);
                    if (lod === 0) {
                        addSprite(R.eye, ep.x, ep.y, angle, sz * 0.36, sz * 0.36, 1, 1, 1, a);
                    } else {
                        addSprite(R.eye, ep.x, ep.y, angle, sz * 0.2, sz * 0.2, 1, 1, 1, a);
                    }
                }
            }
            var gp = l2w(cx, cy, ca, sa, 0, -sz - 4);
            var gCol = c.gender === 'male' ? [0.392, 0.588, 1] : [1, 0.51, 0.706];
            addSprite(R.gender, gp.x, gp.y, angle, 8, 8, gCol[0], gCol[1], gCol[2], a);
            if (c.carryingFood > 0) {
                var cp_ = l2w(cx, cy, ca, sa, 0, sz + 4);
                var cfR = isCarn ? 1 : 0.314, cfG = isCarn ? 0.235 : 0.784, cfB = isCarn ? 0.118 : 0.314;
                addSprite(R.carry, cp_.x, cp_.y, angle, 6, 6, cfR, cfG, cfB, a);
            }
        }
        if (lod === 0) {
            if (!isCarn && d.mouth > 0) {
                var mp = l2w(cx, cy, ca, sa, sz * 0.7, 0);
                addSprite(R.mouth, mp.x, mp.y, angle, sz * 0.3, sz * 0.3, 0.706, 0.235, 0.235, a);
            }
            if (d.ears > 0) {
                var earS = sz * 0.12 * d.ears;
                var er = colors.earColor[0] / 255, eg = colors.earColor[1] / 255, eb = colors.earColor[2] / 255;
                var ep1 = l2w(cx, cy, ca, sa, -sz * 0.1, -sz * 0.85);
                addSprite(R.ear, ep1.x, ep1.y, angle, earS * 1.2, earS * 2, er, eg, eb, a);
                var ep2 = l2w(cx, cy, ca, sa, -sz * 0.1, sz * 0.85);
                addSprite(R.ear, ep2.x, ep2.y, angle, earS * 1.2, earS * 2, er, eg, eb, a);
            }
            if (d.nose > 0) {
                var noseS = sz * 0.1 * d.nose;
                var np = l2w(cx, cy, ca, sa, sz * 0.85, 0);
                addSprite(R.nose, np.x, np.y, angle, noseS * 1.4, noseS, colors.noseColor[0] / 255, colors.noseColor[1] / 255, colors.noseColor[2] / 255, a);
            }
        }
        if (c === selected && lod === 0 && c.vision && d.eyes > 0) {
            for (var vi = 0; vi < c.vision.length; vi++) {
                var v = c.vision[vi];
                if (v.source) continue;
                var col = { r: 0.314, g: 0.784, b: 0.314, a: 0.25 };
                if (v.type === 'mate') { col.r = 1; col.g = 0.784; col.b = 0.314; col.a = 0.35; }
                else if (v.type === 'prey') { col.r = 1; col.g = 0.471; col.b = 0.314; col.a = 0.3; }
                else if (v.type !== 'food') { col.r = 0.784; col.g = 0.314; col.b = 0.314; col.a = 0.25; }
                var eyeX = c.eyes && c.eyes[v.eyeIndex] ? c.eyes[v.eyeIndex].localX : 0;
                var eyeY = c.eyes && c.eyes[v.eyeIndex] ? c.eyes[v.eyeIndex].localY : 0;
                var tx = eyeX + Math.cos(v.rayAngle - c.angle) * v.dist;
                var ty = eyeY + Math.sin(v.rayAngle - c.angle) * v.dist;
                var p1 = l2w(cx, cy, ca, sa, eyeX, eyeY);
                var p2 = l2w(cx, cy, ca, sa, tx, ty);
                addLine(p1.x, p1.y, p2.x, p2.y, col.r, col.g, col.b, col.a);
            }
        }
        if (c === selected) {
            var selR = isCarn ? 1 : 0.392, selG = isCarn ? 0.392 : 1, selB = isCarn ? 0.392 : 0.392;
            if (isCarn) {
                var m = sz + 7;
                var pts = [[m * 1.1, 0], [m * 0.3, -m * 0.9], [-m * 0.7, -m * 0.6], [-m * 0.7, m * 0.6], [m * 0.3, m * 0.9]];
                for (var pi = 0; pi < pts.length; pi++) {
                    var p1 = l2w(cx, cy, ca, sa, pts[pi][0], pts[pi][1]);
                    var p2 = l2w(cx, cy, ca, sa, pts[(pi + 1) % pts.length][0], pts[(pi + 1) % pts.length][1]);
                    addLine(p1.x, p1.y, p2.x, p2.y, selR, selG, selB, 0.6);
                }
            } else {
                var r2 = sz + 4;
                for (var si = 0; si < 24; si++) {
                    var a1 = (si / 24) * Math.PI * 2, a2 = ((si + 1) / 24) * Math.PI * 2;
                    addLine(cx + Math.cos(a1) * r2, cy + Math.sin(a1) * r2,
                        cx + Math.cos(a2) * r2, cy + Math.sin(a2) * r2, selR, selG, selB, 0.6);
                }
            }
        }
    }
    function _applyBlur(selected) {
        if (!selected || !selected.alive) return;
        if (!fboTex || !fboBlurTex || !progBlur || !progMix) return;
        if (cam.z < 1.0) return;
        var ux = (selected.x - cam.x) * cam.z / canvas.width + 0.5;
        var uy = -(selected.y - cam.y) * cam.z / canvas.height + 0.5;
        var intensity = cam.z * 1.5;
        gl.useProgram(progBlur);
        gl.uniform1i(uBlurScene, 0);
        gl.uniform1fv(uBlurKernel, blurKernel);
        gl.bindBuffer(gl.ARRAY_BUFFER, blurQuad);
        gl.enableVertexAttribArray(aBlurPos);
        gl.vertexAttribPointer(aBlurPos, 2, gl.FLOAT, false, 0, 0);
        gl.uniform2f(uBlurDir, 1, 0);
        gl.uniform1f(uBlurDimension, fboW);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fboTemp);
        gl.viewport(0, 0, fboW, fboH);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, fboTex);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.uniform2f(uBlurDir, 0, 1);
        gl.uniform1f(uBlurDimension, fboH);
        gl.bindFramebuffer(gl.FRAMEBUFFER, fboBlur);
        gl.viewport(0, 0, fboW, fboH);
        gl.bindTexture(gl.TEXTURE_2D, fboTempTex);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.disableVertexAttribArray(aBlurPos);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        gl.useProgram(null);
        gl.useProgram(progMix);
        gl.uniform1i(uMixOrig, 0);
        gl.uniform1i(uMixBlur, 1);
        gl.uniform2f(uMixCenter, ux, uy);
        gl.uniform1f(uMixIntensity, intensity);
        gl.bindBuffer(gl.ARRAY_BUFFER, blurQuad);
        gl.enableVertexAttribArray(aMixPos);
        gl.vertexAttribPointer(aMixPos, 2, gl.FLOAT, false, 0, 0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, fboTex);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, fboBlurTex);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        gl.disableVertexAttribArray(aMixPos);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        gl.useProgram(null);
    }
    function drawFightEffects(c, tick) {
        if (c.fightTarget && c.pack && c.pack.leader === c) {
            var pulse = 0.5 + Math.sin(tick * 0.15) * 0.3;
            var r2 = c.currentSize + 6;
            for (var si = 0; si < 24; si++) {
                var a1 = (si / 24) * Math.PI * 2, a2 = ((si + 1) / 24) * Math.PI * 2;
                addLine(c.x + Math.cos(a1) * r2, c.y + Math.sin(a1) * r2,
                    c.x + Math.cos(a2) * r2, c.y + Math.sin(a2) * r2, 1, 0.235, 0.118, pulse);
            }
            var barW = c.currentSize * 2;
            var barH = 3;
            var barY = c.y - c.currentSize - 12;
            var hpPct = Math.max(0, c.energy / 100);
            addSprite(R.hpBg, c.x, barY, 0, barW, barH, 1, 1, 1, 1);
            var hpR = hpPct > 0.5 ? 0.314 : hpPct > 0.25 ? 0.863 : 0.863;
            var hpG = hpPct > 0.5 ? 0.863 : hpPct > 0.25 ? 0.863 : 0.235;
            var hpb = hpPct > 0.5 ? 0.314 : hpPct > 0.25 ? 0.235 : 0.235;
            if (hpPct > 0) {
                addSprite(R.hpFill, c.x - barW / 2 + barW * hpPct / 2, barY, 0, barW * hpPct, barH, hpR, hpG, hpb, 1);
            }
        }
    }
    return {
        get canvas() { return canvas; },
        cam: cam,
        init: init,
        screenToWorld: screenToWorld,
        draw: draw,
    };
})();
ECOSIM.Renderer = Renderer;
