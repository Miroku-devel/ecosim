'use strict';

ECOSIM.Creature.prototype.absorbLoserPack = function (loser, loserPack, world) {
    var winPack = this.pack;
    if (loserPack) {
        if (winPack) {
            if (loserPack.partner && loserPack.partner.alive && loserPack.partner !== this) {
                if (!winPack.partner) {
                    winPack.partner = loserPack.partner;
                    loserPack.partner.pack = winPack;
                } else {
                    winPack.children.push(loserPack.partner);
                    loserPack.partner.pack = winPack;
                }
            }
            for (var j = 0; j < loserPack.children.length; j++) {
                var child = loserPack.children[j];
                if (child.alive && child !== this) {
                    winPack.children.push(child);
                    child.pack = winPack;
                }
            }
        } else {
            if (loserPack.partner && loserPack.partner.alive) loserPack.partner.pack = null;
            for (var j = 0; j < loserPack.children.length; j++) {
                if (loserPack.children[j].alive) loserPack.children[j].pack = null;
            }
        }
        loserPack.leader = null;
        loserPack.partner = null;
        loserPack.children = [];
        var packIdx = world.packs.indexOf(loserPack);
        if (packIdx !== -1) world.packs.splice(packIdx, 1);
    }
};
ECOSIM.Creature.prototype.checkFight = function (dt, world) {
    if (!this.alive) return;
    this.fightCooldown = Math.max(0, this.fightCooldown - dt);
    if (this.fightCooldown > 0) return;
    if (this.fightTarget) return;
    var myPack = this.pack;
    if (!myPack || myPack.leader !== this) return;
    var fightDetectDistSq = 6400;
    for (var i = 0; i < this.vision.length; i++) {
        var other = this.vision[i].obj;
        if (other === this || !other.alive || other.__type === 'food' || other.deathTimer > 0) continue;
        if (other.creatureType !== this.creatureType) continue;
        var otherPack = other.pack;
        if (!otherPack || otherPack.leader !== other) continue;
        if (otherPack === myPack) continue;
        var dx = other.x - this.x;
        var dy = other.y - this.y;
        var distSq = dx * dx + dy * dy;
        if (distSq > fightDetectDistSq) continue;
        if (ECOSIM.nnEnabled && this.brain && this._nnFight < 0.5) continue;
        this.fightTarget = other;
        other.fightTarget = this;
        break;
    }
};
ECOSIM.Creature.prototype.processFight = function (dt, world) {
    if (!this.fightTarget) return false;
    var target = this.fightTarget;
    if (!target.alive || target.energy <= 0) {
        this.endFight(target, world);
        return true;
    }
    var myPack = this.pack;
    var targetPack = target.pack;
    if (!myPack || myPack.leader !== this || !targetPack || targetPack.leader !== target) {
        this.fightTarget = null;
        target.fightTarget = null;
        return false;
    }
    if (ECOSIM.nnEnabled && this.brain && target.brain) {
        if (this._nnFight < 0.3 && target._nnFight < 0.3) {
            this.fightTarget = null;
            target.fightTarget = null;
            this.fightCooldown = 120;
            target.fightCooldown = 120;
            return false;
        }
    }
    var dx = target.x - this.x;
    var dy = target.y - this.y;
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > 200) {
        this.fightTarget = null;
        target.fightTarget = null;
        return false;
    }
    if (dist > this.currentSize + target.currentSize && dist > 0) {
        var nx = dx / dist;
        var ny = dy / dist;
        var fightSpeed = this.dna.speed * 0.6;
        this.vx += nx * fightSpeed * 0.15 * dt;
        this.vy += ny * fightSpeed * 0.15 * dt;
    }
    var hitDist = this.currentSize + target.currentSize;
    this.fightHitTimer = Math.max(0, this.fightHitTimer - dt);
    if (dist < hitDist && this.fightHitTimer <= 0) {
        var damage = 0.5 + Math.random() * 1;
        target.energy = Math.max(0, target.energy - damage);
        this.fightHitTimer = 8 + Math.floor(Math.random() * 6);
        if (dist > 0.5) {
            var kx = dx / dist;
            var ky = dy / dist;
            target.vx += kx * 3 * dt;
            target.vy += ky * 3 * dt;
            this.vx -= kx * 1.5 * dt;
            this.vy -= ky * 1.5 * dt;
        }
        ECOSIM.SparksSystem.emit((this.x + target.x) / 2, (this.y + target.y) / 2, 5);
        ECOSIM.SFX.play('hit', (this.x + target.x) / 2, (this.y + target.y) / 2);
        if (target.energy <= 0) {
            this.endFight(target, world);
            return true;
        }
    }
    if (dist > 0.5) {
        var faceAngle = Math.atan2(dy, dx);
        var diff = ECOSIM.normalizeAngle(faceAngle - this.angle);
        this.angularVel += diff * 0.15 * dt;
    }
    return false;
};
ECOSIM.Creature.prototype.endFight = function (deadOpponent, world) {
    var winner = this;
    var loser = deadOpponent;
    loser.killedBy = winner;
    loser.deathTimer = CONST.DEATH_FADE_DURATION;
    loser.energy = 0;
    winner.fightTarget = null;
    loser.fightTarget = null;
    var loserPack = loser.pack;
    if (loserPack) {
        this.absorbLoserPack(loser, loserPack, world);
    }
    loser.pack = null;
    winner.fightCooldown = 120;
    loser.fightCooldown = 120;
};
