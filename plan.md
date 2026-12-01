# Splashtime

This is a frontend-only app that helps parents find appropriate times for their kids to go swimming. It covers pools in Greater Victoria, BC.

## Overview

The main workflow behind this tool is as follows:

1. Ask user for location to help with proximity to pools. Use browser geolocation or a postal code, which is matched to an embedded table of Greater Victoria postal-code area centres (the first 3 characters, e.g., `V8R`, covering `V8L`–`V8Z`, `V9A`–`V9C`, `V9E`, `V9Z`). Accept full 6-character codes by slicing the first 3 characters, trim/uppercase input, and show a friendly fallback if unmapped. No geocoding service is called.

2. App should prompt the user to select the pools they're okay to visit. Pools are shown as a list sorted by distance, not on a map, because map tiles would reveal the user's area to a third party.

3. User enters how many kids they have.

4. For each kid:
   a. Ask for name (optional, otherwise it'll use Swimmer 1, Swimmer 2).
   b. Ask for age in years & months. Age is calculated on each pool's session start date, not today.
   c. If the child has a choice between program categories, ask the user if they want the program for older children or younger children. This typically happens for tot swim (up to 2.5 years) and preschool swim (starting at 2 years). It depends on the development of the swimmer and the parent knows best. A choice exists when the child's eligible programs fall into more than one program category.
   d. If the child's eligible programs in their chosen category span multiple skill levels (e.g., Preschool 1–5 or Swimmer 1–6), offer an optional level filter so the parent can narrow the calendar to their child's level.

5. Ask when parents are available for swim lessons. This uses a weekly calendar where the parents paint time blocks, similar to dragging on Google Calendar. Use drag on desktop (15-minute increments) and tap to toggle on touch screens (30-minute increments).

   * Each block has a **parent count** (1 or 2 parents).

   * The parent count is only asked if there are **2 or more kids** AND (**at least one kid is eligible for a parent-in-water class** OR **more than one pool is selected**). Otherwise blocks are plain "available" and each counts as 1 parent.

   * Before anything is painted, every time counts as available with 1 parent. Painting the first block switches the calendar to only the painted times; a "Reset to all open" button restores the default.

6. App finds applicable swimming lessons on a week-view calendar.

Any input can be changed at any time, and the calendar updates immediately.

## Screens

The app is a single page and shouldn't navigate. Inputs live in a side panel (a drawer on mobile), next to the calendar. The most important screen is the week calendar view. Parents are familiar with Google Calendar so it should look like Google Calendar (with horizontal scrolling or a day/3-day toggle on narrow mobile viewports). Each child's applicable swim lesson should have a colour representing that child, in addition to the name of the class, the location, and the time. Identical parallel sections (same pool, class, days, and time) are grouped into one card showing the section count.

Classes outside parent availability are dimmed, and a toggle can hide them. When 2 or more kids are entered, a "Combos only" toggle hides non-outlined classes to reduce clutter.

There should be a prominent outline around classes that match the following criteria. Each rule compares classes for **different** kids at the **same pool** on the same day. Travel between pools is not considered for combo highlights: combos across pools are never outlined. Time intervals are half-open `[start, end)`, so a 9:00–9:30 class and a 9:30–10:00 class have a 0-minute gap (back-to-back, not overlapping). "Gap" means from the end of one class to the start of the next.
- One right after the other, with a gap of 30 min or less. Prominent outline.
- At the same time, if enough parents are available. Prominent outline. Enough means at least one parent for each kid in a parent-in-water class, and always at least 1.
- One right after the other, with a gap of 31–60 min. Outlined in a different colour.
- If a class qualifies for more than one outline, the prominent outline wins.
- Each outline style also gets an icon or label, so the meaning doesn't depend on colour alone. Outline legend items are hidden when only 1 child is entered.

Users should be able to select the classes, one per qualifying child (selecting any day of a multi-day class selects the whole course), and then a summary should appear below the calendar with links to register, registration open date/time, and calendar `.ics` exports (for both a registration reminder and the recurring class schedule). Once one or more classes are selected, the other kids' compatible classes stay at full strength and conflicting ones are dimmed. Overlapping classes at **different pools** are compatible if enough parents are available to cover each pool simultaneously (at least 1 parent per pool, plus any extra parents required for parent-in-water classes).

## Data source

Lesson times are fetched at build time from each pool's booking site (PerfectMind, Active Communities, Intelligenz) by `pnpm ingest`, and committed as `src/data/schedule.json`. Terms are configured in `src/data/terms.ts`; a pool with no classes posted for the chosen term is greyed out in the pool list, with the date its schedule is expected when known. Data is validated at build time. The data model is as follows:

### Pool

* Name

* Address

* Coordinates (latitude/longitude, stored in the data, never looked up at runtime)

* Website URL

### Session

A season of programs at a pool (e.g., Winter 2027).

* Term ID and name (groups per-pool sessions across the region, e.g., `winter-2027` / "Winter 2027")

* Name

* Start and end date

* Registration open date/time

* Registration URL

### Program Category

Groups programs so the younger/older choice can be detected (e.g., Parent & Tot, Preschool, Swimmer).

* Name

* Order (younger to older)

* Whether a parent must be in the water

### Program

* Name

* Pool

* Session

* Category

* Skill level (optional, e.g., "Preschool 2")

* Age range (in months)

* Days of the week (one or more, e.g., Mon/Wed or Sat)

* Start time

* Duration

* Whether a parent must be in the water (defaults to the category's value)

* Registration URL (optional, overrides the session's)

* Course code and price (optional)

### Child

* Name

* Age (stored as birth year and month)

* Younger/older program preference, if a choice exists

* Optional skill level filter

* Colour

### Availability Block

* Day of the week

* Start and end time

* Number of parents available

## Directives

* Frontend-only. The build will embed necessary information. Deployed as a static site.

* Make it clear that we do not keep ANY user information, it only stays in the browser ("No servers, no tracking—your inputs never leave this browser").

  * Inputs stay in memory by default. A "Remember on this device" option saves them to the browser's local storage, and a "Forget everything" button clears them.

  * No analytics, no third-party scripts or fonts, and no requests to any other site while the app runs.