# Sound System

The sound system uses the Web Audio API with a fallback to HTML5 Audio for `file://` protocol (where AudioContext is restricted).

## Architecture

```
SFX.init()           Creates AudioContext + master gain
SFX.load(name, path) Registers a sound
SFX.preloadAll()     Loads all non-lazy sounds (returns Promise)
SFX.play(name, wx, wy)    One-shot at world position
SFX.playUI(name)     One-shot at full volume
SFX.startLoop(key, name, wx, wy, audibleFn)  Looping with fade
SFX.stopLoop(key)    Fade out a loop
SFX.tick(dt)         Advance fade timers
SFX.setMuted(val)    Global mute toggle
```

## Spatial Audio

Volume is computed based on camera zoom and distance to viewport center:

- **Low zoom (<= 0.25):** Wind sounds dominate, creature sounds muted
- **High zoom (>= 3.0):** Full creature sounds, wind muted
- **Edge falloff:** Sounds fade near the viewport edges

## Sound Registry

| Name | File | Type | Usage |
|------|------|------|-------|
| `bg` | bg.ogg | Loop | Background music |
| `wind` | wind.ogg | Loop | Wind ambience (low zoom) |
| `c_eat` | c_eat.ogg | One-shot | Carnivore eating |
| `e_eat` | e_eat.ogg | One-shot | Herbivore eating |
| `spit` | spit.ogg | One-shot | Ice spit launch |
| `trail` | trail.ogg | Loop | Poison trail |
| `hit` | hit.ogg | One-shot | Combat hit |
| `lead` | lead.ogg | One-shot | Pack leadership |
| `ice` | ice.ogg | One-shot | Ice paralyze hit |
| `btn` | btn.ogg | One-shot | UI button click |

## Loop System

Loops are managed with fade-in/fade-out:

```javascript
SFX.startLoop('bg', 'bg', 0, 0, function () { return 1; });
SFX.stopLoop('bg');
```

Each loop has:
- `state`: 'fadein', 'playing', 'fadeout', or 'done'
- `fadeTimer`: Current fade progress
- `fadeDuration`: Ticks to fade (default: 30)
- `volTarget`: Target volume (0-1)
- `audibleFn`: Function that returns current target volume based on camera state

`SFX.tick(dt)` advances all fade timers each frame and removes finished loops.

## Mute

Mute state is persisted in localStorage under key `ecosim_mute`. The mute button toggles both the audio and the icon (speaker on/off).
