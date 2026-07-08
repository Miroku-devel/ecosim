'use strict';

ECOSIM.fadeIn = function fadeIn(current, duration) {
    return Math.min(1, Math.max(0, current / duration));
};
ECOSIM.fadeOut = function fadeOut(current, duration) {
    return Math.max(0, Math.min(1, 1 - current / duration));
};
