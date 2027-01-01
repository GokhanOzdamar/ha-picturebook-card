# ha-picturebook-card

A Home Assistant dashboard card. Your home as a picture book. This is work in progress for version 0.1.

```yaml
type: custom:picturebook-card
rows:
  - [living_room, dining, kitchen]
  - [bedroom, office, bathroom]
rooms:
  living_room: { picture: living, size: large }
  office: { picture: study, color: teal }
```

Each room name is a Home Assistant area. The card finds the lights, fans, AC, curtains, TV and speakers in that area.

| Option for one room | Use |
| --- | --- |
| `picture` | living, dining, kitchen, hall, garden, kids, study, guest, bedroom, bathroom, garage, laundry. Without it, the card uses the room name |
| `size` | small, medium, large |
| `color` | teal, plum, yellow, olive, green, coral, indigo, blue, orange, aqua, pink, terracotta, lime, violet |
| `name` | The name on the picture |
| `area` | The area, if it is not the room name |
| `entry` | The light, or a list of lights, that the bulb button turns on |
| `hide` | A list of entities to leave out |

| Option for the card | Use |
| --- | --- |
| `layout` | auto, wall, phone, computer |
| `weather` | The weather entity. Without it, the card uses the first one |

## Work on the card

- `npm run build` puts `src/` together as `dist/ha-picturebook-card.js`.
- `npm test` runs the tests. The browser tests need Playwright.
- `demo/index.html?home=14&layout=wall` shows an invented home. Use a local web server.
- [How one drawing is stored](docs/drawings.md)
