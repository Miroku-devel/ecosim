'use strict';

(function () {
    var _dnaCompatCache = new WeakMap();
    function trait03() {
        var r = Math.random();
        if (r < 0.08) return 0;
        return 1 + Math.floor(Math.random() * 3);
    }
    function _compensateSenses(dna) {
        var noEyes = dna.eyes === 0;
        var noEars = dna.ears === 0;
        var noNose = dna.nose === 0;
        if (noEyes) {
            dna.ears = Math.min(3, dna.ears + 1);
            dna.nose = Math.min(3, dna.nose + 1);
        }
        if (noEars) {
            dna.eyes = Math.min(3, dna.eyes + 1);
            dna.nose = Math.min(3, dna.nose + 1);
        }
        if (noNose) {
            dna.eyes = Math.min(3, dna.eyes + 1);
            dna.ears = Math.min(3, dna.ears + 1);
        }
    }
    function dnaCompatibility(dna1, dna2) {
        if (dna1 === dna2) return 1;
        var inner = _dnaCompatCache.get(dna1);
        if (inner) {
            var cached = inner.get(dna2);
            if (cached !== undefined) return cached;
        }
        var traits = [
            { a: dna1.size, b: dna2.size, max: 11 },
            { a: dna1.speed, b: dna2.speed, max: 3.5 },
            { a: dna1.sense, b: dna2.sense, max: 80 },
            { a: dna1.metabolism, b: dna2.metabolism, max: 0.008 },
            { a: dna1.mouth, b: dna2.mouth, max: 3 },
            { a: dna1.eyes, b: dna2.eyes, max: 4 },
            { a: dna1.ears, b: dna2.ears, max: 3 },
            { a: dna1.nose, b: dna2.nose, max: 3 },
            { a: dna1.turnSpeed, b: dna2.turnSpeed, max: 0.1 },
            { a: dna1.r, b: dna2.r, max: 1.0 },
            { a: dna1.g, b: dna2.g, max: 1.0 },
            { a: dna1.b, b: dna2.b, max: 1.0 },
        ];
        var totalDiff = 0;
        for (var i = 0; i < traits.length; i++) {
            totalDiff += Math.abs(traits[i].a - traits[i].b) / traits[i].max;
        }
        var result = 1 - totalDiff / traits.length;
        if (!inner) {
            inner = new WeakMap();
            _dnaCompatCache.set(dna1, inner);
        }
        inner.set(dna2, result);
        return result;
    }
    function generateDna(config) {
        var dna = {
            size: 4 + Math.random() * 6,
            speed: 1 + Math.random() * 2,
            sense: 40 + Math.random() * 80,
            metabolism: 0.004 + Math.random() * 0.008,
            mouth: trait03(),
            eyes: trait03(),
            ears: trait03(),
            nose: trait03(),
            r: config.colorR(),
            g: config.colorG(),
            b: config.colorB(),
            turnSpeed: 0.04 + Math.random() * 0.06,
        };
        _compensateSenses(dna);
        return dna;
    }
    function clampChildDna(childDna) {
        childDna.size = Math.max(3, Math.min(14, childDna.size));
        childDna.speed = Math.max(0.5, Math.min(4, childDna.speed));
        childDna.sense = Math.max(20, childDna.sense);
        childDna.mouth = Math.round(Math.max(0, Math.min(3, childDna.mouth)));
        childDna.eyes = Math.round(Math.max(0, Math.min(3, childDna.eyes)));
        childDna.ears = Math.round(Math.max(0, Math.min(3, childDna.ears)));
        childDna.nose = Math.round(Math.max(0, Math.min(3, childDna.nose)));
        childDna.turnSpeed = Math.max(0.02, Math.min(0.15, childDna.turnSpeed));
        if (childDna.special !== undefined) {
            childDna.special = childDna.special > 0 ? 1 : 0;
        }
    }
    ECOSIM.generateDna = generateDna;
    ECOSIM.dnaCompatibility = dnaCompatibility;
    ECOSIM.clampChildDna = clampChildDna;
    ECOSIM._compensateSenses = _compensateSenses;
})();
