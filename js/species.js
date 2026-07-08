'use strict';

function Herbivore(x, y, dna) {
    ECOSIM.Creature.call(this, x, y, dna, {
        type: 'herbivore',
        preyType: 'food',
        preySource: 'food',
        startSpeed: 2,
        colorR: function () { return 0.2 + Math.random() * 0.3; },
        colorG: function () { return 0.5 + Math.random() * 0.4; },
        colorB: function () { return 0.1 + Math.random() * 0.3; },
    });
}
Herbivore.prototype = Object.create(ECOSIM.Creature.prototype);
Herbivore.prototype.constructor = Herbivore;
function Carnivore(x, y, dna) {
    ECOSIM.Creature.call(this, x, y, dna, {
        type: 'carnivore',
        preyType: 'prey',
        preySource: 'orgs',
        startSpeed: 2,
        colorR: function () { return 0.6 + Math.random() * 0.3; },
        colorG: function () { return 0.1 + Math.random() * 0.15; },
        colorB: function () { return 0.1 + Math.random() * 0.1; },
    });
}
Carnivore.prototype = Object.create(ECOSIM.Creature.prototype);
Carnivore.prototype.constructor = Carnivore;
ECOSIM.Herbivore = Herbivore;
ECOSIM.Carnivore = Carnivore;
