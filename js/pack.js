'use strict';

var Pack = (function () {
    var _nextId = 0;
    function Pack(leader, partner) {
        this.id = _nextId++;
        this.leader = leader;
        this.partner = partner;
        ECOSIM.SFX.play('lead', leader.x, leader.y);
         this.children = [];
        leader.pack = this;
        partner.pack = this;
    }
    Pack.getNextId = function () { return _nextId; };
    Pack.setNextId = function (v) { _nextId = v || 0; };
    Pack.prototype.update = function (world) {
        if (this.leader && !this.leader.alive) this.leader = null;
        if (this.partner && !this.partner.alive) this.partner = null;
        for (var i = this.children.length - 1; i >= 0; i--) {
            if (!this.children[i].alive) this.children.splice(i, 1);
        }
        for (var i = this.children.length - 1; i >= 0; i--) {
            if (Pack.hasDisability(this.children[i])) {
                if (Math.random() < 0.5) {
                    this.children[i].pack = null;
                    this.children.splice(i, 1);
                }
            }
        }
        var aliveCount = (this.leader ? 1 : 0) + (this.partner ? 1 : 0) + this.children.length;
        if (aliveCount <= 1) {
            this.removePack(world);
            return;
        }
        if (!this.leader) {
            var bestChild = null;
            for (var i = 0; i < this.children.length; i++) {
                var ch = this.children[i];
                if (ch.alive && ch.currentSize >= ch.dna.size * 0.8) {
                    if (!bestChild || ch.age > bestChild.age) bestChild = ch;
                }
            }
            if (bestChild) {
                this.leader = bestChild;
                ECOSIM.SFX.play('lead', bestChild.x, bestChild.y);
                var idx = this.children.indexOf(bestChild);
                if (idx !== -1) this.children.splice(idx, 1);
            } else if (this.partner && this.partner.alive) {
                this.leader = this.partner;
                ECOSIM.SFX.play('lead', this.partner.x, this.partner.y);
                this.partner = null;
            } else {
                this.removePack(world);
                return;
            }
        }
        var maxDist = 500;
        var leader = this.leader;
        if (leader) {
            var scattered = false;
            if (this.partner && this.partner.alive) {
                var dx = this.partner.x - leader.x;
                var dy = this.partner.y - leader.y;
                if (dx * dx + dy * dy > maxDist * maxDist) scattered = true;
            }
            for (var i = 0; i < this.children.length; i++) {
                var dx = this.children[i].x - leader.x;
                var dy = this.children[i].y - leader.y;
                if (dx * dx + dy * dy > maxDist * maxDist) { scattered = true; break; }
            }
            if (scattered) {
                this.removePack(world);
                return;
            }
        }
    };
    Pack.prototype.removeChild = function (child, world) {
        child.pack = null;
        if (this.partner === child) this.partner = null;
        var idx = this.children.indexOf(child);
        if (idx !== -1) this.children.splice(idx, 1);
        var aliveCount = (this.leader ? 1 : 0) + (this.partner ? 1 : 0) + this.children.length;
        if (aliveCount <= 1 && world) {
            this.removePack(world);
        }
    };
    Pack.prototype.removePack = function (world) {
        if (this.leader) this.leader.pack = null;
        if (this.partner) this.partner.pack = null;
        for (var i = 0; i < this.children.length; i++) {
            this.children[i].pack = null;
        }
        this.children = [];
        var idx = world.packs.indexOf(this);
        if (idx !== -1) world.packs.splice(idx, 1);
    };
    Pack.prototype.isMember = function (herbivore) {
        if (herbivore === this.leader || herbivore === this.partner) return true;
        for (var i = 0; i < this.children.length; i++) {
            if (this.children[i] === herbivore) return true;
        }
        return false;
    };
    Pack.hasDisability = function (herbivore) {
        return herbivore.dna.eyes === 0 || herbivore.dna.mouth === 0;
    };
    return Pack;
})();
ECOSIM.Pack = Pack;
