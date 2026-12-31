# The 404 page's keychain

`keychain.py` builds every part in [Blender](https://www.blender.org) 5.2 and writes two files the page loads:

- `public/404/keychain.bin`: the shapes, zipped
- `public/404/face.webp`: the picture on the face charm

Run it from the project folder:

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b -P models/keychain.py
```

To look at the parts in Blender, put `BLEND_DIR=/full/path/to/a/folder` in front. It also saves `keychain.blend` there.

## What to change where

| To change | Edit |
| --- | --- |
| The face | `face.png` (see-through background), and `face-depth.png`, where lighter means more raised |
| The word on the strap | `text.body` in `keychain.py` |
| A shape | its function in `keychain.py` |
| Colors, steel and light | `look` and `light` in `src/keychain/scene.ts` |
| Weight, chain length, where a charm rests | `src/keychain/charms.ts` |
| Gravity, bounce, how fast it settles | `src/keychain/physics.ts` |
| How easily chains slide on the ring, and how a caught charm gets free | `src/keychain/physics.ts` (`RUB`, `PATIENCE`) |
| How links and cord follow their chain | `src/keychain/links.ts` |
| How the clasp's gate opens and snaps shut | `src/keychain/gate.ts` |
| Links and labels | `src/pages/404.astro` |

The physics needs some sizes from the models: the ring (`RING`), the eye (`EYE`, `HOLE`) and the clasp (`steel`) in `src/keychain/charms.ts`. Change both together, and keep every opening wider than what goes through it.

`geist.ttf` is [Geist](https://github.com/vercel/geist-font), under the SIL Open Font License. It is only used here, for the strap.
