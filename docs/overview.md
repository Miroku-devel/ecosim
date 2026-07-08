# Project Overview

Ecosim is a real-time artificial ecosystem simulator. Two species — herbivores and carnivores — coexist in a circular world, competing for food, forming packs, fighting, reproducing, and evolving through a Spiking Neural Network (SNN) controlled by genetic algorithms.

Everything runs in the browser with vanilla JavaScript and WebGL 2.0. No frameworks, no build step.

## Quick Start

Open `index.html` in a browser. Click the play button to start. The simulation spawns 50 herbivores and 50 carnivores with random DNA.

**Controls:**

| Input | Action |
|-------|--------|
| Left click | Select creature |
| Right drag | Pan camera |
| Scroll wheel | Zoom (0.15x - 3.0x) |
| Touch tap | Select creature |
| Touch drag | Pan camera |
| Pinch | Zoom |

**UI Buttons:**

| Button | Action |
|--------|--------|
| Pause | Pause/resume simulation |
| Fullscreen | Toggle fullscreen |
| Mute | Toggle audio |
| Clear | Reset world (keep settings) |
| NN | Toggle neural network on/off |
| FPS | Cycle FPS cap (Off / 60 / 30) |
| Import | Load genomes from JSON file |
| Export | Save genomes to JSON file |
| Reset | Hard reset (clears localStorage) |

## Architecture

All modules live under the `ECOSIM` namespace, loaded in dependency order via `<script defer>` tags:

```
constants.js    -> Global config, ECOSIM namespace
math.js         -> Angle normalization
dna.js          -> DNA generation, mutation, compatibility
pack.js         -> Pack/family social structure
snn.js          -> Spiking Neural Network brain
creature.js     -> Base creature (AI, movement, mating)
food.js         -> Food spawning and physics
combat.js       -> Inter-pack fighting
senses.js       -> Vision, hearing, smell
species.js      -> Herbivore and Carnivore constructors
sfx.js          -> Sound effects and spatial audio
physics.js      -> Spatial grid, collisions, predation
fade.js         -> Fade animation helpers
sparks.js       -> Particle effects
defense.js      -> Projectile/spit system
pheromones.js   -> Pheromone trail system
trail.js        -> Poison trail (herbivore special)
shaders.js      -> GLSL shader sources
renderer.js     -> WebGL 2.0 rendering pipeline
main.js         -> Game loop, save/load, input, UI
```

## Data Flow

```
main.js loop()
  |
  +-- Food.update()           Food drift and timers
  +-- _updateRewards()        Compute NN reward signals
  +-- creature.update()       Per-creature AI + movement
  |     +-- see()             Vision/hearing/smell
  |     +-- SNN.step()        Brain inference (if NN on)
  |     +-- tryMate()         Reproduction
  +-- _averageGenome()        Evolve species genomes via EMA
  +-- TrailSystem.update()    Herbivore poison trails
  +-- Physics.step()          Collisions, eating, predation
  +-- combat logic            Inter-pack fights
  +-- Pack.update()           Pack maintenance
  +-- SparksSystem.update()   Particle decay
  +-- PheromoneSystem.update() Pheromone decay
  +-- SpitSystem.update()     Projectile decay
  +-- Renderer.draw()         WebGL render
```

## Save System

State is serialized to JSON, compressed with LZString, and stored in localStorage under the key `ecosim_state`. Genomes are saved separately under `ecosim_genome`. Saves happen automatically on page close (`beforeunload`) and when toggling NN off.

On load, the simulator restores creatures, food, pheromones, and packs. If no save exists, a fresh world is created with 50 creatures of each species.
