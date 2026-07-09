'use strict';

var TrailSystem = (function () {
    function Trail(maxLen) {
        this.buf = [];
        this.maxLen = maxLen || 80;
        this.head = 0;
        this.count = 0;
        this.fadeTimer = 0;
    }
    Trail.prototype.push = function (x, y) {
        this.buf[this.head] = { x: x, y: y };
        this.head = (this.head + 1) % this.maxLen;
        if (this.count < this.maxLen) this.count++;
    };
    Trail.prototype.clear = function () {
        this.count = 0;
        this.head = 0;
    };
    return {
     _trails: null,
     _creatureMap: null,
     _grid: null,
     _active: null,
    trailWidth: 10,
    init: function () {
        this._trails = [];
        this._creatureMap = {};
    },
    update: function (herbivores, dt) {
        var active = this._active;
        if (!active) active = this._active = {};
        for (var key in active) delete active[key];
        for (var i = 0; i < herbivores.length; i++) {
            var c = herbivores[i];
            if (!c.alive) continue;
            var id = c._trailId;
            if (id == null || !this._trails[id]) {
                id = this._trails.length;
                c._trailId = id;
                this._trails[id] = new Trail();
                this._creatureMap[String(id)] = c;
            }
            active[String(id)] = true;
            var trail = this._trails[id];
            var specialActive;
            var dangerNear = c._closestDanger && c._closestDanger.dist < 100;
            if (ECOSIM.nnEnabled && c.brain) {
                specialActive = c._nnSocial > 0.5 && dangerNear ? 1 : 0;
            } else {
                specialActive = dangerNear ? 1 : 0;
            }
            if (c.specials.indexOf('trail') >= 0 && specialActive && c.paralyzeTimer <= 0) {
                ECOSIM.SFX.startLoop('trail_' + id, 'trail', c.x, c.y, undefined);
                trail.push(c.x, c.y);
                trail.fadeTimer = 0;
            } else if (trail.count > 0) {
                ECOSIM.SFX.stopLoop('trail_' + id);
                trail.fadeTimer += dt;
                if (trail.fadeTimer >= CONST.TRAIL_FADE_DURATION) {
                    trail.clear();
                    trail.fadeTimer = 0;
                }
            } else {
                ECOSIM.SFX.stopLoop('trail_' + id);
            }
        }
        var _compactWrite = 0;
        for (var _ri = 0; _ri < this._trails.length; _ri++) {
            var sid2 = String(_ri);
            var creature2 = this._creatureMap[sid2];
            if (creature2 && active[sid2]) {
                if (_compactWrite !== _ri) {
                    this._trails[_compactWrite] = this._trails[_ri];
                    creature2._trailId = _compactWrite;
                    this._creatureMap[String(_compactWrite)] = creature2;
                    delete this._creatureMap[sid2];
                }
                _compactWrite++;
            } else {
                ECOSIM.SFX.stopLoop('trail_' + sid2);
                delete this._creatureMap[sid2];
            }
        }
        this._trails.length = _compactWrite;
    },
    forEachTrail: function (fn) {
        for (var id = 0; id < this._trails.length; id++) {
            var trail = this._trails[id];
            if (!trail || trail.count < 2) continue;
            var creature = this._creatureMap[String(id)];
            if (!creature || !creature.alive) continue;
            fn(trail, creature);
        }
    },
    trailDamage: 0.8,
    applyDamage: function (world, dt) {
        var cellSize = 30;
        var grid = this._grid;
        if (!grid) grid = this._grid = {};
        for (var key in grid) delete grid[key];
        var ts = this;
        ts.forEachTrail(function (trail, creature) {
            if (creature.specials.indexOf('trail') < 0) return;
            var n = trail.count;
            if (n < 2) return;
            var start = (trail.head - n + trail.maxLen) % trail.maxLen;
            for (var j = 0; j < n; j++) {
                var p = trail.buf[(start + j) % trail.maxLen];
                var key = Math.floor(p.x / cellSize) + ',' + Math.floor(p.y / cellSize);
                if (!grid[key]) grid[key] = {};
                grid[key][String(creature._trailId)] = true;
            }
        });
        for (var i = 0; i < world.carnivores.length; i++) {
            var carn = world.carnivores[i];
            if (!carn.alive) continue;
            var baseX = Math.floor(carn.x / cellSize);
            var baseY = Math.floor(carn.y / cellSize);
            var checked = {};
            var hit = false;
            for (var dx = -1; dx <= 1 && !hit; dx++) {
                for (var dy = -1; dy <= 1 && !hit; dy++) {
                    var cell = grid[(baseX + dx) + ',' + (baseY + dy)];
                    if (!cell) continue;
                    for (var tid in cell) {
                        if (checked[tid]) continue;
                        checked[tid] = true;
                        var nid = parseInt(tid, 10);
                        var trail = ts._trails[nid];
                        var creature = ts._creatureMap[tid];
                        if (!trail || !creature) continue;
                        var n = trail.count;
                        var start = (trail.head - n + trail.maxLen) % trail.maxLen;
                        for (var j = 0; j < n - 1 && !hit; j++) {
                            var p0 = trail.buf[(start + j) % trail.maxLen];
                            var p1 = trail.buf[(start + j + 1) % trail.maxLen];
                            var ddx = p1.x - p0.x, ddy = p1.y - p0.y;
                            var lenSq = ddx * ddx + ddy * ddy;
                            if (lenSq < 0.001) continue;
                            var t = ((carn.x - p0.x) * ddx + (carn.y - p0.y) * ddy) / lenSq;
                            t = Math.max(0, Math.min(1, t));
                            var cx = p0.x + t * ddx, cy = p0.y + t * ddy;
                            var distSq = (carn.x - cx) * (carn.x - cx) + (carn.y - cy) * (carn.y - cy);
                            var tw = TrailSystem.trailWidth;
                            var headW = tw * (0.3 + creature.currentSize * 0.06);
                            var tailW = tw * 0.3;
                            var prog = j / (n - 1);
                            var w = tailW + (headW - tailW) * prog;
                            var collisionR = w + carn.currentSize;
                                if (distSq < collisionR * collisionR) {
                                    carn.energy = Math.max(0, carn.energy - TrailSystem.trailDamage * dt);
                                    carn.poisonTimer = Math.max(carn.poisonTimer || 0, 30);
                                    if (carn.energy <= 0) { carn.killedBy = creature; carn.energy = 0; }
                                    hit = true;
                                }
                        }
                    }
                }
            }
        }
    }
    };
})();
ECOSIM.TrailSystem = TrailSystem;
