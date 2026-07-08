'use strict';

ECOSIM.normalizeAngle = function normalizeAngle(diff) {
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    return diff;
};
