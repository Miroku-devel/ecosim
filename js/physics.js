'use strict';

var Physics = (function () {
    function SpatialGrid(cellSize, worldW, worldH) {
        this.cellSize = cellSize;
        this.cols = Math.ceil(worldW / cellSize);
        this.rows = Math.ceil(worldH / cellSize);
        this.cells = new Array(this.cols * this.rows);
        this._result = [];
    }
    SpatialGrid.prototype.clear = function () {
        for (var i = 0; i < this.cells.length; i++) {
            if (this.cells[i]) this.cells[i].length = 0;
        }
    };
    SpatialGrid.prototype._key = function (cx, cy) {
        return cy * this.cols + cx;
    };
    SpatialGrid.prototype.insert = function (obj, x, y) {
        var cx = Math.floor(x / this.cellSize);
        var cy = Math.floor(y / this.cellSize);
        cx = Math.max(0, Math.min(this.cols - 1, cx));
        cy = Math.max(0, Math.min(this.rows - 1, cy));
        var k = this._key(cx, cy);
        if (!this.cells[k]) this.cells[k] = [];
        this.cells[k].push(obj);
    };
    SpatialGrid.prototype.query = function (x, y, radius) {
        var minCx = Math.floor((x - radius) / this.cellSize) - 1;
        var maxCx = Math.floor((x + radius) / this.cellSize) + 1;
        var minCy = Math.floor((y - radius) / this.cellSize) - 1;
        var maxCy = Math.floor((y + radius) / this.cellSize) + 1;
        minCx = Math.max(0, minCx);
        maxCx = Math.min(this.cols - 1, maxCx);
        minCy = Math.max(0, minCy);
        maxCy = Math.min(this.rows - 1, maxCy);
        var result = this._result;
        result.length = 0;
        for (var cy = minCy; cy <= maxCy; cy++) {
            for (var cx = minCx; cx <= maxCx; cx++) {
                var cell = this.cells[this._key(cx, cy)];
                if (!cell) continue;
                for (var i = 0; i < cell.length; i++) {
                    result.push(cell[i]);
                }
            }
        }
        return result;
    };
    var grid;
    var nextId = 1;
    var _frame = 0;
    var _worldCX = 1500, _worldCY = 1500, _worldR = 1500;
    var _normResult = { x: 0, y: 0, len: 0 };
    function _safeNormalize(dx, dy) {
        var lenSq = dx * dx + dy * dy;
        if (lenSq < 0.0001) { _normResult.x = 1; _normResult.y = 0; _normResult.len = 0; return _normResult; }
        var len = Math.sqrt(lenSq);
        _normResult.x = dx / len;
        _normResult.y = dy / len;
        _normResult.len = len;
        return _normResult;
    }
    function _clampToWorld(x, y, margin) {
        var dx = x - _worldCX, dy = y - _worldCY;
        var maxDist = _worldR - (margin || 5);
        var distSq = dx * dx + dy * dy;
        var maxDistSq = maxDist * maxDist;
        if (distSq > maxDistSq && distSq > 0.0001) {
            var dist = Math.sqrt(distSq);
            return { x: _worldCX + (dx / dist) * maxDist, y: _worldCY + (dy / dist) * maxDist };
        }
        if (distSq <= 0.0001) {
            return { x: _worldCX + (Math.random() - 0.5) * 50, y: _worldCY + (Math.random() - 0.5) * 50 };
        }
        return { x: x, y: y };
    }
    function init(worldW, worldH) {
        grid = new SpatialGrid(60, worldW, worldH);
        _frame = 0;
        _worldCX = worldW / 2;
        _worldCY = worldH / 2;
        _worldR = worldW / 2;
    }
    function assignId(obj) {
        if (!obj.__gridId) obj.__gridId = nextId++;
        return obj.__gridId;
    }
    function buildGrid(orgs, food, carnivores) {
        grid.clear();
        for (var i = 0; i < orgs.length; i++) {
            var c = orgs[i];
            if (!c.alive || c.deathTimer > 0) continue;
            assignId(c);
            c.__type = 'herbivore';
            grid.insert(c, c.x, c.y);
        }
        for (var i = 0; i < food.length; i++) {
            var f = food[i];
            assignId(f);
            f.__type = 'food';
            grid.insert(f, f.x, f.y);
        }
        if (carnivores) {
            for (var i = 0; i < carnivores.length; i++) {
                var p = carnivores[i];
                if (!p.alive || p.deathTimer > 0) continue;
                assignId(p);
                p.__type = 'carnivore';
                grid.insert(p, p.x, p.y);
            }
        }
    }
    function _resolveCollisionPush(a, b) {
        var dx = b.x - a.x;
        var dy = b.y - a.y;
        var distSq = dx * dx + dy * dy;
        var minDist = a.currentSize + b.currentSize;
        if (!(distSq < minDist * minDist && distSq > 0.0001)) return false;
        var safe = _safeNormalize(dx, dy);
        var nx = safe.x, ny = safe.y;
        var overlap = minDist - safe.len;
        var massA = a.currentSize * a.currentSize;
        var massB = b.currentSize * b.currentSize;
        var totalMass = massA + massB;
        var pushA = totalMass > 0 ? overlap * (massB / totalMass) * 0.5 : 0;
        var pushB = totalMass > 0 ? overlap * (massA / totalMass) * 0.5 : 0;
        a.x -= nx * pushA;
        a.y -= ny * pushA;
        var clamped = _clampToWorld(a.x, a.y, a.currentSize + 5);
        a.x = clamped.x; a.y = clamped.y;
        b.x += nx * pushB;
        b.y += ny * pushB;
        clamped = _clampToWorld(b.x, b.y, b.currentSize + 5);
        b.x = clamped.x; b.y = clamped.y;
        return { nx: nx, ny: ny, overlap: overlap, totalMass: totalMass, safe: { x: nx, y: ny, len: safe.len } };
    }
    function resolveHerbivoreCollisions(orgs) {
        for (var i = 0; i < orgs.length; i++) {
            var a = orgs[i];
            if (!a.alive || a.deathTimer > 0) continue;
            var neighbors = grid.query(a.x, a.y, a.currentSize + 20);
            for (var j = 0; j < neighbors.length; j++) {
                var b = neighbors[j];
                if (b === a || !b.alive || b.__type !== 'herbivore' || b.deathTimer > 0) continue;
                if (a.__gridId > b.__gridId) continue;
                var result = _resolveCollisionPush(a, b);
                if (!result) continue;
                if (result.safe.len > 0.001) {
                    var relVx = a.vx - b.vx;
                    var relVy = a.vy - b.vy;
                    var relDotN = relVx * result.nx + relVy * result.ny;
                    if (relDotN > 0 && result.totalMass > 0) {
                        var restitution = 0.3;
                        var impulse = (1 + restitution) * relDotN / result.totalMass;
                        var massA = a.currentSize * a.currentSize;
                        var massB = b.currentSize * b.currentSize;
                        a.vx -= impulse * massB * result.nx;
                        a.vy -= impulse * massB * result.ny;
                        b.vx += impulse * massA * result.nx;
                        b.vy += impulse * massA * result.ny;
                        if (isNaN(a.vx) || !isFinite(a.vx)) a.vx = 0;
                        if (isNaN(a.vy) || !isFinite(a.vy)) a.vy = 0;
                        if (isNaN(b.vx) || !isFinite(b.vx)) b.vx = 0;
                        if (isNaN(b.vy) || !isFinite(b.vy)) b.vy = 0;
                    }
                }
                a.energy = Math.max(0, a.energy - 0.1);
                b.energy = Math.max(0, b.energy - 0.1);
            }
        }
    }
    function _applyFoodGain(entity, gain) {
        var eatThreshold = 20 + (entity._nnEatCarry || 0.5) * 60;
        var wasHungry = entity.energy < eatThreshold;
        if (entity.carryingFood > 0 || wasHungry) {
            var newEnergy = entity.energy + gain;
            if (newEnergy > 100) {
                entity.energy = 100;
                entity.carryingFood += newEnergy - 100;
            } else {
                entity.energy = newEnergy;
            }
            if (wasHungry) {
                entity._justAte = true;
            } else {
                entity._justAteFull = true;
            }
        } else {
            entity.carryingFood += gain;
        }
    }
    function detectFoodCollisions(orgs, food) {
        for (var i = 0; i < orgs.length; i++) {
            var c = orgs[i];
            if (!c.alive || c.deathTimer > 0) continue;
            if (c.preySource !== 'food') continue;
            var nearby = grid.query(c.x, c.y, c.currentSize + 10);
            for (var j = 0; j < nearby.length; j++) {
                var f = nearby[j];
                if (f.__type !== 'food' || f._eaten) continue;
                var dx = f.x - c.x;
                var dy = f.y - c.y;
                var distSq = dx * dx + dy * dy;
                var minDist = c.currentSize + f.size;
                if (distSq < minDist * minDist) {
                    var d = c.dna;
                    if (d.mouth === 0) continue;
                    if (c.carryingFood > 0 && c.energy >= 100) continue;
                    f._eaten = true;
                    f._fadeTimer = 0;
                    var gain = f.nutrition * (0.15 + d.mouth * 0.25);
                    _applyFoodGain(c, gain);
                    ECOSIM.SFX.play('e_eat', c.x, c.y);
                }
            }
        }
        var k = 0;
        for (var i = 0; i < food.length; i++) {
            if (!food[i]._eaten || food[i]._fadeTimer < CONST.FOOD_FADE_DURATION) food[k++] = food[i];
        }
        food.length = k;
    }
    function resolveWorldBounds(orgs, worldW, worldH) {
        var cx = worldW * 0.5, cy = worldH * 0.5, rad = worldW * 0.5;
        for (var i = 0; i < orgs.length; i++) {
            var c = orgs[i];
            if (!c.alive || c.deathTimer > 0) continue;
            var dx = c.x - cx, dy = c.y - cy;
            var distSq = dx * dx + dy * dy;
            var margin = c.currentSize + 5;
            var boundary = rad - margin;
            var repelZone = 80;
            var repelForce = 0.3;
            var repelled = false;
            if (distSq >= boundary * boundary) {
                var dist = Math.sqrt(distSq);
                var nx = dx / dist, ny = dy / dist;
                c.x = cx + nx * boundary;
                c.y = cy + ny * boundary;
                var dot = c.vx * nx + c.vy * ny;
                c.vx -= 2 * dot * nx;
                c.vy -= 2 * dot * ny;
                c.vx -= nx * repelForce;
                c.vy -= ny * repelForce;
                repelled = true;
                if (ECOSIM.nnEnabled) c._hitBoundary = true;
            } else {
                var innerBoundary = boundary - repelZone;
                if (distSq > innerBoundary * innerBoundary) {
                    var dist = Math.sqrt(distSq);
                    var safe = _safeNormalize(dx, dy);
                    var strength = (1 - (dist - innerBoundary) / repelZone) * repelForce;
                    c.vx -= safe.x * strength;
                    c.vy -= safe.y * strength;
                    var pull = (dist - innerBoundary) / repelZone * 0.5;
                    c.x -= safe.x * pull;
                    c.y -= safe.y * pull;
                    repelled = true;
                }
            }
            if (repelled) {
                c.angularVel = 0;
                c.angle = Math.atan2(c.vy, c.vx);
            }
        }
    }
    function detectCarnivoreCollisions(carnivores, orgs) {
        for (var i = 0; i < carnivores.length; i++) {
            var p = carnivores[i];
            if (!p.alive || p.deathTimer > 0) continue;
            var neighbors = grid.query(p.x, p.y, p.currentSize + 12);
            var pushDx = 0, pushDy = 0, pushCount = 0;
            for (var j = 0; j < neighbors.length; j++) {
                var c = neighbors[j];
                if (c === p || !c.alive || c.__type !== 'herbivore' || c.deathTimer > 0) continue;
                var dx = c.x - p.x;
                var dy = c.y - p.y;
                var distSq = dx * dx + dy * dy;
                var minDist = p.currentSize + c.currentSize;
                if (distSq < minDist * minDist) {
                    if (p.dna.mouth === 0) continue;
                    if (p.carryingFood > 0 && p.energy >= 100) continue;
                    var gain = c.currentSize * 8 * (0.15 + p.dna.mouth * 0.25);
                    c.killedBy = p;
                    c.deathTimer = CONST.DEATH_FADE_DURATION;
                    c.energy = 0;
                    _applyFoodGain(p, gain);
                    ECOSIM.SFX.play('c_eat', p.x, p.y);
                    if (distSq > 0.0001) {
                        var safe = _safeNormalize(dx, dy);
                        pushDx -= safe.x * p.currentSize * 0.5;
                        pushDy -= safe.y * p.currentSize * 0.5;
                        pushCount++;
                    }
                }
            }
            if (pushCount > 0) {
                p.x += pushDx;
                p.y += pushDy;
                var clamped = _clampToWorld(p.x, p.y, p.currentSize + 5);
                p.x = clamped.x; p.y = clamped.y;
            }
        }
    }
    function resolveCarnivoreCollisions(carnivores) {
        for (var i = 0; i < carnivores.length; i++) {
            var a = carnivores[i];
            if (!a.alive || a.deathTimer > 0) continue;
            var neighbors = grid.query(a.x, a.y, a.currentSize + 20);
            for (var j = 0; j < neighbors.length; j++) {
                var b = neighbors[j];
                if (b === a || !b.alive || b.__type !== 'carnivore' || b.deathTimer > 0) continue;
                if (a.__gridId > b.__gridId) continue;
                _resolveCollisionPush(a, b);
            }
        }
    }
    function step(orgs, food, carnivores, worldW, worldH) {
        buildGrid(orgs, food, carnivores);
        _frame++;
        var fullCollision = _frame % 2 === 0;
        if (fullCollision) {
            resolveHerbivoreCollisions(orgs);
        }
        detectFoodCollisions(orgs, food);
        if (carnivores && carnivores.length > 0) {
            detectFoodCollisions(carnivores, food);
            detectCarnivoreCollisions(carnivores, orgs);
            if (fullCollision) {
                resolveCarnivoreCollisions(carnivores);
                resolveWorldBounds(carnivores, worldW, worldH);
            }
        }
        if (fullCollision) {
            resolveWorldBounds(orgs, worldW, worldH);
        }
    }
    return {
        init: init,
        step: step,
        query: function (x, y, r) { return grid.query(x, y, r); }
    };
})();
ECOSIM.Physics = Physics;
