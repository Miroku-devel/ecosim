'use strict';

(function () {
    function _initSpecial(dna) {
        if (dna.special !== undefined) return;
        if (dna.poison !== undefined) {
            dna.special = dna.poison;
            delete dna.poison;
            return;
        }
        var pr = Math.random();
        dna.special = pr < 0.7 ? 0 : 1;
    }
function CreatureConstructor(x, y, dna, config) {
    this.x = x;
    this.y = y;
    this.vx = (Math.random() - 0.5) * config.startSpeed;
    this.vy = (Math.random() - 0.5) * config.startSpeed;
    this.angle = Math.atan2(this.vy, this.vx);
    this.energy = 100;
    this.age = 0;
    this.alive = true;
    this.gen = 1;
    this.kids = 0;
    this.wiggle = 0;
    this.vision = [];
    this.eyes = [];
    this.mateCooldown = 0;
    this.pack = null;
    this.carryingFood = 0;
    this.currentSize = 1;
    this.__gridId = 0;
    this.__type = 'herbivore';
    this.gender = Math.random() < 0.5 ? 'male' : 'female';
    this.lastX = x;
    this.lastY = y;
    this.stuckTimer = 0;
    this.fightCooldown = 0;
    this.paralyzeTimer = 0;
    this.poisonTimer = 0;
    this.angularVel = 0;
    this.fightTarget = null;
    this.fightHitTimer = 0;
    this.deathTimer = 0;
    this.specials = [];
    this._seeTimer = 0;
    this._seeInterval = 1;
    if (ECOSIM.nnEnabled) {
        ECOSIM.initSpeciesGenomes();
        this.brain = new ECOSIM.SNN();
        var speciesGenome = config.type === 'carnivore' ? ECOSIM.carnivoreGenome : ECOSIM.herbivoreGenome;
        this.brain.syncInputHidden(speciesGenome);
        this.brain.syncSpeciesWeights(speciesGenome);
        this.brain.syncSharedWeights(ECOSIM.sharedGenome);
        this._brainSynced = true;
        this._lastEnergy = 100;
    }
    if (dna) {
        this.dna = dna;
    } else {
        this.dna = ECOSIM.generateDna(config);
    }
    _initSpecial(this.dna);
    if (this.dna.special > 0) {
        if (config.type === 'carnivore') {
            this.specials.push('ice');
        } else {
            this.specials.push('trail');
        }
    }
    this.creatureType = config.type;
    this.preyType = config.preyType;
    this.preySource = config.preySource;
}
CreatureConstructor.prototype.findMate = function (world) {
    var best = null;
    var bestDist = this.getSenseRange() * 1.5;
    var bestDistSq = bestDist * bestDist;
    for (var i = 0; i < this.vision.length; i++) {
        var v = this.vision[i];
        if (v.type !== 'mate' && v.type !== this.creatureType) continue;
        var c = v.obj;
        if (c.__type === 'food' || !c.alive || c.deathTimer > 0 || c.mateCooldown > 0 || c.energy < 40) continue;
        if (c.gender === this.gender) continue;
        if (v.type !== 'mate') {
            if (c.creatureType !== this.creatureType) continue;
            if (this.pack && this.pack.partner && this.pack.partner.alive) {
                var oldestChild = null;
                for (var ci = 0; ci < this.pack.children.length; ci++) {
                    var ch = this.pack.children[ci];
                    if (ch.alive && (!oldestChild || ch.age > oldestChild.age)) oldestChild = ch;
                }
                if (oldestChild && oldestChild.currentSize < oldestChild.dna.size * 0.8) continue;
            }
            if (c.pack && c.pack.partner && c.pack.partner.alive) {
                var oldestChild2 = null;
                for (var ci2 = 0; ci2 < c.pack.children.length; ci2++) {
                    var ch2 = c.pack.children[ci2];
                    if (ch2.alive && (!oldestChild2 || ch2.age > oldestChild2.age)) oldestChild2 = ch2;
                }
                if (oldestChild2 && oldestChild2.currentSize < oldestChild2.dna.size * 0.8) continue;
            }
            var compat = ECOSIM.dnaCompatibility(this.dna, c.dna);
            if (compat < 0.5) continue;
        }
        var distSq = v.dist * v.dist;
        if (distSq < bestDistSq) {
            bestDistSq = distSq;
            best = c;
        }
    }
    return best;
};
CreatureConstructor.prototype.tryMate = function (world, maxPop) {
    if (this.energy < 50 || this.age < 100 || this.mateCooldown > 0) return null;
    var totalPop = (world.herbivores ? world.herbivores.length : 0) + (world.carnivores ? world.carnivores.length : 0);
    if (totalPop >= maxPop) return null;
    var partner = this.findMate(world);
    if (!partner) return null;
    var dx = partner.x - this.x;
    var dy = partner.y - this.y;
    var distSq = dx * dx + dy * dy;
    var minDist = this.currentSize + partner.currentSize + 5;
    if (distSq > minDist * minDist) return null;
    var samePack = this.pack && partner.pack && this.pack === partner.pack;
    if (!samePack) {
        if (this.pack && this.pack.isMember(this)) {
            if (this.pack.leader === this) {
                this.pack.removePack(world);
            } else {
                this.pack.removeChild(this, world);
            }
        }
        if (partner.pack && partner.pack.isMember(partner)) {
            if (partner.pack.leader === partner) {
                partner.pack.removePack(world);
            } else {
                partner.pack.removeChild(partner, world);
            }
        }
    }
    this.energy *= 0.5;
    partner.energy *= 0.5;
    if (ECOSIM.nnEnabled) {
        this._lastEnergy = this.energy;
        partner._lastEnergy = partner.energy;
    }
    partner.mateCooldown = 50;
    this.mateCooldown = 50;
    var childDna = {};
    var dnaSelf = this.dna;
    var dnaPartner = partner.dna;
    var keys = Object.keys(dnaSelf);
    for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        childDna[k] = (dnaSelf[k] + dnaPartner[k]) / 2;
        if (Math.random() < 0.15) {
            childDna[k] += (Math.random() - 0.5) * childDna[k] * 0.3;
            childDna[k] = Math.max(0, childDna[k]);
        }
    }
    ECOSIM.clampChildDna(childDna);
    if (this.dna.special > 0 || partner.dna.special > 0) {
        childDna.special = Math.random() < 0.5 ? 1 : 0;
    }
    if (Math.random() < 0.15) {
        var defectTraits = ['mouth', 'eyes', 'ears', 'nose'];
        var trait = defectTraits[Math.floor(Math.random() * defectTraits.length)];
        childDna[trait] = 0;
    }
    ECOSIM._compensateSenses(childDna);
    var child = new (this.constructor)(
        (this.x + partner.x) / 2 + (Math.random() - 0.5) * 20,
        (this.y + partner.y) / 2 + (Math.random() - 0.5) * 20,
        childDna
    );
    child.gen = Math.max(this.gen, partner.gen) + 1;
    var currentPack = this.pack;
    if (samePack && currentPack) {
        currentPack.children.push(child);
        child.pack = currentPack;
        child.x = currentPack.leader.x + (Math.random() - 0.5) * 30;
        child.y = currentPack.leader.y + (Math.random() - 0.5) * 30;
    } else {
        var leader = this.gender === 'male' ? this : partner;
        var follower = this.gender === 'male' ? partner : this;
        var pack = new ECOSIM.Pack(leader, follower);
        pack.children.push(child);
        child.pack = pack;
        world.packs.push(pack);
    }
    this.kids++;
    partner.kids++;
    if (ECOSIM.nnEnabled) {
        this._justMated = true;
        partner._justMated = true;
    }
    return child;
};
CreatureConstructor.prototype.update = function (dt, world) {
    if (!this.alive) return null;
    if (this.deathTimer > 0) {
        this.deathTimer -= dt;
        this.vx = 0;
        this.vy = 0;
        if (this.deathTimer <= 0) {
            this.deathTimer = 0;
            this.alive = false;
        }
        return null;
    }
    this.age += dt;
    this.energy -= this.dna.metabolism * dt * (1 + this.currentSize * 0.005);
    if (this.energy <= 0) {
        this.energy = 0;
        this.deathTimer = CONST.DEATH_FADE_DURATION;
        return null;
    }
    this.wiggle += dt * 0.2;
    this.mateCooldown = Math.max(0, this.mateCooldown - dt);
    this.poisonTimer = Math.max(0, this.poisonTimer - dt);
    if (this.paralyzeTimer > 0) {
        this.paralyzeTimer -= dt;
        this.vx = 0;
        this.vy = 0;
        return null;
    }
    this._seeTimer -= dt;
    if (this._seeTimer <= 0) {
        this.see(world);
        this._seeTimer = this._seeInterval;
        var movedSq = (this.x - this.lastX) * (this.x - this.lastX) + (this.y - this.lastY) * (this.y - this.lastY);
        this._seeInterval = movedSq < 4 ? 3 : (movedSq < 25 ? 2 : 1);
    }
    if (this.currentSize < this.dna.size) {
        this.currentSize += dt * 0.005;
        if (this.currentSize > this.dna.size) this.currentSize = this.dna.size;
    }
    var d = this.dna;
    var vision = this.vision;
    var bestPrey = null;
    var bestPreyDist = Infinity;
    var closestDanger = null;
    var closestDangerDist = Infinity;
    var hasPrey = false;
    for (var i = 0; i < vision.length; i++) {
        var v = vision[i];
        if (v.type === this.preyType) {
            hasPrey = true;
            if (v.dist < bestPreyDist) { bestPreyDist = v.dist; bestPrey = v; }
        }
        if (v.type === 'carnivore' && v.dist < closestDangerDist) {
            closestDangerDist = v.dist;
            closestDanger = v;
        }
    }
    this._closestDanger = closestDanger;
    ECOSIM.PheromoneSystem.release(this, world);
    var targetX = null;
    var targetY = null;
    var inPack = this.pack && this.pack.leader && this.pack.leader !== this;
    if (inPack) {
        var leaderDistSq = (this.pack.leader.x - this.x) * (this.pack.leader.x - this.x) +
            (this.pack.leader.y - this.y) * (this.pack.leader.y - this.y);
        if (this.energy < 30 && !hasPrey && leaderDistSq > 22500) {
            this.pack.removeChild(this, world);
            inPack = false;
        } else if (this.pack.leader.fightTarget) {
            var fightAngle = Math.atan2(this.y - this.pack.leader.y, this.x - this.pack.leader.x);
            var gatherDist = 60 + Math.abs(Math.sin(this.gen + this.x * 0.01)) * 40;
            targetX = this.pack.leader.x + Math.cos(fightAngle) * gatherDist;
            targetY = this.pack.leader.y + Math.sin(fightAngle) * gatherDist;
        } else {
            targetX = this.pack.leader.x;
            targetY = this.pack.leader.y;
        }
    }
    var isLeader = this.pack && this.pack.leader === this;
    var hungerThreshold = 50;
    if (isLeader && !this.fightTarget && bestPrey) {
        targetX = bestPrey.x;
        targetY = bestPrey.y;
    }
    var steering = 0;
    var acceleration = 0;
    if (ECOSIM.nnEnabled && this.brain) {
        if (!this._brainSynced) {
            var genome = this.creatureType === 'carnivore' ? ECOSIM.carnivoreGenome : ECOSIM.herbivoreGenome;
            this.brain.syncInputHidden(genome);
            this.brain.syncSpeciesWeights(genome);
            this.brain.syncSharedWeights(ECOSIM.sharedGenome);
            this._brainSynced = true;
        }
        var inputs = this.brain.encodeInputs(this);
        var nnOut = this.brain.step(inputs);
        steering = nnOut[ECOSIM.SNN_IDX.STEER_R] - nnOut[ECOSIM.SNN_IDX.STEER_L];
        acceleration = nnOut[ECOSIM.SNN_IDX.ACCEL];
        this._nnSocial = nnOut[ECOSIM.SNN_IDX.SOCIAL];
        this._nnFight = nnOut[ECOSIM.SNN_IDX.FIGHT];
        this._nnEatCarry = nnOut[ECOSIM.SNN_IDX.EAT_CARRY];
    } else {
        if (this.brain) {
            this._justMated = false;
            this._hitBoundary = false;
            this._justParalyzed = false;
        }
        if (bestPrey) {
            var preyAngle = Math.atan2(bestPrey.y - this.y, bestPrey.x - this.x);
            var diff = ECOSIM.normalizeAngle(preyAngle - this.angle);
            var hungerFactor = Math.max(0.3, 1 - this.energy / hungerThreshold);
            var preyDist = Math.sqrt((bestPrey.x - this.x) * (bestPrey.x - this.x) + (bestPrey.y - this.y) * (bestPrey.y - this.y));
            var proximityGain = 1 + Math.max(0, 1 - preyDist / 80) * 2;
            steering += diff * hungerFactor * proximityGain;
            steering = Math.max(-1, Math.min(1, steering));
            var decelFactor = Math.min(1, preyDist / 80);
            acceleration = Math.max(acceleration, hungerFactor * decelFactor);
        } else if (this.energy < 50) {
            var hungerFactor = Math.max(0, 1 - this.energy / hungerThreshold);
            if (isLeader) {
                steering += (Math.random() - 0.5) * 0.5;
                acceleration = Math.max(acceleration, 0.3 + hungerFactor * 0.3);
            } else {
                steering += (Math.random() - 0.5) * hungerFactor * 2;
                steering = Math.max(-1, Math.min(1, steering));
                acceleration = Math.max(acceleration, 0.5 + hungerFactor * 0.5);
            }
        }
        if (this.creatureType === 'herbivore' && closestDanger) {
            var fleeAngle = Math.atan2(this.y - closestDanger.y, this.x - closestDanger.x);
            var diff = ECOSIM.normalizeAngle(fleeAngle - this.angle);
            var fearFactor = Math.max(0, 1 - closestDangerDist / 150);
            steering += diff * fearFactor * 1.5;
            steering = Math.max(-1, Math.min(1, steering));
            acceleration = Math.max(acceleration, 0.5 + fearFactor * 0.5);
        }
        if (targetX !== null) {
            var targetAngle = Math.atan2(targetY - this.y, targetX - this.x);
            var diff = ECOSIM.normalizeAngle(targetAngle - this.angle);
            var distToTarget = Math.sqrt((targetX - this.x) * (targetX - this.x) + (targetY - this.y) * (targetY - this.y));
            var followBoost = Math.min(1, distToTarget / 150);
            steering += diff * (0.3 + followBoost * 0.4);
            steering = Math.max(-1, Math.min(1, steering));
            if (distToTarget > 30) {
                acceleration = Math.max(acceleration, 0.3 + followBoost * 0.5);
            }
        }
    }
    if (this.dna.mouth === 0) {
        this.carryingFood = 0;
    } else if (this.carryingFood > 0) {
        var eatThreshold = 20 + (this._nnEatCarry || 0.5) * 60;
        if (this.energy < eatThreshold) {
            this.energy = Math.min(100, this.energy + this.carryingFood);
            this.carryingFood = 0;
            this._justAte = true;
        } else if (this.pack) {
            var members = [this.pack.leader, this.pack.partner];
            for (var mi = 0; mi < this.pack.children.length; mi++) members.push(this.pack.children[mi]);
            for (var mi = 0; mi < members.length; mi++) {
                var mem = members[mi];
                if (!mem || !mem.alive || mem === this || mem.energy >= 50 || mem.dna.mouth === 0) continue;
                var dx = mem.x - this.x, dy = mem.y - this.y;
                if (dx * dx + dy * dy < 3600) {
                    mem.energy = Math.min(100, mem.energy + this.carryingFood);
                    this.carryingFood = 0;
                    this._justShared = true;
                    break;
                }
            }
        }
    }
    var targetAngVel = steering * d.turnSpeed * 2;
    this.angularVel += (targetAngVel - this.angularVel) * 0.25;
    this.angle += this.angularVel;
    var accel = acceleration * d.speed * 0.08;
    this.vx += Math.cos(this.angle) * accel;
    this.vy += Math.sin(this.angle) * accel;
    this.vx *= 0.96;
    this.vy *= 0.96;
    var spd = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
    if (spd > d.speed) {
        this.vx = (this.vx / spd) * d.speed;
        this.vy = (this.vy / spd) * d.speed;
    }
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    var movedDist = (this.x - this.lastX) * (this.x - this.lastX) + (this.y - this.lastY) * (this.y - this.lastY);
    if (movedDist < 1) {
        this.stuckTimer += dt;
    } else {
        this.stuckTimer = 0;
    }
    this.lastX = this.x;
    this.lastY = this.y;
    if (movedDist < 1 && !bestPrey && targetX === null) {
        this.angle += (Math.random() - 0.5) * 0.15;
        this.vx += Math.cos(this.angle) * 0.08;
        this.vy += Math.sin(this.angle) * 0.08;
    }
    var child = this.tryMate(world, CONST.MAX_POP);
    if (child) return child;
    return null;
};
    ECOSIM.Creature = CreatureConstructor;
})();
