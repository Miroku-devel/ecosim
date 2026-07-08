'use strict';

var SpitSystem = (function () {
    function IceSpitCtor(x, y, source, creatorSize) {
        this.x = x;
        this.y = y;
        this.lifetime = CONST.POISON_LIFETIME;
        this.source = source || 'herbivore';
        this.creatorSize = creatorSize || 10;
    }
    IceSpitCtor.prototype.update = function (dt) {
        this.lifetime -= dt;
        if (this.vx || this.vy) {
            this.x += this.vx * dt;
            this.y += this.vy * dt;
        }
        return this.lifetime > 0;
    };
    return {
        releaseChance: 0.03,
        _cellSize: 120,
         _grid: null,
        _gridCols: 0,
        _gridRows: 0,
         _queryResult: [],
        buildGrid: function (world) {
            var cs = this._cellSize;
            var cols = Math.ceil(world.W / cs) || 0;
            var rows = Math.ceil(world.H / cs) || 0;
            var size = cols * rows;
            if (size === 0) return;
            if (!this._grid || this._grid.length !== size) {
                this._grid = new Array(size);
                for (var i = 0; i < size; i++) this._grid[i] = [];
            } else {
                for (var i = 0; i < size; i++) this._grid[i].length = 0;
            }
            this._gridCols = cols;
            this._gridRows = rows;
            for (var i = 0; i < world.poison.length; i++) {
                this._insert(world.poison[i]);
            }
        },
        _insert: function (p) {
            var cs = this._cellSize;
            var cx = Math.floor(p.x / cs);
            var cy = Math.floor(p.y / cs);
            if (cx < 0 || cx >= this._gridCols || cy < 0 || cy >= this._gridRows) return;
            this._grid[cy * this._gridCols + cx].push(p);
        },
        _query: function (x, y, radius) {
            var cs = this._cellSize;
            var cols = this._gridCols;
            var minCx = Math.max(0, Math.floor((x - radius) / cs));
            var maxCx = Math.min(cols - 1, Math.floor((x + radius) / cs));
            var minCy = Math.max(0, Math.floor((y - radius) / cs));
            var maxCy = Math.min(this._gridRows - 1, Math.floor((y + radius) / cs));
            var result = this._queryResult;
            result.length = 0;
            for (var cy = minCy; cy <= maxCy; cy++) {
                for (var cx = minCx; cx <= maxCx; cx++) {
                    var cell = this._grid[cy * cols + cx];
                    for (var i = 0; i < cell.length; i++) {
                        result.push(cell[i]);
                    }
                }
            }
            return result;
        },
        update: function (world, dt) {
            var k = 0;
            for (var i = 0; i < world.poison.length; i++) {
                if (world.poison[i].update(dt)) world.poison[k++] = world.poison[i];
            }
            world.poison.length = k;
        },
        spitAtPrey: function (carnivore, world) {
            if (carnivore.specials.indexOf('ice') < 0) return;
            if (world.poison.length >= CONST.MAX_POISON) return;
            var shouldSpit;
            if (ECOSIM.nnEnabled && carnivore.brain) {
                shouldSpit = Math.random() < carnivore._nnSocial;
            } else {
                shouldSpit = Math.random() < this.releaseChance;
            }
            if (!shouldSpit) return;
            var bestPrey = null;
            var bestPreyDist = Infinity;
            for (var i = 0; i < carnivore.vision.length; i++) {
                var v = carnivore.vision[i];
                if (v.type === 'prey' && v.dist < bestPreyDist) {
                    bestPreyDist = v.dist;
                    bestPrey = v;
                }
            }
            if (bestPrey && bestPreyDist < 60) {
                var speed = 6;
                var mouthX = carnivore.x + Math.cos(carnivore.angle) * carnivore.currentSize * 1.1;
                var mouthY = carnivore.y + Math.sin(carnivore.angle) * carnivore.currentSize * 1.1;
                var pellet = new IceSpitCtor(
                    mouthX,
                    mouthY,
                    'carnivore',
                    carnivore.currentSize
                );
                pellet.vx = Math.cos(carnivore.angle) * speed;
                pellet.vy = Math.sin(carnivore.angle) * speed;
                world.poison.push(pellet);
                this._insert(pellet);
                ECOSIM.SFX.play('spit', carnivore.x, carnivore.y);
            }
        },
        _applyPelletDamage: function (entity, sourceType, onHit) {
            var nearby = this._query(entity.x, entity.y, entity.currentSize + 8);
            for (var i = 0; i < nearby.length; i++) {
                var p = nearby[i];
                if (p.source !== sourceType) continue;
                var dx = p.x - entity.x;
                var dy = p.y - entity.y;
                var dist = dx * dx + dy * dy;
                var radius = entity.currentSize + 8;
                if (dist < radius * radius) {
                    onHit(entity, p, dist);
                }
            }
        },
        applyHerbivoreDamage: function (herbivore, world) {
            this._applyPelletDamage(herbivore, 'carnivore', function (h, p, dist) {
                if (h.paralyzeTimer <= 0) {
                    h.paralyzeTimer = 60;
                    h.vx = 0;
                    h.vy = 0;
                    if (ECOSIM.nnEnabled) h._justParalyzed = true;
                    ECOSIM.SFX.play('ice', h.x, h.y);
                }
            });
        }
    };
})();
ECOSIM.SpitSystem = SpitSystem;
