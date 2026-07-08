'use strict';

(function () {
    function Neuron(type) {
        this.type = type;
        this.potential = 0;
        this.threshold = 1.0;
        this.leak = 0.06 + Math.random() * 0.02;
        this.refractory = 0;
        this.refractoryPeriod = 2;
        this.fired = false;
        this.rate = 0;
    }
    function Synapse(from, to, weight, learnable) {
        this.from = from;
        this.to = to;
        this.weight = weight;
        this.learnable = learnable !== false;
        this.eligibility = 0;
        this.preTrace = 0;
    }
    var IDX = {
        FOOD: 0, FOOD_D: 1, FOOD_L: 2, FOOD_R: 3,
        PREY: 4, PREY_D: 5,
        DANGER: 6, DANGER_D: 7, DANGER_L: 8, DANGER_R: 9,
        ENERGY: 10, GROWTH: 11, STUCK: 12,
        PACK: 13, C_TYPE: 14, BIAS: 15,
        PACK_D: 16, PACK_L: 17, PACK_R: 18,
        PREY_L: 19, PREY_R: 20,
        INPUT_COUNT: 21,
        STEER_L: 0, STEER_R: 1, ACCEL: 2, SOCIAL: 3, FIGHT: 4, EAT_CARRY: 5,
        OUTPUT_COUNT: 6,
        HIDDEN_COUNT: 10,
        INPUT_HIDDEN_COUNT: 210,
        HIDDEN_SPECIES_COUNT: 30,
        HIDDEN_SHARED_COUNT: 30
    };
    function SNN() {
         this.neurons = [];
         this.synapses = [];
         this.inputIdx = [];
         this.hiddenIdx = [];
         this.outputIdx = [];
         this.dopamine = 0;
         this.lastEnergy = 100;
         this._outputHistory = [0, 0, 0.5, 0, 0, 0];
         this._inputBuffer = new Float64Array(IDX.INPUT_COUNT);
        for (var i = 0; i < IDX.INPUT_COUNT; i++) {
            this.inputIdx.push(this.neurons.length);
            this.neurons.push(new Neuron('sensory'));
        }
        for (var i = 0; i < IDX.HIDDEN_COUNT; i++) {
            this.hiddenIdx.push(this.neurons.length);
            this.neurons.push(new Neuron('inter'));
        }
        for (var i = 0; i < IDX.OUTPUT_COUNT; i++) {
            this.outputIdx.push(this.neurons.length);
            this.neurons.push(new Neuron('motor'));
        }
        this._buildSynapses();
    }
    SNN.prototype._buildSynapses = function () {
        var self = this;
        function add(from, to, w, l) {
            self.synapses.push(new Synapse(from, to, w, l));
        }
        for (var i = 0; i < this.inputIdx.length; i++) {
            for (var j = 0; j < this.hiddenIdx.length; j++) {
                add(this.inputIdx[i], this.hiddenIdx[j], (Math.random() * 2 - 1) * 0.4, true);
            }
        }
        for (var i = 0; i < this.hiddenIdx.length; i++) {
            for (var j = 0; j < 3; j++) {
                add(this.hiddenIdx[i], this.outputIdx[j], (Math.random() * 2 - 1) * 0.3, true);
            }
        }
        for (var i = 0; i < this.hiddenIdx.length; i++) {
            for (var j = 3; j < 6; j++) {
                add(this.hiddenIdx[i], this.outputIdx[j], (Math.random() * 2 - 1) * 0.3, true);
            }
        }
        add(this.inputIdx[IDX.FOOD_L], this.outputIdx[IDX.STEER_L], 1.5, false);
        add(this.inputIdx[IDX.FOOD_R], this.outputIdx[IDX.STEER_R], 1.5, false);
        add(this.inputIdx[IDX.DANGER_L], this.outputIdx[IDX.STEER_R], 1.0, false);
        add(this.inputIdx[IDX.DANGER_R], this.outputIdx[IDX.STEER_L], 1.0, false);
        add(this.inputIdx[IDX.DANGER], this.outputIdx[IDX.ACCEL], 0.6, false);
        add(this.inputIdx[IDX.DANGER_D], this.outputIdx[IDX.ACCEL], 0.4, false);
        add(this.inputIdx[IDX.ENERGY], this.outputIdx[IDX.ACCEL], -0.8, false);
        add(this.inputIdx[IDX.BIAS], this.outputIdx[IDX.ACCEL], 0.6, false);
        add(this.inputIdx[IDX.FOOD], this.outputIdx[IDX.ACCEL], 0.6, false);
        add(this.inputIdx[IDX.STUCK], this.outputIdx[IDX.SOCIAL], 0.5, false);
        add(this.inputIdx[IDX.BIAS], this.outputIdx[IDX.FIGHT], 0.3, false);
        add(this.inputIdx[IDX.PACK], this.outputIdx[IDX.FIGHT], 0.5, false);
        add(this.inputIdx[IDX.ENERGY], this.outputIdx[IDX.FIGHT], 0.3, false);
        add(this.inputIdx[IDX.PREY], this.outputIdx[IDX.ACCEL], 0.6, false);
        add(this.inputIdx[IDX.PREY_L], this.outputIdx[IDX.STEER_L], 1.5, false);
        add(this.inputIdx[IDX.PREY_R], this.outputIdx[IDX.STEER_R], 1.5, false);
        add(this.inputIdx[IDX.PACK_L], this.outputIdx[IDX.STEER_L], 1.0, false);
        add(this.inputIdx[IDX.PACK_R], this.outputIdx[IDX.STEER_R], 1.0, false);
        add(this.inputIdx[IDX.PACK_D], this.outputIdx[IDX.ACCEL], 0.5, false);
        add(this.inputIdx[IDX.ENERGY], this.outputIdx[IDX.EAT_CARRY], -0.8, false);
        add(this.inputIdx[IDX.BIAS], this.outputIdx[IDX.EAT_CARRY], 0.6, false);
        this._synapsesTo = new Array(this.neurons.length);
        for (var i = 0; i < this._synapsesTo.length; i++) this._synapsesTo[i] = [];
        for (var i = 0; i < this.synapses.length; i++) {
            this._synapsesTo[this.synapses[i].to].push(i);
        }
    };
    SNN.prototype.encodeInputs = function (creature) {
        var inputs = this._inputBuffer;
        for (var i = 0; i < IDX.INPUT_COUNT; i++) inputs[i] = 0;
        inputs[IDX.BIAS] = 1.0;
        inputs[IDX.ENERGY] = Math.max(0, Math.min(1, creature.energy / 100));
        inputs[IDX.GROWTH] = Math.min(1, creature.currentSize / creature.dna.size);
        inputs[IDX.STUCK] = Math.min(1, creature.stuckTimer / 120);
        var vision = creature.vision;
        var maxDist = creature.getSenseRange();
        if (maxDist <= 0) maxDist = 1;
        var isHerb = creature.creatureType === 'herbivore';
        var preyType = creature.preyType;
        var bestPreyDist = Infinity, bestPreyAngle = 0.5, hasPrey = false;
        var bestDangerDist = Infinity, bestDangerAngle = 0.5, hasDanger = false;
        for (var i = 0; i < vision.length; i++) {
            var v = vision[i];
            var relAngle = Math.atan2(v.y - creature.y, v.x - creature.x);
            var angleNorm = (ECOSIM.normalizeAngle(relAngle - creature.angle) / Math.PI + 1) / 2;
            if (v.type === 'food') {
                if (v.dist < bestPreyDist) { bestPreyDist = v.dist; bestPreyAngle = angleNorm; hasPrey = true; }
            } else if (v.type === 'prey' || v.type === 'mate') {
                if (v.dist < bestPreyDist) { bestPreyDist = v.dist; bestPreyAngle = angleNorm; hasPrey = true; }
            }
            if (isHerb && v.type === 'carnivore') {
                if (v.dist < bestDangerDist) { bestDangerDist = v.dist; bestDangerAngle = angleNorm; hasDanger = true; }
            }
        }
        if (hasPrey) {
            if (preyType === 'food') {
                inputs[IDX.FOOD] = 1;
                inputs[IDX.FOOD_D] = 1 - bestPreyDist / maxDist;
            } else {
                inputs[IDX.PREY] = 1;
                inputs[IDX.PREY_D] = 1 - bestPreyDist / maxDist;
            }
            var left = Math.max(0, (0.5 - bestPreyAngle) * 2);
            var right = Math.max(0, (bestPreyAngle - 0.5) * 2);
            if (preyType === 'food') {
                inputs[IDX.FOOD_L] = left;
                inputs[IDX.FOOD_R] = right;
            } else {
                inputs[IDX.PREY_L] = left;
                inputs[IDX.PREY_R] = right;
            }
        }
        if (hasDanger) {
            inputs[IDX.DANGER] = 1;
            inputs[IDX.DANGER_D] = 1 - bestDangerDist / maxDist;
            var dleft = Math.max(0, (0.5 - bestDangerAngle) * 2);
            var dright = Math.max(0, (bestDangerAngle - 0.5) * 2);
            inputs[IDX.DANGER_L] = dleft;
            inputs[IDX.DANGER_R] = dright;
        }
        inputs[IDX.C_TYPE] = creature.creatureType === 'carnivore' ? 1 : 0;
        var inPack = creature.pack && creature.pack.leader && creature.pack.leader !== creature;
        inputs[IDX.PACK] = creature.pack ? (creature.pack.leader === creature ? 1 : 0.5) : 0;
        if (inPack) {
            var leader = creature.pack.leader;
            var ldx = leader.x - creature.x;
            var ldy = leader.y - creature.y;
            var lDist = Math.sqrt(ldx * ldx + ldy * ldy);
            var maxSense = creature.getSenseRange();
            inputs[IDX.PACK_D] = Math.min(1, lDist / maxSense);
            var leaderAngle = (ECOSIM.normalizeAngle(Math.atan2(ldy, ldx) - creature.angle) / Math.PI + 1) / 2;
            inputs[IDX.PACK_L] = Math.max(0, (0.5 - leaderAngle) * 2);
            inputs[IDX.PACK_R] = Math.max(0, (leaderAngle - 0.5) * 2);
        }
        return inputs;
    };
    SNN.prototype.step = function (inputs) {
        var i, j;
        var neurons = this.neurons;
        var synapses = this.synapses;
        var inputEnd = this.inputIdx.length;
        for (i = 0; i < inputEnd; i++) {
            var n = neurons[i];
            n.rate = Math.max(0, Math.min(1, inputs[i]));
            if (n.refractory > 0) {
                n.refractory--;
                n.fired = false;
            } else if (Math.random() < n.rate * 0.5) {
                n.fired = true;
                n.refractory = n.refractoryPeriod;
            } else {
                n.fired = false;
            }
        }
        for (i = 0; i < synapses.length; i++) {
            var s = synapses[i];
            var pre = neurons[s.from];
            if (pre.fired) {
                neurons[s.to].potential += s.weight;
                if (s.learnable) {
                    s.eligibility += s.preTrace;
                }
            }
            if (s.learnable) {
                s.preTrace *= 0.9;
                if (pre.fired) s.preTrace += 1;
                s.eligibility *= 0.95;
            }
        }
        for (i = inputEnd; i < neurons.length; i++) {
            var n = neurons[i];
            if (n.refractory > 0) {
                n.refractory--;
                n.fired = false;
                continue;
            }
            n.potential *= (1 - n.leak);
            if (n.potential >= n.threshold) {
                n.fired = true;
                n.potential = 0;
                n.refractory = n.refractoryPeriod;
            } else {
                n.fired = false;
            }
        }
        for (i = inputEnd; i < neurons.length; i++) {
            if (!neurons[i].fired) continue;
            var incoming = this._synapsesTo[i];
            for (j = 0; j < incoming.length; j++) {
                var s = synapses[incoming[j]];
                if (!s.learnable) continue;
                var stdpRate = 0.04;
                var delta;
                if (s.eligibility > 0.2) {
                    delta = stdpRate * Math.min(1, s.eligibility) * (1 + this.dopamine * 0.6);
                } else {
                    delta = -stdpRate * 0.15 * (1 - this.dopamine * 0.4);
                }
                s.weight += delta;
                s.weight = Math.max(-0.8, Math.min(0.8, s.weight));
                s.eligibility = 0;
            }
        }
        var outputs = [];
        for (i = 0; i < this.outputIdx.length; i++) {
            var outIdx = this.outputIdx[i];
            var drive = 0;
            var incoming = this._synapsesTo[outIdx];
            for (j = 0; j < incoming.length; j++) {
                var s = synapses[incoming[j]];
                if (neurons[s.from].fired) {
                    drive += s.weight;
                }
            }
            var raw;
            if (i < 3) {
                raw = Math.tanh(drive);
            } else {
                raw = 1 / (1 + Math.exp(-drive));
            }
            this._outputHistory[i] = this._outputHistory[i] * 0.8 + raw * 0.2;
            outputs.push(this._outputHistory[i]);
        }
        return outputs;
    };
    SNN.prototype.setReward = function (reward) {
        this.dopamine += (reward - this.dopamine) * 0.05;
        this.dopamine = Math.max(-1, Math.min(1, this.dopamine));
    };
    SNN.prototype.saveInputHiddenWeights = function () {
        var w = [];
        for (var i = 0; i < IDX.INPUT_HIDDEN_COUNT; i++) {
            w.push(this.synapses[i].weight);
        }
        return w;
    };
    SNN.prototype.saveSpeciesWeights = function () {
        var w = [];
        var start = IDX.INPUT_HIDDEN_COUNT;
        var end = start + IDX.HIDDEN_SPECIES_COUNT;
        for (var i = start; i < end; i++) {
            w.push(this.synapses[i].weight);
        }
        return w;
    };
    SNN.prototype.saveSharedWeights = function () {
        var w = [];
        var start = IDX.INPUT_HIDDEN_COUNT + IDX.HIDDEN_SPECIES_COUNT;
        var end = start + IDX.HIDDEN_SHARED_COUNT;
        for (var i = start; i < end; i++) {
            w.push(this.synapses[i].weight);
        }
        return w;
    };
    SNN.prototype.syncInputHidden = function (weights) {
        if (!weights) return;
        var len = Math.min(weights.length, IDX.INPUT_HIDDEN_COUNT);
        for (var i = 0; i < len; i++) {
            this.synapses[i].weight = weights[i];
        }
    };
    SNN.prototype.syncSpeciesWeights = function (weights) {
        if (!weights) return;
        var start = IDX.INPUT_HIDDEN_COUNT;
        for (var i = 0; i < IDX.HIDDEN_SPECIES_COUNT; i++) {
            this.synapses[start + i].weight = weights[start + i];
        }
    };
    SNN.prototype.syncSharedWeights = function (weights) {
        if (!weights) return;
        var start = IDX.INPUT_HIDDEN_COUNT + IDX.HIDDEN_SPECIES_COUNT;
        for (var i = 0; i < IDX.HIDDEN_SHARED_COUNT; i++) {
            this.synapses[start + i].weight = weights[i];
        }
    };
    ECOSIM.SNN = SNN;
    ECOSIM.SNN_IDX = IDX;
    ECOSIM.herbivoreGenome = null;
    ECOSIM.carnivoreGenome = null;
    ECOSIM.sharedGenome = null;
    ECOSIM.initSpeciesGenomes = function () {
        var tmp;
        if (!ECOSIM.herbivoreGenome) {
            tmp = new SNN();
            ECOSIM.herbivoreGenome = tmp.saveInputHiddenWeights().concat(tmp.saveSpeciesWeights());
        }
        if (!ECOSIM.carnivoreGenome) {
            tmp = new SNN();
            ECOSIM.carnivoreGenome = tmp.saveInputHiddenWeights().concat(tmp.saveSpeciesWeights());
        }
        if (!ECOSIM.sharedGenome) {
            tmp = new SNN();
            ECOSIM.sharedGenome = tmp.saveSharedWeights();
        }
    };
})();
