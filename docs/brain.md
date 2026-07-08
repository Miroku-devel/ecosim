# Neural Network

Each creature can optionally have a Spiking Neural Network (SNN) brain. When enabled, the brain controls all decision-making. When disabled, creatures use simple rule-based AI.

## Architecture

```
21 Input Neurons (sensory)
        |
    [210 learnable synapses]
    [22 hardcoded reflexes]
        |
10 Hidden Neurons (interneurons)
        |
    [30 species synapses]
    [30 shared synapses]
        |
6 Output Neurons (motor)
```

Total: 37 neurons, 292 synapses (270 learnable + 22 hardcoded).

## Sensory Inputs (21)

| Idx | Name | Range | Description |
|-----|------|-------|-------------|
| 0 | `FOOD` | 0/1 | Best food visible |
| 1 | `FOOD_D` | 0-1 | Food proximity |
| 2 | `FOOD_L` | 0-1 | Food to the left |
| 3 | `FOOD_R` | 0-1 | Food to the right |
| 4 | `PREY` | 0/1 | Best prey visible |
| 5 | `PREY_D` | 0-1 | Prey proximity |
| 6 | `DANGER` | 0/1 | Best danger visible |
| 7 | `DANGER_D` | 0-1 | Danger proximity |
| 8 | `DANGER_L` | 0-1 | Danger to the left |
| 9 | `DANGER_R` | 0-1 | Danger to the right |
| 10 | `ENERGY` | 0-1 | Current energy level |
| 11 | `GROWTH` | 0-1 | currentSize / dna.size |
| 12 | `STUCK` | 0-1 | Stuck timer normalized |
| 13 | `PACK` | 0/0.5/1 | None / member / leader |
| 14 | `C_TYPE` | 0/1 | Herbivore / Carnivore |
| 15 | `BIAS` | 1.0 | Constant bias |
| 16 | `PACK_D` | 0-1 | Distance to pack leader |
| 17 | `PACK_L` | 0-1 | Leader to the left |
| 18 | `PACK_R` | 0-1 | Leader to the right |
| 19 | `PREY_L` | 0-1 | Prey to the left |
| 20 | `PREY_R` | 0-1 | Prey to the right |

### Input Encoding

Vision is processed through up to 3 eyes (ray casting), omnidirectional hearing, and omnidirectional smell. Each sense type contributes differently:

- **Eyes** — Directional ray cast, range: `currentSize * 2 + eyes * sense * 0.8`
- **Ears** — Omnidirectional, range: `ears * sense * 0.8`
- **Nose** — Omnidirectional, range: `nose * sense * 0.8`

The closest item per category (food, prey, danger) is decomposed into presence, distance, and left/right components.

## Motor Outputs (6)

| Idx | Name | Function | Activation |
|-----|------|----------|------------|
| 0 | `STEER_L` | Turn left (continuous) | tanh |
| 1 | `STEER_R` | Turn right (continuous) | tanh |
| 2 | `ACCEL` | Accelerate (continuous) | tanh |
| 3 | `SOCIAL` | Social behavior / trail release | sigmoid |
| 4 | `FIGHT` | Fight initiation threshold | sigmoid |
| 5 | `EAT_CARRY` | Eat vs share decision | sigmoid |

Outputs are EMA-smoothed: `history * 0.8 + raw * 0.2`.

## Hardcoded Reflex Arcs

22 non-learnable synapses provide baseline behavior that the learning system can build on:

| From | To | Weight | Effect |
|------|----|--------|--------|
| FOOD_L | STEER_L | 1.5 | Food on left steers left |
| FOOD_R | STEER_R | 1.5 | Food on right steers right |
| DANGER_L | STEER_R | 1.0 | Danger on left steers right |
| DANGER_R | STEER_L | 1.0 | Danger on right steers left |
| DANGER | ACCEL | 0.6 | Danger proximity accelerates |
| ENERGY | ACCEL | -0.8 | High energy reduces acceleration |
| BIAS | ACCEL | 0.6 | Baseline forward movement |
| FOOD | ACCEL | 0.6 | Food proximity accelerates |
| STUCK | SOCIAL | 0.5 | Stuck triggers social behavior |
| PREY_L | STEER_L | 1.5 | Prey direction steering |
| PREY_R | STEER_R | 1.5 | Prey direction steering |
| PACK_L | STEER_L | 1.0 | Leader direction steering |
| PACK_R | STEER_R | 1.0 | Leader direction steering |
| PACK | FIGHT | 0.5 | Pack presence boosts fight |
| ENERGY | EAT_CARRY | -0.8 | High energy discourages eating |
| BIAS | EAT_CARRY | 0.6 | Baseline eat tendency |

## Forward Pass

Each tick, `SNN.step(inputs)` runs:

1. **Spike encoding** — Input neurons fire stochastically: `probability = input_rate * 0.5`. Refractory period: 2 ticks.
2. **Synapse propagation** — When a pre-synaptic neuron fires, its weight is added to the post-synaptic neuron's potential.
3. **STDP eligibility** — Learnable synapses update eligibility traces on pre-synaptic spikes.
4. **LIF neurons** — Hidden and output neurons use leaky integrate-and-fire:
   - `potential *= (1 - leak)` where leak ~ 0.06-0.08
   - Fire when `potential >= 1.0`, then reset and enter refractory (2 ticks)
5. **STDP weight update** — When a neuron fires, for each incoming learnable synapse:
   - If eligibility > 0.2: `weight += stdpRate * min(1, eligibility) * (1 + dopamine * 0.6)`
   - Else: `weight -= stdpRate * 0.15 * (1 - dopamine * 0.4)`
   - Weights clamped to [-0.8, 0.8]
6. **Output readout** — Sum incoming synapse weights from fired neurons, apply activation function, EMA smooth.

## Learning

### Reward Signal

Each frame, a reward value is computed per creature:

| Event | Reward |
|-------|--------|
| Energy change | delta * 0.5 |
| Mating | +1.0 |
| Eating | +0.5 |
| Sharing food | +0.5 |
| Dying | -1.0 |
| Boundary hit | -0.2 |
| Paralyzed | -0.2 |
| Near pack leader | +0.1 |
| Near prey | +0.2 |

Reward is clamped to [-1, 1].

### Dopamine

Dopamine is an exponential moving average of recent rewards:
```
dopamine += (reward - dopamine) * 0.05
dopamine = clamp(dopamine, -1, 1)
```

### STDP Modulation

Spike-Timing-Dependent Plasticity adjusts synapse weights based on the temporal relationship between pre- and post-synaptic spikes, modulated by dopamine:

- Positive eligibility + positive dopamine = strengthen synapse
- Negative eligibility + negative dopamine = strengthen synapse (inverse)
- Weights are bounded to [-0.8, 0.8]

## Species Genomes

Three weight arrays are shared across all creatures of a species:

| Genome | Size | Scope |
|--------|------|-------|
| `herbivoreGenome` | 240 | input-to-hidden + herbivore-specific hidden-to-output |
| `carnivoreGenome` | 240 | input-to-hidden + carnivore-specific hidden-to-output |
| `sharedGenome` | 30 | hidden-to-output weights shared by both species |

### Genome Evolution

Every tick, all living creatures' synapse weights are averaged. The species genome moves toward this average:
```
genome += (average - genome) * (1 - pow(0.995, dt))
```

This creates evolutionary pressure at the population level — successful brain patterns spread through the species.

### Import / Export

Genomes can be saved to and loaded from JSON files via the Import/Export buttons. The format is:
```json
{
  "herb": [...240 weights...],
  "carn": [...240 weights...],
  "shared": [...30 weights...]
}
```

Genomes are also persisted in localStorage (key: `ecosim_genome`) and restored on page load.
