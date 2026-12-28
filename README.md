# Asteroid Watch

A web page that shows every asteroid passing near Earth this week, using live data from NASA's Near Earth Object Web Service (NeoWs).

## Features

- **Closest-approach spotlight:** the asteroid that comes nearest to Earth this week, with a diagram showing Earth, the Moon and where it passes.
- **Summary numbers:** how many asteroids pass this week, how many NASA flags as potentially hazardous, the largest and the fastest.
- **Distance chart:** every asteroid as a dot, one row per day, placed by how far it misses Earth (in Moon distances). Bigger dot = bigger asteroid; red = potentially hazardous. Hover or tap a dot for details.
- **Sortable, searchable list:** sort by soonest, closest, largest or fastest; show only hazardous asteroids; search by name. Each name links to NASA JPL's page for that asteroid.
- **Past 8 weeks trend:** how many asteroids passed each week and how many were hazardous, stored in the browser's IndexedDB database so past weeks only download once.
- **Size comparisons** to familiar things, from a car to the Golden Gate Bridge.
- **Loading and error states:** a loading placeholder while NASA responds, and a clear message with a retry button if it can't be reached.
- **Works on phones** as well as desktops.

## How it works

1. **`app.js` builds a date range:** today plus the next 6 days (NeoWs allows up to 7 days per request).
2. **It requests data from NASA** with `fetch()` at `https://api.nasa.gov/neo/rest/v1/feed`, sending the start date, end date and API key.
3. **NASA's answer is grouped by date**, so the code flattens all the days into one list.
4. **Each asteroid is simplified** to the facts the page uses: name, size, approach time, miss distance, speed and the hazardous flag. NASA gives a size range, so the page uses the average of the minimum and maximum estimates.
5. **The data is saved in the browser for 3 hours** (localStorage), so refreshing the page doesn't ask NASA again. This keeps the site under NASA's hourly request limit.
6. **The page is drawn** from that list: spotlight, summary, chart and list. Sorting, filtering and searching redraw only the list, from the data already loaded, so NASA isn't asked again.

### The distance chart
Drawn as SVG by `renderChart()` with no charting library.

- **Log scale:** distances range from under 1× to over 200× the Moon's distance. On a normal scale everything near Earth would be squashed into a corner; on a log scale each step (1×, 10×, 100×) gets the same space.
- **Dot size** uses a square root of the asteroid's size, so the biggest asteroids don't cover the rest.
- The chart redraws when the window is resized, so it always fits the screen.

### Past weeks and the browser database (IndexedDB)
IndexedDB is a NoSQL database built into every browser. It stores JavaScript objects by key, similar to a document database.

- Past weeks run Sunday to Saturday, so their dates never change. Each one gets a fixed key: its start date.
- The first time a week is needed, the page downloads it from NASA and saves a small summary record: `{ start, end, count, hazardous, closestLunar }`.
- On later visits, `loadTrends()` reads each week from the database first and only asks NASA for weeks it doesn't have. In testing, the first visit made 9 NASA requests and the second visit made 0.
- If NASA's request limit is reached partway through, the page shows the weeks it has and fills in the rest on a later visit.

### Size comparisons
`sizeComparison()` picks the biggest familiar object the asteroid is at least as long as, and says how many times longer it is, for example "About 2.2× the length of a blue whale."

## Files

| File | What it does |
|---|---|
| `index.html` | Page structure |
| `style.css` | Design: colors, layout, phone layout, loading animation |
| `app.js` | Loads NASA's data and draws the page |
| `config.example.js` | Template for your API key |
| `config.js` | Your real API key (you create this; it is not uploaded to GitHub) |
| `.gitignore` | Keeps `config.js` off GitHub |

## Running it

1. Copy `config.example.js` to a new file named `config.js`.
2. In `config.js`, replace `DEMO_KEY` with your key from https://api.nasa.gov.
3. Open `index.html` in a browser.

Without `config.js`, the page uses NASA's shared `DEMO_KEY`, which allows a limited number of requests per hour.

## Coming next

- Date picker to look up any week

## Data source

NASA NeoWs (Near Earth Object Web Service), https://api.nasa.gov

Built by Avi Tripathi.
