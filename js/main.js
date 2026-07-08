'use strict';

var ECOSIM_APP = (function () {
    var world = { food: [], pheromones: [], poison: [], packs: [], herbivores: [], carnivores: [], W: CONST.WORLD_W, H: CONST.WORLD_H };
    world.R = world.W / 2; world.CX = world.W / 2; world.CY = world.H / 2;
     var paused = false;
     var tick = 0;
     var lastTime = 0;
     var fpsCap = 0;
     var fpsFrames = 0;
     var fpsLast = performance.now();
     var fps = 0;
     var nnEnabled = false;
     var selected = null;
     var followMode = false;
     var followZoom = 2.8;
     var zoomFrames = 0;
     var dragStart = null;
     var dragging = false;
     var dom = {};
     var _lastStats = {};
     var _maxGenCache = 0;
     var _maxGenTick = 0;
    function serializeCreature(c) {
        return {
            x: c.x, y: c.y, vx: c.vx, vy: c.vy,
            angle: c.angle, angularVel: c.angularVel,
            energy: c.energy, age: c.age,
            alive: c.alive, gen: c.gen, kids: c.kids,
            wiggle: c.wiggle,
            dna: c.dna,
            gender: c.gender,
            currentSize: c.currentSize,
            carryingFood: c.carryingFood,
            mateCooldown: c.mateCooldown,
            fightCooldown: c.fightCooldown,
            stuckTimer: c.stuckTimer,
            paralyzeTimer: c.paralyzeTimer,
            poisonTimer: c.poisonTimer,
            deathTimer: c.deathTimer,
            packId: c.pack ? c.pack.id : null,
            isPackLeader: c.pack ? c.pack.leader === c : false,
        };
    }
    function deserializeCreature(data, Constructor) {
        var c = new Constructor(data.x, data.y, data.dna);
        c.vx = data.vx;
        c.vy = data.vy;
        c.angle = data.angle;
        c.angularVel = data.angularVel || 0;
        c.energy = data.energy;
        c.age = data.age;
        c.alive = data.alive;
        c.gen = data.gen;
        c.kids = data.kids;
        c.wiggle = data.wiggle;
        c.gender = data.gender || null;
        c.currentSize = data.currentSize || 1;
        c.carryingFood = data.carryingFood || 0;
        c.mateCooldown = data.mateCooldown || 0;
        c.fightCooldown = data.fightCooldown || 0;
        c.stuckTimer = data.stuckTimer || 0;
        c.paralyzeTimer = data.paralyzeTimer || 0;
        c.poisonTimer = data.poisonTimer || 0;
        c.deathTimer = data.deathTimer || 0;
        return c;
    }
    function _orgId(member, herbCount) {
        var aliveIdx = 0;
        for (var i = 0; i < world.herbivores.length; i++) {
            if (!world.herbivores[i].alive) continue;
            if (world.herbivores[i] === member) return aliveIdx;
            aliveIdx++;
        }
        aliveIdx = 0;
        for (var i = 0; i < world.carnivores.length; i++) {
            if (!world.carnivores[i].alive) continue;
            if (world.carnivores[i] === member) return herbCount + aliveIdx;
            aliveIdx++;
        }
        return -1;
    }
    function saveState() {
        var herbivores = [];
        for (var i = 0; i < world.herbivores.length; i++) {
            if (world.herbivores[i].alive) {
                herbivores.push(serializeCreature(world.herbivores[i]));
            }
        }
        var herbCount = herbivores.length;
        var packs = [];
        for (var i = 0; i < world.packs.length; i++) {
            var p = world.packs[i];
            var childIds = [];
            for (var j = 0; j < p.children.length; j++) {
                childIds.push(_orgId(p.children[j], herbCount));
            }
            packs.push({
                id: p.id,
                leaderId: _orgId(p.leader, herbCount),
                partnerId: _orgId(p.partner, herbCount),
                childIds: childIds,
            });
        }
        var state = {
            herbivores: herbivores,
            food: world.food.filter(function(f) { return !f._eaten; }),
            pheromones: world.pheromones.filter(function(p) { return p.lifetime > 0; }),
            packs: packs,
            carnivores: world.carnivores.filter(function(c) { return c.alive; }).map(serializeCreature),
            packIdCounter: ECOSIM.Pack.getNextId(),
            tick: tick,
        };
        try {
            var json = JSON.stringify(state);
            var compressed = LZString.compressToUTF16(json);
            localStorage.setItem(CONST.SAVE_KEY, compressed);
        } catch (e) {
            console.warn('Save failed:', e);
        }
        if (nnEnabled) _saveGenomes();
    }
    function loadState() {
        try {
            var raw = localStorage.getItem(CONST.SAVE_KEY);
            if (!raw) return false;
            var json;
            try { json = LZString.decompressFromUTF16(raw); } catch (e) {}
            if (!json) json = raw;
            var state = JSON.parse(json);
            if (!state.herbivores || !state.food) return false;
            world.herbivores = [];
            for (var i = 0; i < state.herbivores.length; i++) {
                var c = deserializeCreature(state.herbivores[i], ECOSIM.Herbivore);
                if (c.alive) world.herbivores.push(c);
            }
            world.food = [];
            if (state.food) {
                var maxFood = Math.min(state.food.length, CONST.MAX_FOOD);
                for (var i = 0; i < maxFood; i++) {
                    world.food.push(state.food[i]);
                }
            }
            world.pheromones = [];
            if (state.pheromones) {
                var maxPher = Math.min(state.pheromones.length, CONST.MAX_PHEROMONES);
                for (var i = 0; i < maxPher; i++) {
                    var phData = state.pheromones[i];
                    var ph = new ECOSIM.Pheromone(phData.x, phData.y, phData.creatorDNA, phData.creatorSize);
                    if (phData.lifetime !== undefined) {
                        ph.lifetime = phData.lifetime;
                    } else {
                        var oldMaxAge = phData.maxAge || 400;
                        ph.lifetime = Math.max(0, oldMaxAge - (phData.age || 0));
                    }
                    world.pheromones.push(ph);
                }
            }
            world.carnivores = [];
            if (state.carnivores) {
                for (var i = 0; i < state.carnivores.length; i++) {
                    var p = deserializeCreature(state.carnivores[i], ECOSIM.Carnivore);
                    if (p.alive) world.carnivores.push(p);
                }
            }
            world.packs = [];
            ECOSIM.Pack.setNextId(state.packIdCounter);
            if (state.packs) {
                function findOrg(id) {
                    if (id < 0) return null;
                    if (id < state.herbivores.length) return world.herbivores[id] || null;
                    var carnIdx = id - state.herbivores.length;
                    return world.carnivores[carnIdx] || null;
                }
                for (var i = 0; i < state.packs.length; i++) {
                    var pd = state.packs[i];
                    var leader = findOrg(pd.leaderId);
                    var partner = findOrg(pd.partnerId);
                    if (!leader && !partner) continue;
                    var pack = Object.create(ECOSIM.Pack.prototype);
                    pack.id = pd.id;
                    pack.leader = leader;
                    pack.partner = partner;
                    pack.children = [];
                    if (leader) leader.pack = pack;
                    if (partner) partner.pack = pack;
                    if (pd.childIds) {
                        for (var j = 0; j < pd.childIds.length; j++) {
                            var child = findOrg(pd.childIds[j]);
                            if (child) {
                                pack.children.push(child);
                                child.pack = pack;
                            }
                        }
                    }
                    world.packs.push(pack);
                }
            }
            var _calcMaxGen = 0;
            for (var _gi = 0; _gi < world.herbivores.length; _gi++) if (world.herbivores[_gi].gen > _calcMaxGen) _calcMaxGen = world.herbivores[_gi].gen;
            for (var _gi = 0; _gi < world.carnivores.length; _gi++) if (world.carnivores[_gi].gen > _calcMaxGen) _calcMaxGen = world.carnivores[_gi].gen;
            _maxGenCache = _calcMaxGen;
            _ensureMinPopulation('herbivore', ECOSIM.Herbivore);
            _ensureMinPopulation('carnivore', ECOSIM.Carnivore);
            tick = state.tick || 0;
            return world.herbivores.length > 0;
        } catch (e) {
            return false;
        }
    }
    function _saveGenomes() {
        try {
            var json = JSON.stringify({
                herb: ECOSIM.herbivoreGenome,
                carn: ECOSIM.carnivoreGenome,
                shared: ECOSIM.sharedGenome
            });
            localStorage.setItem(CONST.GENOME_KEY, LZString.compressToUTF16(json));
        } catch (e) {}
    }
    function _loadGenomes() {
        try {
            var raw = localStorage.getItem(CONST.GENOME_KEY);
            if (raw) {
                var json;
                try { json = LZString.decompressFromUTF16(raw); } catch (e) {}
                if (!json) json = raw;
                var data = JSON.parse(json);
                var speciesSize = ECOSIM.SNN_IDX.INPUT_HIDDEN_COUNT + ECOSIM.SNN_IDX.HIDDEN_SPECIES_COUNT;
                if (data.herb) {
                    ECOSIM.herbivoreGenome = data.herb;
                    if (ECOSIM.herbivoreGenome.length > speciesSize) ECOSIM.herbivoreGenome.length = speciesSize;
                    while (ECOSIM.herbivoreGenome.length < speciesSize) ECOSIM.herbivoreGenome.push(Math.random() * 2 - 1);
                }
                if (data.carn) {
                    ECOSIM.carnivoreGenome = data.carn;
                    if (ECOSIM.carnivoreGenome.length > speciesSize) ECOSIM.carnivoreGenome.length = speciesSize;
                    while (ECOSIM.carnivoreGenome.length < speciesSize) ECOSIM.carnivoreGenome.push(Math.random() * 2 - 1);
                }
                if (data.shared) {
                    ECOSIM.sharedGenome = data.shared;
                    var sharedSize = ECOSIM.SNN_IDX.HIDDEN_SHARED_COUNT;
                    if (ECOSIM.sharedGenome.length > sharedSize) ECOSIM.sharedGenome.length = sharedSize;
                    while (ECOSIM.sharedGenome.length < sharedSize) ECOSIM.sharedGenome.push(Math.random() * 2 - 1);
                }
            }
        } catch (e) {}
        return false;
    }
    function _randomSpawnPosition() {
        var cam = ECOSIM.Renderer.cam;
        var canvas = ECOSIM.Renderer.canvas;
        var margin = 300;
        var viewLeft = cam.x - (canvas.width / 2) / cam.z - margin;
        var viewRight = cam.x + (canvas.width / 2) / cam.z + margin;
        var viewTop = cam.y - (canvas.height / 2) / cam.z - margin;
        var viewBottom = cam.y + (canvas.height / 2) / cam.z + margin;
        for (var attempt = 0; attempt < 20; attempt++) {
            var a = Math.random() * Math.PI * 2, r = Math.random() * (world.R - CONST.SPAWN_MARGIN);
            var x = world.CX + Math.cos(a) * r, y = world.CY + Math.sin(a) * r;
            if (x < viewLeft || x > viewRight || y < viewTop || y > viewBottom) {
                return { x: x, y: y };
            }
        }
        var a = Math.random() * Math.PI * 2, r = Math.random() * (world.R - CONST.SPAWN_MARGIN);
        return { x: world.CX + Math.cos(a) * r, y: world.CY + Math.sin(a) * r };
    }
    function _ensureMinPopulation(type, Constructor) {
        var arr = type === 'herbivore' ? world.herbivores : world.carnivores;
        if (arr.length >= CONST.MIN_POP) return;
        var otherArr = type === 'herbivore' ? world.carnivores : world.herbivores;
        var target = Math.floor(CONST.MAX_POP / 2);
        var toCull = Math.max(0, otherArr.length - target);
        if (toCull > 0) {
            var culled = 0;
            for (var i = otherArr.length - 1; i >= 0 && culled < toCull; i--) {
                var c = otherArr[i];
                if (c === selected) continue;
                if (selected && selected.pack && c.pack === selected.pack) continue;
                c.alive = false;
                culled++;
            }
            var writeIdx = 0;
            for (var i = 0; i < otherArr.length; i++) {
                if (otherArr[i].alive) otherArr[writeIdx++] = otherArr[i];
            }
            otherArr.length = writeIdx;
        }
        var totalPop = world.herbivores.length + world.carnivores.length;
        var available = Math.max(0, CONST.MAX_POP - totalPop);
        var count = Math.min(target - arr.length, available);
        var currentGen = _maxGenCache;
        for (var i = 0; i < count; i++) {
            var pos = _randomSpawnPosition();
            var spawn = new Constructor(pos.x, pos.y);
            spawn.gen = currentGen;
            if (spawn.alive) arr.push(spawn);
        }
    }
    function _removeDead(arr) {
        var k = 0;
        for (var i = 0; i < arr.length; i++) {
            if (arr[i].alive) arr[k++] = arr[i];
        }
        arr.length = k;
    }
    function _spawnBabies(babies, arr) {
        for (var i = 0; i < babies.length; i++) {
            var totalPop = world.herbivores.length + world.carnivores.length;
            if (totalPop < CONST.MAX_POP) arr.push(babies[i]);
        }
    }
    function init() {
        if (!ECOSIM.Renderer.init()) return;
        ECOSIM.Physics.init(world.W, world.H);
        dom.popHerb = document.getElementById('pop-herb');
        dom.popCarn = document.getElementById('pop-carn');
        dom.popHerbVal = document.getElementById('pop-herb-val');
        dom.popCarnVal = document.getElementById('pop-carn-val');
        dom.popLabel = document.getElementById('pop-label');
        dom.sFood = document.getElementById('s-food');
        dom.sTime = document.getElementById('s-time');
        dom.sFps = document.getElementById('s-fps');
        dom.sZoom = document.getElementById('s-zoom');
        dom.sGen = document.getElementById('s-gen');
        dom.selPanel = document.getElementById('selected');
        dom.bPause = document.getElementById('b-pause');
        dom.bClear = document.getElementById('b-clear');
        dom.bMute = document.getElementById('b-mute');
        dom.bFpsCap = document.getElementById('b-fpscap');
        dom.bNN = document.getElementById('b-nn');
        dom.nnControls = document.getElementById('nn-controls');
        dom.bNNExport = document.getElementById('b-nn-export');
        dom.bNNImport = document.getElementById('b-nn-import');
        dom.bFs = document.getElementById('b-fs');
        dom.bHardReset = document.getElementById('b-hardreset');
        ECOSIM.TrailSystem.init();
        setupInput();
        setupUI();
        nnEnabled = localStorage.getItem(CONST.NN_KEY) === '1';
        dom.bNN.textContent = nnEnabled ? 'NN: On' : 'NN: Off';
        dom.bNN.classList.toggle('on', nnEnabled);
        ECOSIM.nnEnabled = nnEnabled;
        dom.nnControls.classList.toggle('show', nnEnabled);
        if (nnEnabled) {
            _loadGenomes();
            ECOSIM.initSpeciesGenomes();
        }
        if (!loadState()) {
            clearWorld();
        }
        if (nnEnabled) {
            for (var i = 0; i < world.herbivores.length; i++) {
                var c = world.herbivores[i];
                if (c.brain) {
                    c.brain.syncInputHidden(ECOSIM.herbivoreGenome);
                    c.brain.syncSpeciesWeights(ECOSIM.herbivoreGenome);
                    c.brain.syncSharedWeights(ECOSIM.sharedGenome);
                }
            }
            for (var i = 0; i < world.carnivores.length; i++) {
                var p = world.carnivores[i];
                if (p.brain) {
                    p.brain.syncInputHidden(ECOSIM.carnivoreGenome);
                    p.brain.syncSpeciesWeights(ECOSIM.carnivoreGenome);
                    p.brain.syncSharedWeights(ECOSIM.sharedGenome);
                }
            }
        }
        var fpsLabels = { '0': 'FPS: Off', '60': 'FPS: 60', '30': 'FPS: 30' };
        fpsCap = parseInt(localStorage.getItem(CONST.FPS_KEY)) || 0;
        dom.bFpsCap.textContent = fpsLabels[String(fpsCap)] || 'FPS: Off';
        dom.bFpsCap.classList.toggle('on', fpsCap !== 0);
        if (localStorage.getItem(CONST.MUTE_KEY) === '1') {
            ECOSIM.SFX.setMuted(true);
            dom.bMute.classList.add('on');
            dom.bMute.querySelector('.icon-audio-on').style.display = 'none';
            dom.bMute.querySelector('.icon-audio-off').style.display = '';
        }
        window.addEventListener('beforeunload', function () {
            saveState();
        });
        var t0 = Date.now();
        ECOSIM.SFX.preloadAll().then(function () {
            var wait = Math.max(0, 800 - (Date.now() - t0));
            return new Promise(function (r) { setTimeout(r, wait); });
        }).then(function () {
            var el = document.getElementById('loading');
            var needsUserGesture = window.location.protocol !== 'file:';
            function fadeOutLoading() {
                if (!el) { loop(); return; }
                loop();
                el.addEventListener('transitionend', function handler() {
                    el.removeEventListener('transitionend', handler);
                    el.style.display = 'none';
                });
                el.classList.add('closing');
            }
            if (needsUserGesture && el) {
                var loadingText = document.getElementById('loading-text');
                var startBtn = document.getElementById('start-btn');
                if (loadingText) loadingText.style.display = 'none';
                if (startBtn) {
                    startBtn.classList.add('visible');
                    startBtn.addEventListener('click', fadeOutLoading);
                }
            } else {
                fadeOutLoading();
            }
        });
    }
    function clearWorld() {
        world.herbivores = [];
        world.food = [];
        world.pheromones = [];
        world.poison = [];
        world.packs = [];
        world.carnivores = [];
        ECOSIM.Pack.setNextId(0);
        selected = null;
        followMode = false;
        ECOSIM.Renderer.cam.x = world.CX;
        ECOSIM.Renderer.cam.y = world.CY;
        ECOSIM.Renderer.cam.z = CONST.DEFAULT_ZOOM;
        tick = 0;
        lastTime = 0;
        _maxGenTick = 0;
        _lastStats = {};
        dom.selPanel._creature = null;
        ECOSIM.Physics.init(world.W, world.H);
        dom.selPanel.style.display = 'none';
        for (var i = 0; i < CONST.RESET_COUNT; i++) {
            var pos = _randomSpawnPosition();
            var c = new ECOSIM.Herbivore(pos.x, pos.y);
            if (c.alive) world.herbivores.push(c);
        }
        for (var i = 0; i < CONST.RESET_COUNT; i++) {
            var pos = _randomSpawnPosition();
            var p = new ECOSIM.Carnivore(pos.x, pos.y);
            if (p.alive) world.carnivores.push(p);
        }
        ECOSIM.Food.spawnBatch(CONST.INIT_FOOD, world);
        ECOSIM.TrailSystem.init();
    }
    function resetAll() {
        try {
            localStorage.removeItem(CONST.SAVE_KEY);
            localStorage.removeItem(CONST.SENSES_KEY);
            localStorage.removeItem(CONST.FPS_KEY);
            localStorage.removeItem(CONST.OPTIONS_KEY);
            localStorage.removeItem(CONST.NN_KEY);
            localStorage.removeItem(CONST.GENOME_KEY);
        } catch (e) { }
        fpsCap = 0;
        dom.bFpsCap.textContent = 'FPS: Off';
        dom.bFpsCap.classList.remove('on');
        nnEnabled = false;
        dom.bNN.textContent = 'NN: Off';
        dom.bNN.classList.remove('on');
        dom.nnControls.classList.remove('show');
        ECOSIM.nnEnabled = false;
        ECOSIM.herbivoreGenome = null;
        ECOSIM.carnivoreGenome = null;
        ECOSIM.sharedGenome = null;
        clearWorld();
    }
    function _averageGenome(type, dt) {
        var creatures = type === 'herbivore' ? world.herbivores : world.carnivores;
        var genome = type === 'herbivore' ? ECOSIM.herbivoreGenome : ECOSIM.carnivoreGenome;
        if (!genome || creatures.length === 0) return;
        var expected = ECOSIM.SNN_IDX.INPUT_HIDDEN_COUNT + ECOSIM.SNN_IDX.HIDDEN_SPECIES_COUNT;
        if (genome.length > expected) genome.length = expected;
        else if (genome.length < expected) return;
        var sums = new Array(expected);
        for (var i = 0; i < expected; i++) sums[i] = 0;
        var count = 0;
        for (var i = 0; i < creatures.length; i++) {
            var c = creatures[i];
            if (!c.alive || !c.brain) continue;
            for (var j = 0; j < expected; j++) {
                sums[j] += c.brain.synapses[j].weight;
            }
            count++;
        }
        if (count === 0) return;
        var rate = 1 - Math.pow(0.995, dt);
        for (var j = 0; j < expected; j++) {
            var avg = sums[j] / count;
            genome[j] += (avg - genome[j]) * rate;
        }
    }
    function _averageSharedGenome(dt) {
        var genome = ECOSIM.sharedGenome;
        if (!genome) return;
        var expected = ECOSIM.SNN_IDX.HIDDEN_SHARED_COUNT;
        if (genome.length > expected) genome.length = expected;
        else if (genome.length < expected) return;
        var sums = new Array(expected);
        for (var i = 0; i < expected; i++) sums[i] = 0;
        var cnt = 0;
        var start = ECOSIM.SNN_IDX.INPUT_HIDDEN_COUNT + ECOSIM.SNN_IDX.HIDDEN_SPECIES_COUNT;
        function processCreatures(arr) {
            for (var i = 0; i < arr.length; i++) {
                var c = arr[i];
                if (!c.alive || !c.brain) continue;
                for (var j = 0; j < expected; j++) {
                    sums[j] += c.brain.synapses[start + j].weight;
                }
                cnt++;
            }
        }
        processCreatures(world.herbivores);
        processCreatures(world.carnivores);
        if (cnt === 0) return;
        var rate = 1 - Math.pow(0.995, dt);
        for (var j = 0; j < expected; j++) {
            var avg = sums[j] / cnt;
            genome[j] += (avg - genome[j]) * rate;
        }
    }
    function _updateHerbivores(dt) {
        var babies = [];
        for (var i = 0; i < world.herbivores.length; i++) {
            if (!world.herbivores[i].alive) continue;
            var c = world.herbivores[i].update(dt, world);
            if (c && c.alive) babies.push(c);
            ECOSIM.SpitSystem.applyHerbivoreDamage(world.herbivores[i], world);
        }
        _spawnBabies(babies, world.herbivores);
    }
    function _updateCarnivores(dt) {
        var carnivoreBabies = [];
        for (var i = 0; i < world.carnivores.length; i++) {
            if (!world.carnivores[i].alive) continue;
            var p = world.carnivores[i].update(dt, world);
            if (p && p.alive) carnivoreBabies.push(p);
            ECOSIM.SpitSystem.spitAtPrey(world.carnivores[i], world);
        }
        ECOSIM.TrailSystem.applyDamage(world, dt);
        _spawnBabies(carnivoreBabies, world.carnivores);
    }
    function _spawnFood(dt) {
        if (Math.random() < CONST.SPAWN_CHANCE * dt && world.food.length < CONST.MAX_FOOD) ECOSIM.Food.spawn(undefined, undefined, world);
        if (world.food.length < CONST.MIN_FOOD) ECOSIM.Food.spawnBatch(CONST.SPAWN_BATCH, world);
    }
    function _updateRewards() {
        function _rewardFor(c) {
            if (!c.alive || !c.brain) return;
            var deltaEnergy = c.energy - c._lastEnergy;
            var rwd = deltaEnergy * 0.5;
            if (c.energy <= 0) rwd -= 1.0;
            if (c.pack && c.pack.leader && c.pack.leader !== c) {
                var dx = c.pack.leader.x - c.x;
                var dy = c.pack.leader.y - c.y;
                if (dx * dx + dy * dy < 10000) rwd += 0.1;
            }
            if (c.creatureType === 'herbivore' && c._closestDanger && c._closestDanger.dist < 200) rwd -= 0.2;
            var _closestPrey = null;
            for (var vi = 0; vi < c.vision.length; vi++) {
                if (c.vision[vi].type === c.preyType && (!_closestPrey || c.vision[vi].dist < _closestPrey.dist)) _closestPrey = c.vision[vi];
            }
            if (_closestPrey && _closestPrey.dist < 50) rwd += 0.2;
            if (c._justMated) { c._justMated = false; rwd += 1.0; }
            if (c._justAte) { c._justAte = false; rwd += 0.5; }
            if (c._justAteFull) { c._justAteFull = false; rwd += 0.1; }
            if (c._justShared) { c._justShared = false; rwd += 0.5; }
            if (c._hitBoundary) { c._hitBoundary = false; rwd -= 0.2; }
            if (c._justParalyzed) { c._justParalyzed = false; rwd -= 0.2; }
            if (c._trailDmgReward) { delete c._trailDmgReward; rwd += 0.2; }
            c._lastReward = Math.max(-1, Math.min(1, rwd));
            c.brain.setReward(c._lastReward);
            c._lastEnergy = c.energy;
        }
        for (var i = 0; i < world.herbivores.length; i++) _rewardFor(world.herbivores[i]);
        for (var i = 0; i < world.carnivores.length; i++) _rewardFor(world.carnivores[i]);
    }
    function _processFights(dt) {
        for (var i = 0; i < world.herbivores.length; i++) {
            if (world.herbivores[i].alive && world.herbivores[i].fightTarget) world.herbivores[i].processFight(dt, world);
        }
        for (var i = 0; i < world.carnivores.length; i++) {
            if (world.carnivores[i].alive && world.carnivores[i].fightTarget) world.carnivores[i].processFight(dt, world);
        }
        for (var i = 0; i < world.herbivores.length; i++) {
            if (world.herbivores[i].alive) world.herbivores[i].checkFight(dt, world);
        }
        for (var i = 0; i < world.carnivores.length; i++) {
            if (world.carnivores[i].alive) world.carnivores[i].checkFight(dt, world);
        }
    }
    function _updateCamera() {
        if (followMode && selected && selected.alive) {
            var sx = selected.x, sy = selected.y;
            if (isNaN(sx) || isNaN(sy) || !isFinite(sx) || !isFinite(sy)) {
                selected = null;
                followMode = false;
                dom.selPanel.style.display = 'none';
                dom.selPanel._creature = null;
                return;
            }
            ECOSIM.Renderer.cam.x += (sx - ECOSIM.Renderer.cam.x) * 0.08;
            ECOSIM.Renderer.cam.y += (sy - ECOSIM.Renderer.cam.y) * 0.08;
            if (zoomFrames > 0) {
                ECOSIM.Renderer.cam.z += (followZoom - ECOSIM.Renderer.cam.z) * 0.06;
                zoomFrames--;
            }
        }
    }
    function _checkSelected() {
        if (selected && selected.alive) {
            updateSelected(selected);
        } else if (selected && !selected.alive) {
            if (selected.killedBy && selected.killedBy.alive) {
                selected = selected.killedBy;
                followMode = true;
            } else if (selected.pack && selected.pack.leader && selected.pack.leader.alive) {
                selected = selected.pack.leader;
                followMode = true;
            } else {
                var all = [];
                for (var i = 0; i < world.herbivores.length; i++) {
                    if (world.herbivores[i].alive) all.push(world.herbivores[i]);
                }
                for (var i = 0; i < world.carnivores.length; i++) {
                    if (world.carnivores[i].alive) all.push(world.carnivores[i]);
                }
                if (all.length > 0) {
                    selected = all[Math.floor(Math.random() * all.length)];
                    followMode = true;
                } else {
                    selected = null;
                    followMode = false;
                    dom.selPanel.style.display = 'none';
                    dom.selPanel._creature = null;
                }
            }
        }
    }
    function loop() {
        var frameStart = performance.now();
        if (lastTime === 0) lastTime = frameStart;
        var dt = Math.min((frameStart - lastTime) / 16.667, 3);
        lastTime = frameStart;
        ECOSIM._selected = selected;
        if (!paused) {
            tick += dt;
            _spawnFood(dt);
            ECOSIM.Food.update(world, dt);
            ECOSIM.SpitSystem.buildGrid(world);
            _updateRewards();
            _updateHerbivores(dt);
            _averageGenome('herbivore', dt);
            ECOSIM.TrailSystem.update(world.herbivores, dt);
            _updateCarnivores(dt);
            _averageGenome('carnivore', dt);
            _averageSharedGenome(dt);
            ECOSIM.SFX.startLoop('bg_loop', 'bg', 0, 0, function () { return 1; });
            ECOSIM.SFX.startLoop('wind_bg', 'wind', ECOSIM.Renderer.cam.x, ECOSIM.Renderer.cam.y, ECOSIM.SFX._audibleWind);
            ECOSIM.SFX.tick(dt);
            ECOSIM.Physics.step(world.herbivores, world.food, world.carnivores, world.W, world.H);
            _processFights(dt);
            _removeDead(world.herbivores);
            _removeDead(world.carnivores);
            for (var i = world.packs.length - 1; i >= 0; i--) {
                world.packs[i].update(world);
            }
            ECOSIM.SparksSystem.update(dt);
            ECOSIM.PheromoneSystem.update(world, dt);
            ECOSIM.SpitSystem.update(world, dt);
            _ensureMinPopulation('herbivore', ECOSIM.Herbivore);
            _ensureMinPopulation('carnivore', ECOSIM.Carnivore);
        }
        _updateCamera();
        ECOSIM.Renderer.draw(world, tick, selected, followMode);
        fpsFrames++;
        var now = performance.now();
        if (now - fpsLast >= 1000) {
            fps = fpsFrames;
            fpsFrames = 0;
            fpsLast = now;
        }
        updateStats();
        _checkSelected();
        if (fpsCap > 0) {
            var elapsed = performance.now() - frameStart;
            var delay = Math.max(0, 1000 / fpsCap - elapsed);
            if (delay >= 4) {
                setTimeout(loop, delay);
            } else {
                requestAnimationFrame(loop);
            }
        } else {
            requestAnimationFrame(loop);
        }
    }
    function updateStats() {
        var herbCount = world.herbivores.length;
        var carnCount = world.carnivores.length;
        var total = herbCount + carnCount;
        var herbPct = total > 0 ? (herbCount / total * 100) : 50;
        if (_lastStats.herbPct !== herbPct) {
            dom.popHerb.style.width = herbPct + '%';
            dom.popCarn.style.width = (100 - herbPct) + '%';
            _lastStats.herbPct = herbPct;
        }
        if (_lastStats.herbCount !== herbCount) {
            dom.popHerbVal.textContent = String(herbCount);
            _lastStats.herbCount = herbCount;
        }
        if (_lastStats.carnCount !== carnCount) {
            dom.popCarnVal.textContent = String(carnCount);
            _lastStats.carnCount = carnCount;
        }
        if (_lastStats.total !== total) {
            dom.popLabel.textContent = String(total);
            _lastStats.total = total;
        }
        if (_lastStats.foodCount !== world.food.length) {
            dom.sFood.textContent = String(world.food.length);
            _lastStats.foodCount = world.food.length;
        }
        dom.sTime.textContent = String(Math.floor(tick / 60));
        dom.sFps.textContent = String(fps);
        dom.sZoom.textContent = ECOSIM.Renderer.cam.z.toFixed(2);
        if (tick - _maxGenTick > CONST.STATS_CACHE_TICK) {
            var mg = 0;
            for (var i = 0; i < world.herbivores.length; i++) {
                if (world.herbivores[i].gen > mg) mg = world.herbivores[i].gen;
            }
            for (var i = 0; i < world.carnivores.length; i++) {
                if (world.carnivores[i].gen > mg) mg = world.carnivores[i].gen;
            }
            _maxGenCache = mg;
            _maxGenTick = tick;
        }
        dom.sGen.textContent = String(_maxGenCache);
    }
    function groupVision(arr) {
        var counts = {};
        for (var i = 0; i < arr.length; i++) {
            var t = arr[i].type;
            counts[t] = (counts[t] || 0) + 1;
        }
        return counts;
    }
    function buildGroupStr(grouped) {
        var parts = [];
        for (var t in grouped) {
            var label;
            if (t === 'food') label = 'Food';
            else if (t === 'carnivore') label = 'Carnivore';
            else if (t === 'prey') label = 'Prey';
            else if (t === 'mate') label = 'Mate';
            else label = 'Herbivore';
            parts.push(label + ' x' + grouped[t]);
        }
        return parts.join(', ');
    }
    function escapeHtml(s) {
        return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
    function updateSelected(c) {
        var d = c.dna;
        var isCarnivore = world.carnivores.indexOf(c) >= 0;
        var sel = dom.selPanel;
        var dnaKey = d.size + ',' + d.speed + ',' + d.sense + ',' + d.metabolism + ',' + d.mouth + ',' + d.eyes + ',' + d.ears + ',' + d.nose + ',' + (d.special !== undefined ? d.special : '') + ',' + d.r + ',' + d.g + ',' + d.b + ',' + d.turnSpeed;
        var isAlpha = !!(c.pack && c.pack.leader === c);
        var isBeta = false;
        if (c.pack && !isAlpha) {
            var adultChild = null;
            for (var i = 0; i < c.pack.children.length; i++) {
                var ch = c.pack.children[i];
                if (ch.alive && ch.currentSize >= ch.dna.size * 0.8) {
                    if (!adultChild || ch.age > adultChild.age) adultChild = ch;
                }
            }
            isBeta = c === (adultChild || c.pack.partner);
        }
        if (sel._creature !== c || sel._gen !== c.gen || sel._kids !== c.kids || sel._dnaKey !== dnaKey || sel._isAlpha !== isAlpha || sel._isBeta !== isBeta) {
            sel._creature = c;
            sel._gen = c.gen;
            sel._kids = c.kids;
            sel._dnaKey = dnaKey;
            sel._isAlpha = isAlpha;
            sel._isBeta = isBeta;
            var genderLabel = c.gender === 'male' ? '\u2642 MALE' : '\u2640 FEMALE';
            if (isAlpha) genderLabel += ' (Alpha)';
            else if (isBeta) genderLabel += ' (Beta)';
            var genderColor = c.gender === 'male' ? '#80a0ff' : '#ff80b0';
            var header = isCarnivore ? '<h3 style="color:#ff4433">CARNIVORE</h3>' : '<h3>HERBIVORE</h3>';
            sel.innerHTML = header +
                    '<div class="feat" style="color:' + genderColor + '" id="sel-gender">' + escapeHtml(genderLabel) + '</div>' +
                '<div class="feat"><div style="display:flex;align-items:center;gap:6px"><span style="min-width:36px">Energy</span><div style="flex:1;height:8px;background:#1a1a2a;border-radius:4px;overflow:hidden"><div id="sel-energy-bar" style="width:100%;height:100%;background:#40c040;border-radius:4px"></div></div><span id="sel-energy-val" style="min-width:24px;text-align:right">' + escapeHtml(String(Math.floor(c.energy))) + '</span></div></div>' +
                '<div class="feat">Speed: <span id="sel-speed-val">' + escapeHtml(Math.sqrt(c.vx * c.vx + c.vy * c.vy).toFixed(2)) + '</span> / <span id="sel-speed-max">' + escapeHtml(d.speed.toFixed(2)) + '</span></div>' +
                '<div style="display:flex;gap:12px;margin-top:4px"><div style="flex:1">' +
                    '<div class="feat">Size: <span id="sel-size">' + escapeHtml(d.size.toFixed(1)) + '</span></div>' +
                    '<div class="feat">Kids: <span id="sel-kids">' + escapeHtml(String(c.kids)) + '</span></div>' +
                    '<div class="feat">Sense: <span id="sel-sense">' + escapeHtml(String(Math.floor(d.sense))) + '</span></div>' +
                    '<div class="feat"' + (d.eyes === 0 ? ' style="color:#607080"' : '') + '>Eyes: <span id="sel-eyes">' + escapeHtml(String(d.eyes)) + '</span></div>' +
                    '<div class="feat"' + (d.ears === 0 ? ' style="color:#607080"' : '') + '>Ears: <span id="sel-ears">' + escapeHtml(String(d.ears)) + '</span></div>' +
                '</div><div style="flex:1">' +
                    '<div class="feat">Gen: <span id="sel-gen">' + escapeHtml(String(c.gen)) + '</span></div>' +
                    '<div class="feat">Age: <span id="sel-age">' + escapeHtml(String(Math.floor(c.age / 60))) + '</span></div>' +
                    '<div class="feat"' + (d.nose === 0 ? ' style="color:#607080"' : '') + '>Nose: <span id="sel-nose">' + escapeHtml(String(d.nose)) + '</span></div>' +
                    '<div class="feat"' + (d.mouth === 0 ? ' style="color:#607080"' : '') + '>Mouth: <span id="sel-mouth">' + escapeHtml(String(d.mouth)) + '</span></div>' +
                    (function(){var s='';for(var si=0;si<c.specials.length;si++){var sp=c.specials[si];var sc=sp==='ice'?'#40c0ff':'#c8c040';var sn=sp==='trail'?'Poison':sp.charAt(0).toUpperCase()+sp.slice(1);s+='<div class="feat" style="color:'+sc+'">'+escapeHtml(sn)+'</div>';}return s;})() +
                '</div></div>' +
                '<div id="sel-senses" class="sel-senses">' +
                    '<div id="sel-seeing" class="feat" style="color:#607080"></div>' +
                    '<div id="sel-smelling" class="feat" style="color:#607080"></div>' +
                    '<div id="sel-hearing" class="feat" style="color:#607080"></div>' +
                '</div>' +
                '<div id="sel-toggle" class="sel-toggle">▲</div>';
            sel.style.display = 'block';
            sel._energyBar = document.getElementById('sel-energy-bar');
            sel._energyVal = document.getElementById('sel-energy-val');
            sel._speedVal = document.getElementById('sel-speed-val');
            sel._age = document.getElementById('sel-age');
            sel._seeing = document.getElementById('sel-seeing');
            sel._smelling = document.getElementById('sel-smelling');
            sel._hearing = document.getElementById('sel-hearing');
            var sensesHidden = localStorage.getItem(CONST.SENSES_KEY) === '1';
            if (sensesHidden) {
                var sw = document.getElementById('sel-senses');
                var tg = document.getElementById('sel-toggle');
                if (sw) sw.style.display = 'none';
                if (tg) tg.textContent = '\u25BC';
            }
            return;
        }
        var energyPct = Math.max(0, Math.min(100, c.energy));
        var energyColor = energyPct > 60 ? '#40c040' : energyPct > 30 ? '#c0c040' : '#c04040';
        sel._energyBar.style.width = energyPct + '%';
        sel._energyBar.style.background = energyColor;
        sel._energyVal.textContent = Math.floor(c.energy);
        sel._speedVal.textContent = Math.sqrt(c.vx * c.vx + c.vy * c.vy).toFixed(2);
        sel._age.textContent = Math.floor(c.age / 60);
        var eyeSvg = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.3" style="vertical-align:middle;margin-right:3px"><ellipse cx="8" cy="8" rx="6" ry="4"/><circle cx="8" cy="8" r="2" fill="currentColor"/></svg>';
        var earSvg = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;margin-right:3px"><path d="M6 8.5a6.5 6.5 0 1 1 13 0c0 6-6 6-6 10a3.5 3.5 0 1 1-7 0"/><path d="M15 8.5a2.5 2.5 0 0 0-5 0v1a2 2 0 1 1 0 4"/></svg>';
        var noseSvg = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:middle;margin-right:3px"><path d="M8 4 C12 6, 16 11, 16 17 C16 21, 10 21, 5 17"/><path d="M10 15 C9 17, 7 18, 5 17"/></svg>';
        if (c.vision && c.vision.length > 0) {
            var eyeVision = [], noseVision = [], earVision = [];
            for (var i = 0; i < c.vision.length; i++) {
                var src = c.vision[i].source;
                if (!src) eyeVision.push(c.vision[i]);
                else if (src === 'nose') noseVision.push(c.vision[i]);
                else if (src === 'ear') earVision.push(c.vision[i]);
            }
            sel._seeing.innerHTML = c.dna.eyes > 0 ? (eyeSvg + (eyeVision.length > 0 ? buildGroupStr(groupVision(eyeVision)) : 'N/A')) : '';
            sel._smelling.innerHTML = c.dna.nose > 0 ? (noseSvg + (noseVision.length > 0 ? buildGroupStr(groupVision(noseVision)) : 'N/A')) : '';
            sel._hearing.innerHTML = c.dna.ears > 0 ? (earSvg + (earVision.length > 0 ? buildGroupStr(groupVision(earVision)) : 'N/A')) : '';
        } else {
            sel._seeing.innerHTML = c.dna.eyes > 0 ? (eyeSvg + 'N/A') : '';
            sel._smelling.innerHTML = c.dna.nose > 0 ? (noseSvg + 'N/A') : '';
            sel._hearing.innerHTML = c.dna.ears > 0 ? (earSvg + 'N/A') : '';
        }
    }
    function setupInput() {
        var canvas = ECOSIM.Renderer.canvas;
        canvas.addEventListener('mousedown', function (e) {
            if (e.button === 2) {
                e.preventDefault();
                dragStart = { x: e.clientX, y: e.clientY, cx: ECOSIM.Renderer.cam.x, cy: ECOSIM.Renderer.cam.y };
                dragging = true;
                return;
            }
            var wp = ECOSIM.Renderer.screenToWorld(e.clientX, e.clientY);
            var best = null, bestDist = 30;
            for (var i = 0; i < world.herbivores.length; i++) {
                var c = world.herbivores[i];
                var dx = c.x - wp.x, dy = c.y - wp.y;
                var dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < bestDist) { bestDist = dist; best = c; }
            }
            for (var i = 0; i < world.carnivores.length; i++) {
                var p = world.carnivores[i];
                var dx = p.x - wp.x, dy = p.y - wp.y;
                var dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < bestDist) { bestDist = dist; best = p; }
            }
            if (best) {
                selected = best;
                followMode = true;
                zoomFrames = 60;
            } else {
                selected = null;
                followMode = false;
                dom.selPanel.style.display = 'none';
                dom.selPanel._creature = null;
            }
        });
        canvas.addEventListener('mousemove', function (e) {
            if (dragging && dragStart) {
                followMode = false;
                var dx = (e.clientX - dragStart.x) / ECOSIM.Renderer.cam.z;
                var dy = (e.clientY - dragStart.y) / ECOSIM.Renderer.cam.z;
                ECOSIM.Renderer.cam.x = dragStart.cx - dx;
                ECOSIM.Renderer.cam.y = dragStart.cy - dy;
            }
        });
        canvas.addEventListener('mouseup', function () {
            dragging = false;
            dragStart = null;
        });
        canvas.addEventListener('wheel', function (e) {
            e.preventDefault();
            zoomFrames = 0;
            var zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
            ECOSIM.Renderer.cam.z = Math.max(0.15, Math.min(3, ECOSIM.Renderer.cam.z * zoomFactor));
        });
        canvas.addEventListener('contextmenu', function (e) {
            e.preventDefault();
        });
        var touchStart = null, touchMoved = false, pinchDist = 0;
        canvas.addEventListener('touchstart', function (e) {
            e.preventDefault();
            if (e.touches.length === 1) {
                var t = e.touches[0];
                touchStart = { x: t.clientX, y: t.clientY, cx: ECOSIM.Renderer.cam.x, cy: ECOSIM.Renderer.cam.y, t: Date.now() };
                touchMoved = false;
            } else if (e.touches.length === 2) {
                var dx = e.touches[0].clientX - e.touches[1].clientX;
                var dy = e.touches[0].clientY - e.touches[1].clientY;
                pinchDist = Math.sqrt(dx * dx + dy * dy);
                touchStart = null;
            }
        });
        canvas.addEventListener('touchmove', function (e) {
            e.preventDefault();
            if (e.touches.length === 1 && touchStart) {
                var t = e.touches[0];
                var dx = t.clientX - touchStart.x;
                var dy = t.clientY - touchStart.y;
                if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
                    touchMoved = true;
                    ECOSIM.Renderer.cam.x = touchStart.cx - dx / ECOSIM.Renderer.cam.z;
                    ECOSIM.Renderer.cam.y = touchStart.cy - dy / ECOSIM.Renderer.cam.z;
                }
            } else if (e.touches.length === 2) {
                var dx = e.touches[0].clientX - e.touches[1].clientX;
                var dy = e.touches[0].clientY - e.touches[1].clientY;
                var dist = Math.sqrt(dx * dx + dy * dy);
                if (pinchDist > 0) {
                    var factor = dist / pinchDist;
                    ECOSIM.Renderer.cam.z = Math.max(0.15, Math.min(3, ECOSIM.Renderer.cam.z * factor));
                }
                pinchDist = dist;
                touchStart = null;
            }
        });
        canvas.addEventListener('touchend', function (e) {
            if (e.touches.length === 0 && touchStart && !touchMoved) {
                if (Date.now() - touchStart.t < 300) {
                    var wp = ECOSIM.Renderer.screenToWorld(touchStart.x, touchStart.y);
                    var best = null, bestDist = 30;
                    for (var i = 0; i < world.herbivores.length; i++) {
                        var c = world.herbivores[i];
                        var dx = c.x - wp.x, dy = c.y - wp.y;
                        var dist = Math.sqrt(dx * dx + dy * dy);
                        if (dist < bestDist) { bestDist = dist; best = c; }
                    }
                    for (var i = 0; i < world.carnivores.length; i++) {
                        var p = world.carnivores[i];
                        var dx = p.x - wp.x, dy = p.y - wp.y;
                        var dist = Math.sqrt(dx * dx + dy * dy);
                        if (dist < bestDist) { bestDist = dist; best = p; }
                    }
                    if (best) {
                        selected = best;
                        followMode = true;
                        zoomFrames = 60;
                    } else {
                        selected = null;
                        followMode = false;
                        dom.selPanel.style.display = 'none';
                        dom.selPanel._creature = null;
                    }
                }
            }
            touchStart = null;
        });
    }
    function setupUI() {
        document.addEventListener('click', function (e) {
            var target = e.target;
            if (target.closest('.btn') || target.closest('#start-btn') || target.closest('.ctrl-toggle') || target.closest('.sel-toggle')) {
                ECOSIM.SFX.playUI('btn');
            }
        });
        dom.bPause.addEventListener('click', function () {
            paused = !paused;
            this.classList.toggle('on', paused);
            this.querySelector('.icon-pause').style.display = paused ? 'none' : '';
            this.querySelector('.icon-play').style.display = paused ? '' : 'none';
        });
        dom.bMute.addEventListener('click', function () {
            ECOSIM.SFX.setMuted(!ECOSIM.SFX._muted);
            this.querySelector('.icon-audio-on').style.display = ECOSIM.SFX._muted ? 'none' : '';
            this.querySelector('.icon-audio-off').style.display = ECOSIM.SFX._muted ? '' : 'none';
            this.classList.toggle('on', ECOSIM.SFX._muted);
            localStorage.setItem(CONST.MUTE_KEY, ECOSIM.SFX._muted ? '1' : '0');
        });
        dom.bClear.addEventListener('click', clearWorld);
        dom.bHardReset.addEventListener('click', resetAll);
        dom.bFpsCap.addEventListener('click', function () {
            var labels = { '0': 'FPS: Off', '60': 'FPS: 60', '30': 'FPS: 30' };
            var values = [0, 60, 30];
            var idx = values.indexOf(fpsCap);
            fpsCap = values[(idx + 1) % values.length];
            this.textContent = labels[String(fpsCap)] || 'FPS: Off';
            this.classList.toggle('on', fpsCap !== 0);
            localStorage.setItem(CONST.FPS_KEY, String(fpsCap));
        });
        dom.bNN.addEventListener('click', function () {
            nnEnabled = !nnEnabled;
            this.textContent = nnEnabled ? 'NN: On' : 'NN: Off';
            this.classList.toggle('on', nnEnabled);
            ECOSIM.nnEnabled = nnEnabled;
            dom.nnControls.classList.toggle('show', nnEnabled);
            localStorage.setItem(CONST.NN_KEY, nnEnabled ? '1' : '0');
            if (nnEnabled) {
                _loadGenomes();
                ECOSIM.initSpeciesGenomes();
                for (var i = 0; i < world.herbivores.length; i++) {
                    var c = world.herbivores[i];
                    if (!c.brain) {
                        c.brain = new ECOSIM.SNN();
                        c._brainSynced = true;
                        c._lastEnergy = c.energy;
                    }
                    c.brain.syncInputHidden(ECOSIM.herbivoreGenome);
                    c.brain.syncSpeciesWeights(ECOSIM.herbivoreGenome);
                    c.brain.syncSharedWeights(ECOSIM.sharedGenome);
                }
                for (var i = 0; i < world.carnivores.length; i++) {
                    var p = world.carnivores[i];
                    if (!p.brain) {
                        p.brain = new ECOSIM.SNN();
                        p._brainSynced = true;
                        p._lastEnergy = p.energy;
                    }
                    p.brain.syncInputHidden(ECOSIM.carnivoreGenome);
                    p.brain.syncSpeciesWeights(ECOSIM.carnivoreGenome);
                    p.brain.syncSharedWeights(ECOSIM.sharedGenome);
                }
            } else {
                _saveGenomes();
                for (var i = 0; i < world.herbivores.length; i++) {
                    var c = world.herbivores[i];
                    delete c.brain;
                    delete c._brainSynced;
                    delete c._lastEnergy;
                    delete c._lastReward;
                    delete c._nnSocial;
                    delete c._nnFight;
                    delete c._justMated;
                    delete c._justAte;
                    delete c._hitBoundary;
                    delete c._justParalyzed;
                }
                for (var i = 0; i < world.carnivores.length; i++) {
                    var p = world.carnivores[i];
                    delete p.brain;
                    delete p._brainSynced;
                    delete p._lastEnergy;
                    delete p._lastReward;
                    delete p._nnSocial;
                    delete p._nnFight;
                    delete p._justMated;
                    delete p._justAte;
                    delete p._hitBoundary;
                    delete p._justParalyzed;
                }
            }
        });
        dom.bNNExport.addEventListener('click', function () {
            var data = {
                herb: ECOSIM.herbivoreGenome,
                carn: ECOSIM.carnivoreGenome,
                shared: ECOSIM.sharedGenome
            };
            var blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
            var url = URL.createObjectURL(blob);
            var a = document.createElement('a');
            a.href = url;
            var now = new Date();
             var pad = function (n) { return String(n).padStart(2, '0'); };
            var dateStr = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
            var timeStr = pad(now.getHours()) + '-' + pad(now.getMinutes()) + '-' + pad(now.getSeconds());
            a.download = 'ecosim_genomes_' + dateStr + '_' + timeStr + '.json';
            a.click();
            URL.revokeObjectURL(url);
        });
        dom.bNNImport.addEventListener('click', function () {
            var input = document.createElement('input');
            input.type = 'file';
            input.accept = '.json';
            input.addEventListener('change', function () {
                var file = input.files[0];
                if (!file) return;
                var reader = new FileReader();
                reader.addEventListener('load', function () {
                    try {
                        var data = JSON.parse(reader.result);
                        var speciesSize = ECOSIM.SNN_IDX.INPUT_HIDDEN_COUNT + ECOSIM.SNN_IDX.HIDDEN_SPECIES_COUNT;
                        if (data.herb) {
                            ECOSIM.herbivoreGenome = data.herb;
                            if (ECOSIM.herbivoreGenome.length > speciesSize) ECOSIM.herbivoreGenome.length = speciesSize;
                            while (ECOSIM.herbivoreGenome.length < speciesSize) ECOSIM.herbivoreGenome.push(Math.random() * 2 - 1);
                        }
                        if (data.carn) {
                            ECOSIM.carnivoreGenome = data.carn;
                            if (ECOSIM.carnivoreGenome.length > speciesSize) ECOSIM.carnivoreGenome.length = speciesSize;
                            while (ECOSIM.carnivoreGenome.length < speciesSize) ECOSIM.carnivoreGenome.push(Math.random() * 2 - 1);
                        }
                        if (data.shared) {
                            ECOSIM.sharedGenome = data.shared;
                            var sharedSize = ECOSIM.SNN_IDX.HIDDEN_SHARED_COUNT;
                            if (ECOSIM.sharedGenome.length > sharedSize) ECOSIM.sharedGenome.length = sharedSize;
                            while (ECOSIM.sharedGenome.length < sharedSize) ECOSIM.sharedGenome.push(Math.random() * 2 - 1);
                        }
                        for (var i = 0; i < world.herbivores.length; i++) {
                            var c = world.herbivores[i];
                            if (c.brain) {
                                c.brain.syncInputHidden(ECOSIM.herbivoreGenome);
                                c.brain.syncSpeciesWeights(ECOSIM.herbivoreGenome);
                                c.brain.syncSharedWeights(ECOSIM.sharedGenome);
                            }
                        }
                        for (var i = 0; i < world.carnivores.length; i++) {
                            var p = world.carnivores[i];
                            if (p.brain) {
                                p.brain.syncInputHidden(ECOSIM.carnivoreGenome);
                                p.brain.syncSpeciesWeights(ECOSIM.carnivoreGenome);
                                p.brain.syncSharedWeights(ECOSIM.sharedGenome);
                            }
                        }
                    } catch (e) {}
                });
                reader.readAsText(file);
            });
            input.click();
        });
        var ctrlToggle = document.getElementById('ctrl-toggle');
        var ctrlOptions = document.getElementById('ctrl-options');
        var ctrlVal = localStorage.getItem(CONST.OPTIONS_KEY);
        var ctrlHidden = ctrlVal === '1';
        ctrlOptions.style.display = ctrlHidden ? 'none' : '';
        ctrlToggle.textContent = ctrlHidden ? '▼' : '▲';
        ctrlToggle.addEventListener('click', function () {
            var hidden = ctrlOptions.style.display === 'none';
            ctrlOptions.style.display = hidden ? '' : 'none';
            this.textContent = hidden ? '▲' : '▼';
            localStorage.setItem(CONST.OPTIONS_KEY, hidden ? '0' : '1');
        });
        dom.bFs.addEventListener('click', function () {
            var doc = document;
            if (!doc.fullscreenElement && !doc.webkitFullscreenElement) {
                var el = document.documentElement;
                if (el.requestFullscreen) el.requestFullscreen();
                else if (el.webkitRequestFullscreen) el.webkitRequestFullscreen();
            } else {
                if (doc.exitFullscreen) doc.exitFullscreen();
                else if (doc.webkitExitFullscreen) doc.webkitExitFullscreen();
            }
        });
        function updateFsBtn() {
            var doc = document;
            var fs = !!(doc.fullscreenElement || doc.webkitFullscreenElement);
            dom.bFs.querySelector('.icon-fs-enter').style.display = fs ? 'none' : '';
            dom.bFs.querySelector('.icon-fs-exit').style.display = fs ? '' : 'none';
            dom.bFs.classList.toggle('on', fs);
            document.documentElement.classList.toggle('fs', fs);
        }
        document.addEventListener('fullscreenchange', updateFsBtn);
        document.addEventListener('webkitfullscreenchange', updateFsBtn);
        dom.selPanel.addEventListener('click', function (e) {
            var target = e.target;
            if (target.id === 'sel-toggle') {
                var sensesWrap = document.getElementById('sel-senses');
                if (!sensesWrap) return;
                var hidden = sensesWrap.style.display === 'none';
                sensesWrap.style.display = hidden ? '' : 'none';
                target.textContent = hidden ? '\u25B2' : '\u25BC';
                localStorage.setItem(CONST.SENSES_KEY, hidden ? '0' : '1');
            }
        });
    }
    return { init: init };
})();
ECOSIM.init = ECOSIM_APP.init;
window.addEventListener('load', ECOSIM.init);
