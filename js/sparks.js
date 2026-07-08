'use strict';

var SparksSystem = (function () {
    function Spark(x, y) {
        this.x = x;
        this.y = y;
        var angle = Math.random() * Math.PI * 2;
        var speed = 0.5 + Math.random() * 2.5;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        this.life = 30 + Math.random() * 30;
        this.maxLife = this.life;
        this.size = 2 + Math.random() * 3;
    }
    Spark.prototype.update = function (dt) {
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.vx *= Math.pow(0.96, dt);
        this.vy *= Math.pow(0.96, dt);
        this.life -= dt;
        return this.life > 0;
    };
    return {
    _sparks: [],
    emit: function (x, y, count) {
        count = count || 5 + Math.floor(Math.random() * 5);
        for (var i = 0; i < count; i++) {
            if (this._sparks.length >= CONST.MAX_SPARKS) {
                this._sparks.splice(0, 1);
            }
            this._sparks.push(new Spark(x, y));
        }
    },
    update: function (dt) {
        var k = 0;
        for (var i = 0; i < this._sparks.length; i++) {
            if (this._sparks[i].update(dt)) {
                this._sparks[k++] = this._sparks[i];
            }
        }
        this._sparks.length = k;
    },
    getSparks: function () {
        return this._sparks;
    },
    };
})();
ECOSIM.SparksSystem = SparksSystem;
