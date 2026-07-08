'use strict';

(function () {
    var _senseFoodList = [];
    var _senseSameList = [];
    var _senseOtherList = [];
    var _entryPool = [];
    var _entryPoolIndex = 0;
    function _allocEntry(obj, dx, dy, distSq) {
        var e = _entryPool[_entryPoolIndex];
        if (!e) {
            e = { obj: obj, dx: dx, dy: dy, distSq: distSq, compat: undefined };
            _entryPool[_entryPoolIndex] = e;
        } else {
            e.obj = obj;
            e.dx = dx;
            e.dy = dy;
            e.distSq = distSq;
            e.compat = undefined;
        }
        _entryPoolIndex++;
        return e;
    }
    var _castRayCandidates = [];
ECOSIM.Creature.prototype.getSenseRange = function () {
    return this.currentSize * 2 + this.dna.eyes * this.dna.sense * 0.8;
};
ECOSIM.Creature.prototype.getEyeLayout = function () {
    var n = Math.min(this.dna.eyes, 3);
    if (this.eyes && this.eyes.length === n) {
        for (var i = 0; i < n; i++) {
            var offset = n === 1 ? 0 : (i / (n - 1) - 0.5) * 0.5;
            this.eyes[i].localX = Math.cos(offset) * this.currentSize * 0.6;
            this.eyes[i].localY = Math.sin(offset) * this.currentSize * 0.6;
        }
        return this.eyes;
    }
    var spread = 0.5;
    var eyes = [];
    for (var i = 0; i < n; i++) {
        var offset = n === 1 ? 0 : (i / (n - 1) - 0.5) * spread;
        eyes.push({
            index: i,
            angleOffset: offset,
            localX: Math.cos(offset) * this.currentSize * 0.6,
            localY: Math.sin(offset) * this.currentSize * 0.6,
            worldX: 0,
            worldY: 0,
            rayAngle: 0,
            hit: null,
        });
    }
    return eyes;
};
ECOSIM.Creature.prototype.see = function (world) {
    this.vision.length = 0;
    var maxDist = this.getSenseRange();
    var maxDistSq = maxDist * maxDist;
    var hasEyes = this.dna.eyes > 0;
    var hasEars = this.dna.ears > 0;
    var hasNose = this.dna.nose > 0;
    var earRange = hasEars ? this.dna.ears * this.dna.sense * 0.8 : 0;
    var earRangeSq = earRange * earRange;
    var noseRange = hasNose ? this.dna.nose * this.dna.sense * 0.8 : 0;
    var noseRangeSq = noseRange * noseRange;
    var senseMax = Math.max(maxDist, earRange, noseRange);
    var nearby = ECOSIM.Physics.query(this.x, this.y, senseMax);
    if (nearby.length === 0) {
        this.eyes = hasEyes ? this.getEyeLayout() : [];
        return;
    }
    var foodList = _senseFoodList;
    var sameList = _senseSameList;
    var otherList = _senseOtherList;
    foodList.length = 0;
    sameList.length = 0;
    otherList.length = 0;
    _entryPoolIndex = 0;
    for (var i = 0; i < nearby.length; i++) {
        var obj = nearby[i];
        if (!obj.alive || obj === this || (obj.__type === 'food' && obj._eaten)) continue;
        var dx = obj.x - this.x, dy = obj.y - this.y;
        var distSq = dx * dx + dy * dy;
        var t = obj.__type;
        var entry = _allocEntry(obj, dx, dy, distSq);
        if (t === 'food' && this.preySource === 'food') {
            if (distSq < maxDistSq || (hasEars && distSq < earRangeSq) || (hasNose && distSq < noseRangeSq)) {
                foodList.push(entry);
            }
        } else if (t === this.creatureType) {
            if (distSq < maxDistSq || (hasEars && distSq < earRangeSq) || (hasNose && distSq < noseRangeSq)) {
                entry.compat = ECOSIM.dnaCompatibility(this.dna, obj.dna);
                sameList.push(entry);
            }
        } else if (t !== this.creatureType && t !== 'food') {
            if (distSq < maxDistSq || (hasEars && distSq < earRangeSq) || (hasNose && distSq < noseRangeSq)) {
                otherList.push(entry);
            }
        }
    }
    var candidates = _castRayCandidates;
    candidates.length = 0;
    for (var i = 0; i < foodList.length; i++) {
        var fEntry = foodList[i];
        candidates.push({ type: this.preyType, obj: fEntry.obj, x: fEntry.obj.x, y: fEntry.obj.y });
    }
    for (var i = 0; i < sameList.length; i++) {
        var sEntry = sameList[i];
        var sObj = sEntry.obj;
        var samePack = this.pack && sObj.pack && this.pack === sObj.pack;
        var isMate = sEntry.compat > 0.5 && sObj.gender !== this.gender && samePack;
        var type = isMate ? 'mate' : this.creatureType;
        candidates.push({ type: type, obj: sEntry.obj, x: sEntry.obj.x, y: sEntry.obj.y });
    }
    for (var i = 0; i < otherList.length; i++) {
        var oEntry = otherList[i];
        var preyType = this.creatureType === 'herbivore' ? 'carnivore' : this.preyType;
        candidates.push({ type: preyType, obj: oEntry.obj, x: oEntry.obj.x, y: oEntry.obj.y });
    }
    if (hasEyes) {
        if (ECOSIM._selected === this) {
            var eyes = this.getEyeLayout();
            for (var e = 0; e < eyes.length; e++) {
                var eye = eyes[e];
                eye.worldX = this.x + Math.cos(this.angle) * eye.localX - Math.sin(this.angle) * eye.localY;
                eye.worldY = this.y + Math.sin(this.angle) * eye.localX + Math.cos(this.angle) * eye.localY;
                eye.rayAngle = this.angle + eye.angleOffset;
                eye.hit = this._castRay(eye.worldX, eye.worldY, eye.rayAngle, maxDist, candidates);
                if (eye.hit) {
                    eye.hit.rayAngle = eye.rayAngle;
                    eye.hit.eyeIndex = eye.index;
                    this.vision.push(eye.hit);
                }
            }
            this.eyes = eyes;
        } else {
            var eyes = this.getEyeLayout();
            for (var e = 0; e < eyes.length; e++) {
                var eye = eyes[e];
                eye.worldX = this.x + Math.cos(this.angle) * eye.localX - Math.sin(this.angle) * eye.localY;
                eye.worldY = this.y + Math.sin(this.angle) * eye.localX + Math.cos(this.angle) * eye.localY;
                eye.rayAngle = this.angle + eye.angleOffset;
                var cosA = Math.cos(eye.rayAngle), sinA = Math.sin(eye.rayAngle);
                for (var ci = 0; ci < candidates.length; ci++) {
                    var cand = candidates[ci];
                    var relX = cand.x - eye.worldX, relY = cand.y - eye.worldY;
                    var proj = relX * cosA + relY * sinA;
                    if (proj < 0 || proj > maxDist) continue;
                    var cobj = cand.obj;
                    var hitRadius = (cobj.currentSize || cobj.size || 2) + 2;
                    var perpDist = Math.abs(-relX * sinA + relY * cosA);
                    if (perpDist >= hitRadius) continue;
                    cand.dist = proj;
                    cand.rayAngle = eye.rayAngle;
                    cand.eyeIndex = eye.index;
                    this.vision.push(cand);
                }
            }
            this.eyes = eyes;
        }
    } else {
        this.eyes = [];
    }
    if (hasEars || hasNose) {
        for (var i = 0; i < sameList.length; i++) {
            var s = sameList[i];
            var sObj = s.obj;
            var samePack = this.pack && sObj.pack && this.pack === sObj.pack;
            var angle = Math.atan2(s.dy, s.dx);
            if (hasEars && s.distSq < earRangeSq) {
                var earType = s.compat > 0.5 && samePack && sObj.gender !== this.gender ? 'mate' : this.creatureType;
                this.vision.push({ type: earType, dist: Math.sqrt(s.distSq), obj: s.obj, x: s.obj.x, y: s.obj.y, rayAngle: angle, source: 'ear' });
            }
            if (hasNose && s.distSq < noseRangeSq) {
                var noseType = s.compat > 0.5 && samePack && sObj.gender !== this.gender ? 'mate' : this.creatureType;
                this.vision.push({ type: noseType, dist: Math.sqrt(s.distSq), obj: s.obj, x: s.obj.x, y: s.obj.y, rayAngle: angle, source: 'nose' });
            }
        }
        for (var i = 0; i < otherList.length; i++) {
            var o = otherList[i];
            var preyType = this.creatureType === 'herbivore' ? 'carnivore' : this.preyType;
            var angle = Math.atan2(o.dy, o.dx);
            if (hasEars && o.distSq < earRangeSq) {
                this.vision.push({ type: preyType, dist: Math.sqrt(o.distSq), obj: o.obj, x: o.obj.x, y: o.obj.y, rayAngle: angle, source: 'ear' });
            }
            if (hasNose && o.distSq < noseRangeSq) {
                this.vision.push({ type: preyType, dist: Math.sqrt(o.distSq), obj: o.obj, x: o.obj.x, y: o.obj.y, rayAngle: angle, source: 'nose' });
            }
        }
        if (this.preySource === 'food') {
            for (var i = 0; i < foodList.length; i++) {
                var f = foodList[i];
                var angle = Math.atan2(f.dy, f.dx);
                if (hasNose && f.distSq < noseRangeSq) {
                    this.vision.push({ type: this.preyType, dist: Math.sqrt(f.distSq), obj: f.obj, x: f.obj.x, y: f.obj.y, rayAngle: angle, source: 'nose' });
                }
            }
        }
    }
};
ECOSIM.Creature.prototype._castRay = function (startX, startY, rayAngle, maxDist, candidates) {
    var cosA = Math.cos(rayAngle), sinA = Math.sin(rayAngle);
    var bestDist = Infinity;
    var bestHit = null;
    for (var i = 0; i < candidates.length; i++) {
        var cand = candidates[i];
        var relX = cand.x - startX, relY = cand.y - startY;
        var proj = relX * cosA + relY * sinA;
        if (proj < 0 || proj > maxDist) continue;
        var obj = cand.obj;
        var hitRadius = (obj.currentSize || obj.size || 2) + 2;
        var perpDist = Math.abs(-relX * sinA + relY * cosA);
        if (perpDist >= hitRadius) continue;
        if (proj < bestDist) {
            bestDist = proj;
            cand.dist = proj;
            bestHit = cand;
        }
    }
    return bestHit;
};
})();
