# Splashtime
This is a frontend-only app that helps parents find appropriate times for their kids to go swimming. It covers pools in Greater Victoria, BC.

## Overview
The main workflow behind this tool is as follows:

1. Ask user for location to help with proximity to pools. Use browser geolocation or a postal code, which is matched to an embedded table of Greater Victoria postal-code area centres (the first 3 characters, e.g., `V8R`, covering `V8L`–`V8Z`, `V9A`–`V9C`, `V9E`, `V9Z`). Accept full 6-character codes by slicing the first 3 characters, trim/uppercase input, and show a friendly fallback if unmapped. No geocoding service is called.
2. App should prompt the user to select the pools they're okay to visit. Pools are shown as a list sorted by distance, not on a map, because map tiles would reveal the user's area to a third party.
3. User enters how many kids they have.
4. For each kid:
    a. Ask for name (optional, otherwise it'll use Swimmer 1, Swimmer 2).
    b. Ask for their swim level, then their age in years & months (optional, labelled as narrowing the levels). A level is always enough to show classes. An age alone is enough only while it points to one level: if the age fits more than one level of the same naming scheme at the selected pools (e.g., a 4-year-old fits Preschool 1 to 5), no classes show for that kid until a level is picked, because past the youngest classes levels follow skill rather than age. With both, a class must fit each. Age is calculated on each pool's session start date, not today.
       - The level is a searchable dropdown with one section per naming scheme (Swim for Life, Oak Bay, West Shore, YMCA), listing only levels taught at the selected pools, in teaching order. Swim for Life levels also show and match the names pools print for them (e.g., "Preschool 1 · Octopus"). Levels aren't matched across schemes: picking "Tadpole" shows Oak Bay's Tadpole classes only. Each level shows the ages its classes take at the selected pools, widest across pools (e.g., "3–5 yrs", or "4–12 mo" for babies). The age is optional and narrows the list: when one is given, the dropdown lists only levels with classes for that age, with a "Show N more" row to bring back the rest (shown ones outside their age are marked).
    c. If the child has no level picked and has a choice between program categories, ask the user if they want the program for older children or younger children. This typically happens for tot swim (up to 2.5 years) and preschool swim (starting at 2 years). It depends on the development of the swimmer and the parent knows best. A choice exists when the child's eligible programs fall into more than one program category. Since an age that fits two levels of one scheme already needs a level (b), this now only comes up across schemes, e.g., Parent & Tot 3 at one pool and Oak Bay's Tiny Turtles at another.
    d. With 2 or more kids, ask whether the kid **needs supervision out of the water**. It's ticked by default for kids under 8 today (`SUPERVISE_UNDER_YEARS` in `src/data/supervision.ts`) and unticked otherwise, including kids without an age yet.
5. Once classes show, offer (don't ask) to narrow them to when parents are free: a dismissible suggestion above the calendar opens painting mode, and the calendar toolbar keeps a button for it. It isn't one of the setup questions in the side panel, since an up-front availability step made people give up. Painting uses a weekly calendar where the parents paint time blocks, similar to dragging on Google Calendar. Use drag on desktop (15-minute increments) and tap to toggle on touch screens (30-minute increments).
    - Each block has a **parent count** (1 or 2 parents).
    - The parent count is only asked if there are **2 or more kids** AND (**at least one kid is eligible for a parent-in-water class** OR **more than one pool is selected**). Otherwise blocks are plain "available" and each counts as 1 parent.
    - Before anything is painted, every time counts as available with 2 parents: plenty of families can make any time work, and painting is there to narrow things down. Painting the first block switches the calendar to only the painted times; a "Reset to all open" button restores the default. With 2+ kids, the legend notes the 2-parent assumption until something is painted.
6. App finds applicable swimming lessons on a week-view calendar.

Any input can be changed at any time, and the calendar updates immediately.

## Screens
The app is a single page and shouldn't navigate. Inputs live in a side panel (a drawer on mobile), next to the calendar. The most important screen is the week calendar view. Parents are familiar with Google Calendar so it should look like Google Calendar (with horizontal scrolling or a day/3-day toggle on narrow mobile viewports). Each child's applicable swim lesson should have a colour representing that child, in addition to the name of the class, the location, and the time. Identical parallel sections (same pool, class, days, and time) are grouped into one card showing the section count.

### Parents needed
At any moment while classes run, the parents needed are: at each pool, one per kid in a parent-in-water class there (at least 1 per pool). Kids who need supervision and aren't in a class right then (waiting, or between classes) need **one more** adult between them, unless a parent is already out of the water at one of the pools (a regular lesson, where the parent watches from deck). Between classes, when nobody is in the water, any parent there will do. Siblings are assumed to come along, so this applies to a single class too: families who can't bring a second adult arrange childcare and untick the box. For example, with one parent and a sibling who needs supervision, a parent-in-water class needs 2 parents, but a regular lesson needs 1.

Classes outside parent availability, or without enough parents for them on their own, are dimmed, and a toggle can hide them. A class short on parents on its own isn't dimmed on a day it's matched (great combo or split) with a class that makes it work, such as a sibling's regular lesson at the same time; the tooltip names who would be left unwatched. When 2 or more kids are entered, a "Combos only" toggle hides non-outlined classes to reduce clutter.

There should be a prominent outline around classes that match the following criteria. Each rule compares classes for **different** kids at the **same pool** on the same day. Travel between pools is not considered for combo highlights: combos across pools are never outlined. Time intervals are half-open `[start, end)`, so a 9:00–9:30 class and a 9:30–10:00 class have a 0-minute gap (back-to-back, not overlapping). "Gap" means from the end of one class to the start of the next.
    - One right after the other, with a gap of 30 min or less. Prominent outline.
    - At the same time, if enough parents are available. Prominent outline.
    - Every outline needs enough parents (see "Parents needed") at each moment either class runs, so a parent-in-water class right before a sibling's class needs a second adult while the sibling waits.
    - One right after the other, with a gap of 31–60 min. Outlined in a different colour.
    - With 2+ kids and 2+ pools, a "Match classes at other pools" toggle (off by default) also outlines classes for different kids at **different pools** that overlap in time ("split": a parent at each pool), in their own colour, when enough parents are available. Back-to-back classes at different pools are never matched, since travel time isn't known.
    - If a class qualifies for more than one outline, the prominent outline wins, then split, then near.
    - Each outline style also gets an icon or label, so the meaning doesn't depend on colour alone. Outline legend items are hidden when only 1 child is entered.

Users should be able to select the classes, one per qualifying child (selecting any day of a multi-day class selects the whole course), and then a summary should appear below the calendar with links to register, registration open date/time, and calendar `.ics` exports (for both a registration reminder and the recurring class schedule). Once one or more classes are selected, the other kids' compatible classes stay at full strength and conflicting ones are dimmed. Overlapping classes are compatible if enough parents are available for all of them at once (see "Parents needed"), whether at the same pool or different ones.

Classes that were full at the last daily refresh are greyed out and carry a "Full" tag in the card's corner, so the status doesn't rely on colour alone; the tooltip and the summary say it's as of the last daily check and whether the class's waitlist is open ("Waitlist open", "No waitlist", or "may have a waitlist" when the booking site doesn't say). A class with several identical sections has an open waitlist when any of them does. Full classes can still be picked. Identical parallel sections count as full only when every one of them is. The summary shows spaces left when the booking site reports them.

## Data source
Lesson times are fetched at build time from each pool's booking site (PerfectMind, Active Communities, Intelligenz) by `pnpm ingest`, and committed as `src/data/schedule.json`. Terms are configured in `src/data/terms.ts`; a pool with no classes posted for the chosen term is greyed out in the pool list, with the date its schedule is expected when known. Data is validated at build time. The data model is as follows:

### Pool
- Name
- Address
- Coordinates (latitude/longitude, stored in the data, never looked up at runtime)
- Website URL

### Session
A season of programs at a pool (e.g., Winter 2027).
- Term ID and name (groups per-pool sessions across the region, e.g., `winter-2027` / "Winter 2027")
- Name
- Start and end date
- Registration open date/time
- Registration URL

### Program Category
Groups programs so the younger/older choice can be detected (e.g., Parent & Tot, Preschool, Swimmer).
- Name
- Order (younger to older)
- Whether a parent must be in the water

### Program
- Name
- Pool
- Session
- Category
- Skill level (optional, e.g., "Preschool 2")
- Age range (in months)
- Days of the week (one or more, e.g., Mon/Wed or Sat)
- Start time
- Duration
- Whether a parent must be in the water (defaults to the category's value)
- Registration URL (optional, overrides the session's)
- Course code and price (optional)
- Spaces left at the last refresh (optional; 0 means full)
- For a full class, whether its waitlist is open (optional)

### Child
- Name
- Age (stored as birth year and month)
- Younger/older program preference, if a choice exists
- Swim level (instead of, or as well as, an age; required when the age alone fits more than one level)
- Colour

### Availability Block
- Day of the week
- Start and end time
- Number of parents available

## Directives
- Frontend-only. The build will embed necessary information. Deployed as a static site.
- Make it clear that we do not keep ANY user information, it only stays in the browser ("No servers, no tracking—your inputs never leave this browser").
    - Inputs stay in memory by default. A "Remember on this device" option saves them to the browser's local storage, and a "Forget everything" button clears them.
    - No analytics, no third-party scripts or fonts, and no requests to any other site while the app runs.