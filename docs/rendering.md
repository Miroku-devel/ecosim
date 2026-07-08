# Rendering

The renderer uses WebGL 2.0 with a fully batched drawing pipeline. All geometry is accumulated in typed arrays each frame and flushed in single draw calls per program type.

## Shader Programs

| Program | Purpose |
|---------|---------|
| `progSprite` | Textured sprites (creatures, food, pheromones, poison) |
| `progLine` | Colored lines (grid, pack connections, vision rays) |
| `progGlow` | Radial glow (leader glow, spark glow) |
| `progIce` | Animated ice/frost effect |
| `progTrail` | Trail ribbon with animated stripes |
| `progCloud` | Procedural cloud/fog background |
| `progBlur` | Gaussian blur + depth-of-field mix |

All shaders are GLSL ES 3.00 (`#version 300 es`).

## Sprite Atlas

A 512x512 texture atlas is generated procedurally at init via Canvas 2D:

| Region | Content |
|--------|---------|
| `herbBody` | White circle (herbivore body) |
| `carnBody` | White pentagon (carnivore body) |
| `carnOutline` | Red pentagon outline |
| `eye` | Eye with pupil and highlight |
| `food` | Green square |
| `pheromone` | Purple radial gradient |
| `poison` | White radial gradient |
| `ear` | White ellipse |
| `nose` | White horizontal ellipse |
| `mouth` | Small arc |
| `gender` | Small circle (gender dot) |
| `carry` | Small square (carrying indicator) |
| `hpBg` / `hpFill` | Health bar components |

## Batched Rendering

Geometry is accumulated in typed arrays during the draw pass, then flushed in bulk:

```
Sprites:  max 4000, 13 floats/vertex (pos, tex, color, center, rotation, scale)
Lines:    max 2000, 6 floats/vertex (pos, color)
Glows:    max 500, 11 floats/vertex
Ice:      max 500, 11 floats/vertex
Trails:   max 8000 vertices, 8 floats/vertex (pos, uv, color)
```

## Render Pipeline

Each frame:

1. Clear to dark blue (`#061118`)
2. **Clouds** — Full-screen quad with procedural 4-octave FBM noise (visible at low zoom)
3. **Grid** — Lines with spacing that adjusts by LOD level
4. **World boundary** — Circle outline
5. **Food** — Sprite batch
6. **Pheromones** — Sprite batch
7. **Sparks** — Glow batch
8. **Poison projectiles** — Ice effect batch
9. **Trails** — Triangle strip geometry from circular buffers (cached 2/3 frames)
10. **Pack connections** — Line batch (circles around pack members)
11. **Creatures** — Sorted by size (every 30 frames for correct overlap), drawn small-to-large:
    - Legs (lines)
    - Leader glow (radial glow)
    - Body (sprite)
    - Carnivore outline
    - Poison/paralyze overlays
    - Eyes, ears, nose, mouth
    - Gender dot
    - Carry indicator
    - Selection outline
    - Vision rays (if selected)
12. **Fight effects** — Pulsing ring + HP bar
13. **Post-processing** — Optional depth-of-field blur
14. **Reward labels** — Canvas 2D overlay showing NN reward values

## Level of Detail (LOD)

Based on camera zoom `cam.z`:

| LOD | Zoom | Detail |
|-----|------|--------|
| 0 | > 1.0 | Full: multiple legs, ears, nose, mouth, vision rays |
| 1 | 0.39 - 1.0 | Reduced: 1 leg per side, eyes, gender, carry indicator |
| 2 | < 0.39 | Minimal: body only, clouds visible |

## Post-Processing

When following a creature at zoom >= 1.0:

1. Scene renders to FBO
2. Two-pass separable Gaussian blur (sigma=1.5, 11-tap kernel)
3. Mix shader blends sharp center with blurred periphery
4. Intensity scales with zoom level

This creates a depth-of-field effect that keeps the followed creature in focus while blurring the surroundings.

## Camera

```
cam.x, cam.y  — World position of viewport center
cam.z          — Zoom level (0.15 to 3.0)
```

**Follow mode:** When a creature is selected and followed, the camera smoothly interpolates:
```
cam.x += (target.x - cam.x) * 0.08
cam.y += (target.y - cam.y) * 0.08
```

**Coordinate transforms:**
```
screenToWorld(sx, sy):
  worldX = (sx - canvas.width/2) / cam.z + cam.x
  worldY = (sy - canvas.height/2) / cam.z + cam.y

worldToScreen(wx, wy):
  screenX = (wx - cam.x) * cam.z + canvas.width/2
  screenY = (wy - cam.y) * cam.z + canvas.height/2
```

## Procedural Clouds

The cloud shader uses 4-octave Fractal Brownian Motion (FBM) noise with barrel distortion. Clouds are time-animated and fade based on zoom level — visible when zoomed out, hidden when zoomed in. They are rendered to a separate FBO for reuse.
