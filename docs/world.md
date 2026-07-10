# World & Simulation

The world is a circle with radius 1500 (diameter 3000). Everything inside is governed by physics, spatial partitioning, and various subsystems.

## Spatial Grid

All entities are indexed in a uniform spatial hash grid with cell size 60. This gives O(n) neighbor queries instead of O(n^2) brute force.

```
Physics.init(worldW, worldH)  // creates grid
Physics.query(x, y, radius)   // returns all objects within radius
```

The grid is rebuilt each frame before collision detection.

## Physics Step

`Physics.step(orgs, food, carnivores, worldW, worldH)` runs every tick:

1. **Build spatial grid** from all herbivores
2. **Every other frame:** Resolve herbivore-herbivore and carnivore-carnivore push-apart collisions
3. **Detect herbivore-food collisions** (eating)
4. **Detect carnivore-herbivore collisions** (predation)
5. **Resolve world boundary** for all creatures

### Collision Resolution

Two overlapping entities are pushed apart with mass-weighted displacement:
```
mass = size^2
totalMass = massA + massB
overlap = (radiusA + radiusB) - distance
dx = (xA - xB) / distance
entityA.x += dx * overlap * (massB / totalMass)
entityB.x -= dx * overlap * (massB / totalMass)
```

Velocity impulse is applied with restitution = 0.3. Each collision costs 0.1 energy.

### World Boundary

The world is circular. Creatures within 80 units of the edge get pushed inward and their velocity is reversed on the collision axis.

## Food

Food items spawn randomly with a per-tick probability of 0.05 (capped at 100 total). Each food item:
- Size: 3-6 (random)
- Nutrition: `size * 5` (15-30)
- Drifts slowly with random rotation
- Bounces off the world boundary

### Eating

When a herbivore overlaps food:
- Requires `mouth > 0`
- Nutrition gained: `baseNutrition * (0.15 + mouth * 0.25)`
- If energy is full, excess goes to `carryingFood` (can share with pack later)

## Packs

Herbivores form packs — family groups with a leader, partner, and children.

### Pack Structure

```
Pack {
  id           // auto-incrementing
  leader       // adult herbivore
  partner      // adult herbivore
  children[]   // offspring
}
```

### Pack Rules

- **Formation:** Two mating herbivores from different packs form a new pack (male = leader, female = partner)
- **Joining:** Children stay in their parents' pack
- **Scatter limit:** If pack members drift more than 500 units apart, the pack dissolves
- **Leader death:** The oldest child is promoted to leader
- **Dissolution:** Pack dissolves when only 1 member remains
- **Disability removal:** Children with no eyes or no mouth are probabilistically removed from the pack

### Pack Benefits

- Pack members follow their leader
- Leaders get a fight bonus (`PACK -> FIGHT` synapse)
- Food sharing only happens within packs
- Mating requires both parents to have an adult child in their pack

## Combat

Pack leaders fight other pack leaders of the same species.

### Fight Initiation

- Detection range: 80 units
- Only leaders initiate fights
- Both leaders must be willing (NN: `_nnFight >= 0.5`; rule-based: always)
- Both fighters get a 120-tick cooldown after a fight ends

### Combat Loop

Each tick while fighting:
1. Both fighters approach each other at `speed * 0.6`
2. When within striking distance (`sizeA + sizeB`), attack on cooldown (8-14 ticks)
3. Damage: 0.5 + random * 1.0 per hit
4. Knockback on hit
5. Spark particles on hit
6. HP bar displayed above fighters

### Fight Resolution

When one fighter's energy drops to 0:
- Winner absorbs loser's pack members
- Loser gets `deathTimer = 30` (fades out)
- Both get 120-tick fight cooldown

## Defense Systems

### Ice Spit (Carnivore)

Carnivores with `special = 1` can fire ice projectiles at nearby herbivores:
- Range: 60 units
- Speed: 6
- Lifetime: 120 ticks
- On hit: paralyzes herbivore for 60 ticks
- SNN: gated by `_nnSocial > 0.5`, firing rate capped at 3% per tick; rule-based: 3% chance per tick

### Poison Trail (Herbivore)

Herbivores with `special = 1` leave a damaging trail when moving:
- Activated when danger is nearby (< 100 units) and `SOCIAL` output is active
- Trail persists for 60 ticks after deactivation
- Max length: 80 points
- Damage: 0.8 energy per tick to carnivores that touch it
- Sets `poisonTimer = 30` on hit carnivores

## Pheromones

Creatures periodically release pheromones (2% chance per tick):
- Lifetime: 400 ticks
- Max count: 500
- Visual: purple radial gradient
- Used for sensory detection by other creatures

## Population Management

- **Max population:** 100 total (herbivores + carnivores)
- **Min population per species:** 15
- If a species drops below 15, excess from the other species are culled and fresh creatures are spawned
- Fresh creatures spawn at the current maximum generation number
- Spawn positions are randomized away from the camera viewport
