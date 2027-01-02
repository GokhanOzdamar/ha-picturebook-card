# How one drawing is stored

One drawing is one file: `src/drawings/<name>.js`. The build adds every file in that folder.

For a new drawing, also add its name to `PICTURES` in `src/home.js` and one line to the list in `README.md`. Then run `npm run pictures`. A test checks that the three agree.

```js
export default {
  width: 268,          // the height is always 276
  color: 'indigo',     // the usual room color, a name from src/colors.js
  art: `
    [[fan 146]]
    [[window 100 56 92 64]]
    <rect x="56" y="128" width="150" height="94" rx="12" class="dark"/>
    [[glow 33 158 40]]
    <path d="M25 146h16l7 20h-30z" class="lamp"/>
  `,
};
```

Draw only the furniture. The card draws the wall, the floor and every part that changes. The floor starts at y 222.
Keep the top 50 units free, because the room name is there.

## Classes

| Class | Use |
| --- | --- |
| `dark` `light` `main` `pop` | The four room colors |
| `tint` | A soft area on top of `dark` |
| `glass` | Window glass, a mirror or an empty screen |
| `line` | A line with no fill |
| `lamp` | A lampshade or a bulb. It has the lamp color in a room with lights, soft when they are off |
| `plant` | Leaves. Use one path for each plant, and start it at the stem: `M392 190…`. The leaves turn around that point while a fan is on |

Do not write a color, a style or an animation in the art.

A window can have a blind over it. Keep furniture out of it, unless the furniture comes after `[[front]]`. Furniture that must make way for a `coverwindow` gets the class `bare` next to its color, for example `class="dark bare"`.

## Parts that change

Put each part on the line where it belongs, from back to front.

Curtains that move and roller blinds are layers above the drawing. Put `[[front]]` on its own line before furniture that stands in front of a window, such as things on a sill. All that follows it is drawn above those layers. Use it once in a file. A drawing with `repeat: true` does not repeat this part.

| Part | Numbers | When the card draws it |
| --- | --- | --- |
| `[[fan x]]` | center | The room has a fan |
| `[[window x y w h]]` | outer frame | Always, unless a room without a cover sets `window: false`. With a cover it shows the view outside and the curtains or roller blind. Without one it has four plain panes |
| `[[coverwindow x y w h]]` | outer frame | The room has a cover. For a drawing without a window |
| `[[tv x y w h]]` | outer frame | The room has a TV |
| `[[screen x y w h]]` | outer frame | Always. The picture on it shows only while a TV is on |
| `[[sill x y w]]` | top left corner and width | The room has a cover or a speaker |
| `[[speaker x y]]` or `[[speaker x y 1]]` | top left corner of a 20 by 30 box; 1 puts a shelf under it | The room has a speaker |
| `[[glow x y r]]` or `[[glow M88 102L38 222H186z]]` | circle or path | A light is on |

Give a TV or a speaker a place that keeps it clear of the floor line and of the top 50 units.

`repeat: true` draws the art again on each side. Use it for a drawing without edges, such as a fence.
