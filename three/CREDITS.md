# Credits for the 3D models, animations and code

Everything under `three/assets/` is either made for Brightheart or released
under CC0 (public domain). Nothing here comes from HeroForge, TaleSpire or
Foundry. Each pack's own licence file was read before use; all of them say
"CC0 1.0 Universal (CC0 1.0) Public Domain Dedication".

CC0 asks for no credit. It is given anyway.

## Models and animations

| What we use | From | Made by | Link | Licence |
| --- | --- | --- | --- | --- |
| Head, eyes, brows and hair of `figures/human_m` | Universal Base Characters (Standard) | Quaternius | https://quaternius.com | CC0 1.0 |
| Bodies, heads, eyes, brows, hair and beard of `figures/m_base` and `figures/f_base` | Universal Base Characters (Standard) | Quaternius | https://quaternius.com | CC0 1.0 |
| Ranger outfit of `figures/human_m` | Modular Character Outfits: Fantasy (Standard) | Quaternius | https://quaternius.com | CC0 1.0 |
| Outfits in `figures/m_ranger`, `figures/f_ranger`, `figures/m_peasant`, `figures/f_peasant` | Modular Character Outfits: Fantasy (Standard) | Quaternius | https://quaternius.com | CC0 1.0 |
| Clips in `anim/humanoid` (first set, moved onto our skeleton) | Universal Animation Library (Standard) | Quaternius | https://quaternius.com | CC0 1.0 |
| Clips in `anim/humanoid` (second set) | Universal Animation Library 2 (Standard) | Quaternius | https://quaternius.com | CC0 1.0 |
| `props/sword_bronze`, `props/torch_wall`, `props/w_sword`, `props/shield_wood` | Fantasy Props MegaKit (Standard) | Quaternius | https://quaternius.com | CC0 1.0 |
| Horse and ox (`beasts/beast_horse`, `beasts/beast_ox`): shapes, skeletons and the clips Idle, Walk, Run, Jump and Death. The painting, horns, eyes and the clips Trot, Rear, Hurt and Eat are ours (`tools/three/pipeline/beasts.py`) | LowPoly Animated Farm Animal Pack | Quaternius | https://opengameart.org/content/lowpoly-animated-farm-animal-pack | CC0 1.0 |
| `props/base_round`, `props/post_stone` | made by `tools/three/pipeline/props.py` | Brightheart | | ours |
| Every other weapon, shield and thing to hold (`props/w_*`, `props/shield_round`, `props/shield_kite`, `props/item_*`) | made by `tools/three/pipeline/arms.py` | Brightheart | | ours |
| Hats, helms, the circlet, the quiver, the backpack and the seats (`props/hat_*`, `props/helm_*`, `props/circlet`, `props/back_*`, `props/seat_*`) | made by `tools/three/pipeline/gear.py` | Brightheart | | ours |
| Coach, wagon and cart (`props/rig_*`), collar, saddle and animal armour (`props/tack_*`) | made by `tools/three/pipeline/wagons.py` | Brightheart | | ours |
| Plate armour (`props/plate_*`) | made by `tools/three/pipeline/plates.py` | Brightheart | | ours |
| Bases of plain stone, planks and grass (`props/base_plain`, `props/base_wood`, `props/base_grass`) | made by `tools/three/pipeline/bases.py` | Brightheart | | ours |

All of them pass through `tools/three/pipeline/` before they reach the site:
one skeleton, one scale, baked occlusion and edge wear in the vertex colours,
colour-zone masks, three sizes, compressed meshes and textures. The stone,
flame, haze, dust, backdrop and floor are drawn by the engine's own code and
use no downloaded pictures.

## Code shipped in `three/vendor/`

| What | Made by | Link | Licence |
| --- | --- | --- | --- |
| three.js r188 (WebGPU build and add-ons) | three.js authors | https://threejs.org | MIT (`three/vendor/LICENSE.txt`) |
| Meshopt decoder (in the add-ons) | Arseny Kapoulkine | https://github.com/zeux/meshoptimizer | MIT |
| Basis Universal transcoder (in the add-ons) | Binomial LLC | https://github.com/BinomialLLC/basis_universal | Apache 2.0 |

The transcoder's JavaScript wrapper is changed in two places by
`tools/three/vendor.py` so that it builds no code from strings; the site's
Content-Security-Policy forbids that and stays as strict as it was.

## Tools used to build, not shipped

| What | Link | Licence |
| --- | --- | --- |
| Blender 5.3 | https://www.blender.org | GPL |
| gltfpack 1.3 | https://github.com/zeux/meshoptimizer | MIT |
| esbuild | https://esbuild.github.io | MIT |

## Fonts

Cinzel, Alegreya and Alegreya SC, from Google Fonts, under the SIL Open Font
Licence, as on the rest of the site.

## Ground and wall surfaces of the map (`assets/terrain/`)

Scanned surfaces from ambientCG (Lennart Demes), each fetched as the 1K JPG set. `<name>_c.jpg` is the color, `<name>_n.jpg` holds the normal in red and green and the roughness in blue.

| File | From | Link | Licence |
| --- | --- | --- | --- |
| `terrain/flags_c.jpg`, `terrain/flags_n.jpg` | Rock023 | https://ambientcg.com/view?id=Rock023 (file https://ambientcg.com/get?file=Rock023_1K-JPG.zip) | CC0 1.0 |
| `terrain/rock_c.jpg`, `terrain/rock_n.jpg` | Rock050 | https://ambientcg.com/view?id=Rock050 (file https://ambientcg.com/get?file=Rock050_1K-JPG.zip) | CC0 1.0 |
| `terrain/earth_c.jpg`, `terrain/earth_n.jpg` | Ground067 | https://ambientcg.com/view?id=Ground067 (file https://ambientcg.com/get?file=Ground067_1K-JPG.zip) | CC0 1.0 |
| `terrain/grass_c.jpg`, `terrain/grass_n.jpg` | Ground037 | https://ambientcg.com/view?id=Ground037 (file https://ambientcg.com/get?file=Ground037_1K-JPG.zip) | CC0 1.0 |
| `terrain/planks_c.jpg`, `terrain/planks_n.jpg` | Planks012 | https://ambientcg.com/view?id=Planks012 (file https://ambientcg.com/get?file=Planks012_1K-JPG.zip) | CC0 1.0 |
| `terrain/snow_c.jpg`, `terrain/snow_n.jpg` | Snow006 | https://ambientcg.com/view?id=Snow006 (file https://ambientcg.com/get?file=Snow006_1K-JPG.zip) | CC0 1.0 |
| `terrain/sand_c.jpg`, `terrain/sand_n.jpg` | Ground026 | https://ambientcg.com/view?id=Ground026 (file https://ambientcg.com/get?file=Ground026_1K-JPG.zip) | CC0 1.0 |
| `terrain/wall_c.jpg`, `terrain/wall_n.jpg` | Bricks076A | https://ambientcg.com/view?id=Bricks076A (file https://ambientcg.com/get?file=Bricks076A_1K-JPG.zip) | CC0 1.0 |
| `terrain/cliff_c.jpg`, `terrain/cliff_n.jpg` | Rocks011 | https://ambientcg.com/view?id=Rocks011 (file https://ambientcg.com/get?file=Rocks011_1K-JPG.zip) | CC0 1.0 |
| `terrain/pave_h.jpg`, `terrain/pave_i.png` | Laid flagstones | made for this project by `tools/three/dev/look_ground_pave.py` | our own |
