'use strict';

(function () {
    function _foodPhysics(f, dt, world) {
        if (f._eaten) return;
        if (f.vx === undefined) {
            f.vx = (Math.random() - 0.5) * 0.15;
            f.vy = (Math.random() - 0.5) * 0.15;
            f.rotation = Math.random() * Math.PI * 2;
            f.angularVel = (Math.random() - 0.5) * 0.005;
        }
        f.x += f.vx * dt;
        f.y += f.vy * dt;
        f.rotation += f.angularVel * dt;
        if (Math.random() < 0.005 * dt) { f.vx += (Math.random() - 0.5) * 0.02; f.vy += (Math.random() - 0.5) * 0.02; }
        if (Math.random() < 0.005 * dt) f.angularVel += (Math.random() - 0.5) * 0.001;
        var dx = f.x - world.CX, dy = f.y - world.CY;
        if (dx * dx + dy * dy > world.R * world.R) {
            var a = Math.atan2(dy, dx);
            f.x = world.CX + Math.cos(a) * (world.R - 5);
            f.y = world.CY + Math.sin(a) * (world.R - 5);
            f.vx *= -1; f.vy *= -1;
        }
    }
    var Food = {
        spawn: function (x, y, world) {
            var size = 3 + Math.random() * 3;
            if(x===undefined){var a=Math.random()*Math.PI*2,r=Math.random()*(world.R-100);x=world.CX+Math.cos(a)*r;y=world.CY+Math.sin(a)*r;}
            world.food.push({
                x: x, y: y,
                size: size,
                nutrition: size * 5,
                alive: true,
                age: 0,
                vx: (Math.random() - 0.5) * 0.15,
                vy: (Math.random() - 0.5) * 0.15,
                rotation: Math.random() * Math.PI * 2,
                angularVel: (Math.random() - 0.5) * 0.005,
            });
        },
        spawnBatch: function (count, world) {
            for (var i = 0; i < count; i++) {
                this.spawn(undefined, undefined, world);
            }
        },
        update: function (world, dt) {
            for (var i = 0; i < world.food.length; i++) {
                var f = world.food[i];
                f.age += dt;
                if (f._fadeTimer !== undefined) f._fadeTimer += dt;
                _foodPhysics(f, dt, world);
            }
        },
    };
    ECOSIM.Food = Food;
})();
