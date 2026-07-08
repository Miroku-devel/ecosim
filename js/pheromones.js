'use strict';

(function () {
    function Pheromone(x, y, creatorDNA, creatorSize) {
        this.x = x;
        this.y = y;
        this.lifetime = CONST.PHEROMONE_LIFETIME;
        this.creatorSize = creatorSize || 10;
    }
    Pheromone.prototype.update = function (dt) {
        this.lifetime -= dt;
        return this.lifetime > 0;
    };
    var PheromoneSystem = {
        releaseChance: 0.02,
        update: function (world, dt) {
            var k = 0;
            for (var i = 0; i < world.pheromones.length; i++) {
                if (world.pheromones[i].update(dt)) world.pheromones[k++] = world.pheromones[i];
            }
            world.pheromones.length = k;
        },
        release: function (herbivore, world) {
            if (world.pheromones.length < CONST.MAX_PHEROMONES && Math.random() < this.releaseChance) {
                world.pheromones.push(new Pheromone(herbivore.x, herbivore.y, herbivore.dna, herbivore.currentSize));
            }
        },
    };
    ECOSIM.PheromoneSystem = PheromoneSystem;
    ECOSIM.Pheromone = Pheromone;
})();
