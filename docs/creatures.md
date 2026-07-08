# Creatures

Every living entity in the simulation is a `Creature`. Two species extend the base: `Herbivore` (eats food, has poison trail) and `Carnivore` (eats herbivores, has ice spit).

## DNA

Each creature's genome is an object with traits set at birth and fixed for life:

| Trait | Range | Clamped | Description |
|-------|-------|---------|-------------|
| `size` | 4 - 10 | 3 - 14 | Body radius, affects growth target and mass |
| `speed` | 1 - 3 | 0.5 - 4 | Maximum velocity |
| `sense` | 40 - 120 | min 20 | Base sensory range multiplier |
| `metabolism` | 0.004 - 0.012 | — | Energy drain rate per tick |
| `mouth` | 0 - 3 | — | Eating efficiency: `0.15 + mouth * 0.25` |
| `eyes` | 0 - 3 | — | Number of directional eyes |
| `ears` | 0 - 3 | — | Hearing sensitivity multiplier |
| `nose` | 0 - 3 | — | Smell sensitivity multiplier |
| `turnSpeed` | 0.04 - 0.1 | 0.02 - 0.15 | Angular velocity factor |
| `r`, `g`, `b` | 0 - 1 | — | Body color |
| `special` | 0 or 1 | — | Special ability (herbivore: trail, carnivore: ice) |

### Sensory Compensation

If a creature loses a sense (eyes=0, ears=0, or nose=0), the remaining senses get +1 each, capped at 3. This prevents completely blind creatures.

### Mutation

When two creatures reproduce:
- Child DNA = average of parents' DNA
- 15% chance per trait: mutation by +/-30% of the trait's current value
- 15% chance of a sense defect: one sense is set to 0, others compensate

### Compatibility

Two creatures can only mate if their DNA compatibility score >= 0.5. Compatibility is a weighted average of normalized trait differences, cached in a WeakMap for performance.

## Lifecycle

### Spawning

- **Initial:** 50 herbivores + 50 carnivores at random positions
- **Population maintenance:** If a species drops below 15 members, the simulator culls excess from the other species and spawns fresh creatures at the current maximum generation
- **Max population:** 100 total

### Per-Frame Update

Each tick, `creature.update(dt, world)` runs:

1. **Death check** — If `deathTimer > 0`, counts down, then sets `alive = false`
2. **Energy drain** — `energy -= metabolism * dt * (1 + currentSize * 0.005)`
3. **Starvation** — Energy <= 0 starts the death fade
4. **Status timers** — Decrements mateCooldown, poisonTimer, paralyzeTimer
5. **Paralysis** — If paralyzeTimer > 0, creature freezes (no movement or AI)
6. **Vision** — Calls `see(world)` at adaptive intervals (1-3 ticks based on movement)
7. **Growth** — `currentSize` grows toward `dna.size`
8. **AI decision** — Rule-based or NN-driven steering/acceleration
9. **Food handling** — Eat if hungry, share with pack if full
10. **Movement** — Angular velocity update, velocity via angle + acceleration, drag, speed cap
11. **Mating** — Attempts reproduction if conditions are met

### Movement Physics

```
angularVel += (targetAngVel - angularVel) * 0.25
angle += angularVel * dt
vx += cos(angle) * accel
vy += sin(angle) * accel
vx *= 0.96  (drag)
vy *= 0.96
speed = min(speed, dna.speed)
```

Stuck detection: if the creature moves less than 1 unit in a tick, `stuckTimer` increments.

### Death

Creatures die from:
- **Starvation** — energy reaches 0
- **Predation** — carnivore overlaps herbivore
- **Combat** — pack leader loses a fight
- **Trail poison** — herbivore trail contact (carnivore only)

On death, `deathTimer` counts down from 30 (the creature fades out), then `alive = false`. The next cleanup pass removes it from the world.

## Rule-Based AI (NN Off)

When the neural network is disabled, creatures use simple heuristics:

1. **Hunt** — Seek nearest prey, weighted by hunger
2. **Flee** — Herbivores flee carnivores (fear scales with proximity)
3. **Follow** — Pack members follow their leader
4. **Wander** — Random steering when no target is visible

## Mating

**Requirements:**
- Energy >= 50
- Age >= 100 ticks
- No mate cooldown
- Opposite gender
- DNA compatibility >= 0.5
- Both parents must have an adult child in their pack (if partnered)

**Process:**
1. Both parents lose 50% energy
2. Child DNA = averaged + mutated
3. Child generation = max(parent gens) + 1
4. Pack formation: same-pack parents -> child joins pack; different packs -> new pack (male = leader, female = partner)

## Food Behavior

- **Eat** — If energy < threshold (varies with NN output), consume carried food for `size * 5` nutrition
- **Share** — If energy >= threshold, look for pack members with energy < 50 and donate within 60 units

## Species Differences

| Property | Herbivore | Carnivore |
|----------|-----------|-----------|
| Diet | Food items | Herbivores |
| Special | Trail (poison) | Ice (freeze spit) |
| Color | Greenish | Reddish |
| Body shape | Circle | Pentagon |
