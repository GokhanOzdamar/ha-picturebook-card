# Picturebook Card

Your home as a picture book, on your Home Assistant dashboard. No floor plan and no 3D model: pick a drawing for each room.

![An invented home with eight rooms. A touch opens the living room. Then the evening comes, and the lights go on.](docs/home.webp)

> **This card is in beta.** It works, but you can find faults, and options can change. Your feedback helps: [report a fault, share an idea or ask for a drawing](https://github.com/spsneo/ha-picturebook-card/issues).

- The card finds the lights, fans, AC, curtains, blinds, robot vacuums, TVs and speakers in each Home Assistant **area**. A room shows only what it has.
- A window shows whether it is open. Covers of the type `curtain` are curtains. Covers of the type `blind`, `shade` or `shutter` are a roller blind that comes down as far as the cover is closed. A window with only a blind has no curtains. The room page opens and closes a blind, and sets it half way if the cover supports a position. The window shows day while the sun is up and night after it sets, also through the narrow gap that closed curtains and blinds leave. A room with no curtain or blind has a plain window with four panes, which shows only day or night. A drawing without a window gets one when its room has a cover, except `garden`, which has no wall for it. The position in words is on the room page.
- While a robot vacuum cleans, the header says so. You can start, pause and dock it on the room page.
- Touch a room to open it. The small bulb button works like the switch by the door. You can choose the buttons of each room, and what a tap and a hold do.
- Color means which room, and which device. Walls and furniture are shades of the room's color. Each kind of device has its own color: lamps amber, fans teal, TVs violet, speakers pink, curtains and blinds coral. A device is soft when it is off and strong when it is on. Curtains and blinds are always soft. Glow means that a light is on.
- A speaker appears in every drawing when its room has one. A TV appears in the drawings `bedroom`, `guest`, `kids`, `kitchen`, `living` and `study`.
- A room with no light on is pale by day and through dusk. It turns dark when the sun is 6 degrees below the horizon, a little after sunset.
- The pale colors follow the sun on every screen, also where the page follows the theme: rosy at dawn, warm in the morning, clearest at midday and dusky in the evening. On a wall panel that follows the sun, the sky and the ground change in the same steps. The card reads the height of the sun from `sun.sun`.
- A thing moves only while it is on.
- It has a layout for a wall panel, a phone and a computer, for 4 rooms or for 14. On a computer an open room fills the card, like on the wall; in a window narrower than 960 pixels it looks like on a phone.
- The clock shows 12 or 24 hours as your Home Assistant profile says. If the profile does not say, it does what the browser language does.

<!-- ha-marketplace:exclude-start -->
## Install

These steps install this fork of [spsneo/ha-picturebook-card](https://github.com/spsneo/ha-picturebook-card).

**Home Assistant 2026.11 or later.** You must be an administrator, and the Marketplace asks you to connect a GitHub account.

1. Go to **Settings > Marketplace**.
2. Select **Add from link**, and enter `https://github.com/GokhanOzdamar/ha-picturebook-card`.
3. Open **Picturebook Card** in the list, and install it.
4. If Home Assistant asks for a restart, restart it. Then reload the browser.

[![Open this repository in the Marketplace of your Home Assistant.](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=GokhanOzdamar&repository=ha-picturebook-card&category=plugin)

**Before Home Assistant 2026.11, with HACS.** In HACS, open the menu with the three dots, select **Custom repositories**, and add the same address with the type **Dashboard**. Then download the card and reload the browser.

**By hand.** Copy `dist/ha-picturebook-card.js` to the folder `config/www/`. Then go to **Settings > Dashboards**, open the menu with the three dots, select **Resources**, and add `/local/ha-picturebook-card.js` as a JavaScript module. If the folder `www` is new, restart Home Assistant.
<!-- ha-marketplace:exclude-end -->

## Use

First put your devices in areas: **Settings > Areas**. Then make a dashboard view of the type **Panel (single card)**, add the card, and list your rooms:

```yaml
type: custom:picturebook-card
rows:
  - [living_room, dining, kitchen]
  - [bedroom, office, bathroom]
rooms:
  living_room: { picture: living, size: large }
  office: { picture: study, color: teal }
```

Each name in `rows` is an area. Under `rooms`, give options only to the rooms that need them.

| Option for one room | Use |
| --- | --- |
| `picture` | The drawing, from the list below. Without it, the card chooses one from the room name. If it does not know the name, it uses `plain` |
| `size` | small, medium, large |
| `color` | teal, plum, yellow, olive, green, coral, indigo, blue, orange, aqua, pink, terracotta, lime, violet |
| `name` | The name on the picture |
| `area` | The area, if it is not the room name |
| `entry` | The light, or a list of lights, that the bulb button turns on |
| `switches` | The buttons at the bottom of the room. Without it: the fan and the bulb. See below |
| `hide` | A list of entities to leave out |
| `window` | `false` takes the window out of the drawing, for a room that has none. A room with a curtain or blind always shows its window |

| Option for the card | Use |
| --- | --- |
| `layout` | auto, wall, phone, computer |
| `weather` | The weather entity. Without it, the card uses the first one |
| `theme` | auto (the wall follows the sun), device (always follows the light or dark theme of the device). The room colors follow the sun with both |
| `weather_tap` | A tap on the weather opens this: `full` for a forecast page in the card, `more-info` for the forecast dialog of Home Assistant, `#name` for a pop-up, or `/dashboard/view`. With it, a tap on the weather in the header opens it |
| `date_tap` | A tap on the date opens this: `full` for a calendar page in the card, `#name` for a pop-up, or `/dashboard/view`. With it, the phone and computer layouts show the date too |
| `calendars` | Calendars for the next events on the home page and for the calendar page, for example `[calendar.family]`. See below. Without it there is no list of events, and the calendar page shows all calendars that are not hidden |
| `calendar_card` | Another card for the calendar page, written as on a dashboard, with its `type`. See below |

### The switches of a room

`switches` is the list of buttons of one room, from left to right. A small room takes 2, a medium room 3 and a large room 4. `[]` gives a room no buttons. In a row with many buttons, the buttons get narrower.

```yaml
rooms:
  living_room:
    size: large
    switches:
      - type: bulb
        hold_action: { action: navigate, navigation_path: "#living-lights" }
      - type: fan
        hold_action: { action: more-info }
      - icon: vacuum
        name: Robot
        entity: vacuum.downstairs
        hold_action: { action: perform-action, perform_action: vacuum.start, target: { entity_id: vacuum.downstairs } }
```

`bulb` and `fan` are ready-made buttons. Write the word alone for the usual button, or give it as `type` with your own actions. They show only when the room has lights or fans, or when the button has an `entity` of its own. A button without `type` is your own.

| Option for one switch | Use |
| --- | --- |
| `type` | `bulb` or `fan`. Leave it out for your own button |
| `icon` | `mdi:` and a name, or one of: bulb, fan, vacuum, power, play, pause, note, heat, cool, auto, dry, dock, lamp, spot, strip, wall, ceiling, track. Your own button needs one |
| `entity` | The entity that the button shows and acts on. The button lights up when it is on, and also for the `entity` inside a `toggle` action. On `bulb` and `fan` it takes the place of the room's lights or fans |
| `name` | The name that a screen reader says |
| `tap_action` | What a tap does. Without it, `bulb` and `fan` switch on and off, and your own button shows the details of its `entity` |
| `hold_action` | What a hold of half a second does, when you lift the finger. Without it, a hold is a tap. With it, a finger that moves away does nothing |

| `action` | Does |
| --- | --- |
| `more-info` | Opens the details dialog of Home Assistant for the `entity` |
| `navigate` | Opens `navigation_path`: `#name` for a pop-up, such as one of Bubble Card, or `/dashboard/view` |
| `toggle` | Switches the `entity` on or off |
| `perform-action` | Runs `perform_action`, with `target: { entity_id: ... }` and `data`. Unavailable entities are left out |
| `fire-dom-event` | Sends `ll-custom`, which add-ons such as browser_mod listen to |
| `none` | Nothing |

There is no question before an action runs. Put an action that you do not want by accident on `hold_action`. A pop-up needs its own card or add-on; this card only opens it.

The forecast page that `full` opens is drawn by the card: the weather now, the next hours and seven days with high, low and chance of rain. It shows what your weather service gives. The calendar page shows Home Assistant's own calendar card. Both are for reading only: a touch opens nothing. Their times follow the Home Assistant profile. An earlier version of the card does not know `full`, so remove it before you go back to one.

### The next events

With `calendars`, the home page shows the next three events of the next 30 days. A touch on them opens `date_tap`, or the calendar page in the card. Each calendar can have a colour, and a name for the message when it does not answer:

```yaml
calendars:
  - calendar.family
  - { entity: calendar.school, color: green }
  - { entity: calendar.clubs, color: "#b34bff", name: Clubs }
```

A colour is one of the room colours above, or `"#rrggbb"` in quotes. The card asks Home Assistant for one calendar at a time in each request, at most two requests at once, and again every 5 minutes. More parallel requests make some calendars, such as Outlook, answer very slowly.

An earlier version of the card accepts only plain calendar names in `calendars`, so use plain names before you go back to one.

### Your own calendar card

With `calendar_card`, the calendar page shows your card in place of Home Assistant's calendar; `calendars` then counts only for the next events on the home page. Install that card first. Its own settings decide what a touch can do, so if it allows adding and editing events, anyone at the screen can do that with the rights of the signed-in user. For example, with [Daylight Calendar Card](https://github.com/superdingo101/daylight-calendar-card):

```yaml
date_tap: full
calendar_card:
  type: custom:daylight-calendar-card
  entities:
    - calendar.family
  compact_height: true      # fills the page
  enable_event_management: true
```

On such a page Esc does nothing, and on a phone only a swipe on the title bar goes back, so that a form is not lost. The Back button of the phone or browser still leaves the page, and drops what was not saved. The wall goes back after 5 minutes without a touch or typing.

The header of the Daylight card gets a dark green with white words, because its usual white on the theme colour is hard to read. Set `header_color` or `header_text_color` in `calendar_card` to choose your own.

## Drawings

![All drawings](docs/drawings.png)

<!-- drawings -->
| `picture` | Use it for |
| --- | --- |
| `bathroom` | Bathroom, ensuite, powder room, toilet |
| `bedroom` | Bedroom |
| `dining` | Dining room |
| `garage` | Garage, carport |
| `garden` | Garden, yard, patio, deck, balcony |
| `guest` | Guest room |
| `gym` | Home gym |
| `hall` | Hallway, entry, porch, mudroom |
| `kids` | Kids room, nursery, playroom, rumpus room |
| `kitchen` | Kitchen, pantry |
| `laundry` | Laundry, utility room |
| `living` | Living room, lounge, family room, den, snug |
| `plain` | All other rooms, such as a sunroom or conservatory |
| `prayer` | Prayer room, meditation room |
| `stairs` | Stairs, landing |
| `storage` | Basement, attic, loft, closet, shed |
| `study` | Study, home office, library |
<!-- drawings -->

## If something is wrong

- **A device is not in its room.** Look at its area in Home Assistant. The card shows only devices that have an area. An entity without a unique ID cannot have one.
- **"Custom element doesn't exist: picturebook-card".** Reload the browser without its cache. In the app, close the app and open it again.
- **The card is narrow.** Use a view of the type **Panel (single card)**.

## Work on the card

- `npm run build` puts `src/` together as `dist/ha-picturebook-card.js`.
- `npm test` runs the tests. The browser tests need Playwright.
- `npm run pictures` makes the two pictures on this page again. It needs Playwright and ffmpeg.
- `demo/index.html?home=14&layout=wall` shows an invented home. Use a local web server.
- [How one drawing is stored](docs/drawings.md)

All homes in this repo are invented.

## Who made it

Built with Claude. The author directed it. Claude drew it and wrote the code.

Version 0.1 is tested in a browser and in a clean Home Assistant with invented devices. It is not tested on a real wall panel yet.

Blog post and live demo: https://diy.spsneo.com/home-as-a-picture/

The card is free. If you like it, you can support the work:

[![GitHub Sponsors](docs/github-sponsors.svg)](https://github.com/sponsors/spsneo) [![Buy Me a Coffee](docs/buy-me-a-coffee.svg)](https://buymeacoffee.com/spsneo)

## Licence

The card: [MIT](LICENSE). The font in it is Figtree, with its own licence: [SIL Open Font License](src/assets/OFL.txt).
