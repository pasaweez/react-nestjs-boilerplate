# Step 4 sources

Fetched 2026-12-20 for `docs/spec/SPEC.md`. Quotes are exact text taken from the page after the HTML tags were removed. Each API call was made once with `curl` and no key. Raw responses were kept only in `/tmp/zs-spec/`, and they are not committed. Sections 2 and 3 served the earlier weather spec and are kept as history: the decisions log cites them.

## 1. Spec format (prior art)

### 1.1 Cucumber, Gherkin Reference
- URL: https://cucumber.io/docs/gherkin/reference/ (fetched 2026-12-20)
- "Given steps are used to describe the initial context of the system - the scene of the scenario. It is typically something that happened in the past."
- "When steps are used to describe an event, or an action. This can be a person interacting with the system, or it can be an event triggered by another system."
- "Then steps are used to describe an expected outcome, or result. The step definition of a Then step should use an assertion to compare the actual outcome (what the system actually does) to the expected outcome"
- "An outcome should be on an observable output. That is, something that comes out of the system (report, user interface, message), and not a behaviour deeply buried inside the system"
- Used for: Given/When/Then acceptance tests, and the rule that each Then asserts an observable output.

### 1.2 GOV.UK Service Manual, Writing user stories
- URL: https://www.gov.uk/service-manual/agile-delivery/writing-user-stories (fetched 2026-12-20)
- "As a… [who is the user?] I need/want/expect to… [what does the user want to do?] So that… [why does the user want to do this?]"
- "Acceptance criteria are a list of outcomes that you use as a checklist to confirm that your service has done its job and is meeting that user need."
- "If you’re struggling to write the goal then you should reconsider why you think you need that feature."
- Used for: the story line of each feature. The goal test is also used to drop features.

### 1.3 Atlassian, User stories
- URL: https://www.atlassian.com/agile/project-management/user-stories (fetched 2026-12-20)
- "“As a [persona], I [want to], [so that].”"
- "Confirmation is the acceptance criteria that define when the story is complete."
- Used for: confirms the same story template as GOV.UK and ties acceptance criteria to "done".

### 1.4 Jeff Patton, The new user story backlog is a map
- URL: https://jpattonassociates.com/the-new-backlog/ (fetched 2026-12-20)
- "Those big things on the top are often the essential capabilities the system needs to have. I refer to them as the “backbone” of the software."
- "describe the smallest possible system you could build that would give you end to end functionality. This is what Alistair Cockburn refers to as the “ walking skeleton “. I always try to build this first."
- Used for: the 12 capabilities act as the backbone, and the feature set is kept to the smallest end-to-end slice that touches each one.

Pattern the sources share: a story names the actor, the action and the goal, and acceptance criteria confirm that the story is done. Gherkin adds a fixed Given/When/Then shape with an observable outcome. Where the sources differ: GOV.UK writes criteria as "it's done when…" lists, while Cucumber writes executable scenarios. SPEC.md uses Gherkin scenarios because the brief asks for tests with a named layer and a number.

## 2. External APIs (one keyless call each) (weather spec, superseded 2026-12-20)

### 2.1 Open-Meteo Forecast (weather spec, superseded 2026-12-20)
- Call: `GET https://api.open-meteo.com/v1/forecast?latitude=13.7563&longitude=100.5018&current=temperature_2m,relative_humidity_2m,precipitation,rain,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code&hourly=temperature_2m,precipitation_probability&forecast_days=1&timezone=Asia%2FBangkok`
- Result: HTTP 200, 1,440 B, 1.10 s.
- Shape (trimmed):
  ```json
  {"latitude":…, "longitude":…, "timezone":"Asia/Bangkok", "current_units":{"temperature_2m":"°C","relative_humidity_2m":"%","precipitation":"mm","wind_speed_10m":"km/h","wind_direction_10m":"°","weather_code":"wmo code"},
   "current":{"time":"2026-12-20T20:30","interval":900,"temperature_2m":29.4,"relative_humidity_2m":67,"precipitation":0.0,"rain":0.0,"wind_speed_10m":4.3,"wind_direction_10m":107,"wind_gusts_10m":8.6,"weather_code":1},
   "hourly":{…}}
  ```
- `interval: 900` means current data is 15-minute.
- Multi-location: `latitude=13.7563,13.8200&longitude=100.5018,100.5600` returned a JSON array of 2 objects. The coordinates come back snapped to the model grid, for example 13.7563 became 13.743409. How a multi-location call counts against the quota was not checked.
- Bad input: `latitude=200` returned HTTP 400 `{"error":true,"reason":"Latitude must be in range of -90 to 90°. Given: 200.0."}`.

### 2.2 Open-Meteo Air Quality (weather spec, superseded 2026-12-20)
- Call: `GET https://air-quality-api.open-meteo.com/v1/air-quality?latitude=13.7563&longitude=100.5018&current=pm2_5,pm10,ozone,nitrogen_dioxide,sulphur_dioxide,carbon_monoxide,us_aqi&timezone=Asia%2FBangkok`
- Result: HTTP 200, 566 B, 0.84 s.
- Shape: `{"current":{"time":"2026-12-20T20:00","interval":3600,"pm2_5":12.0,"pm10":12.3,"ozone":81.0,"nitrogen_dioxide":15.4,"sulphur_dioxide":8.1,"carbon_monoxide":1059.0,"us_aqi":93}, "current_units":{"pm2_5":"μg/m³", …, "us_aqi":"USAQI"}}`
- `interval: 3600` means this data is hourly, not 15-minute.

### 2.3 Open-Meteo terms and licence (weather spec, superseded 2026-12-20)
- Terms URL: https://open-meteo.com/en/terms (fetched 2026-12-20)
  - "Less than 10'000 API calls per day, 5'000 per hour and 600 per minute. You may only use the free API services for non-commercial purposes. You accept to the CC-BY 4.0 licence"
- Pricing FAQ URL: https://open-meteo.com/en/pricing (fetched 2026-12-20)
  - "Typically, one API call corresponds to one HTTP API request."
  - "Requests for data covering more than 10 weather variables or extending over a period of more than 2 weeks for a single location are considered multiple API calls. To calculate the number of API calls accurately, fractional counts are used."
- Licence URL: https://open-meteo.com/en/licence (fetched 2026-12-20)
  - "You must include a link next to any location Open-Meteo data are displayed, for example: <a href="https://open-meteo.com/">Weather data by Open-Meteo.com</a>"

### 2.4 Air4Thai (Pollution Control Department) (weather spec, superseded 2026-12-20)
- Call 1: `GET http://air4thai.pcd.go.th/services/getNewAQI_JSON.php` returned HTTP 301 with `Location: https://air4thai.pcd.go.th/services/getNewAQI_JSON.php` and an HTML body.
- Call 2: `GET https://air4thai.pcd.go.th/services/getNewAQI_JSON.php` returned HTTP 200, `Content-Type: application/json; charset=UTF-8`, 141,826 B, 0.24 s.
- Strict JSON parse (Python `json.loads`) succeeded on 2026-12-20. The earlier note that the feed "needs lenient parsing" was not reproduced on this call.
- Shape (trimmed, one station):
  ```json
  {"stations":[{"stationID":"02t","nameTH":"…","nameEN":"Bansomdejchaopraya Rajabhat University",
    "areaTH":"แขวงหิรัญรูจี เขตธนบุรี, กรุงเทพฯ","areaEN":"Hiran Ruchi, Khet Thon Buri, Bangkok",
    "stationType":"GROUND","lat":"13.732846","long":"100.487662","forecast":[],
    "AQILast":{"date":"2026-12-20","time":"20:00",
      "PM25":{"color_id":"3","aqi":"70","value":"30.0"},"PM10":{"color_id":"0","aqi":"-1","value":"-1"},
      "O3":{…},"CO":{…},"NO2":{…},"SO2":{…},"AQI":{"color_id":"3","aqi":"70","param":"PM25"}}}]}
  ```
- Counts from that one response (script output, 2026-12-20):
  - 182 stations. Types: GROUND 104, BKK 68, MOBILE 10.
  - Bangkok stations: 59 when `areaTH` contains "กรุงเทพ", and 79 when `areaEN` contains "Bangkok". The 20 extra are BKK-type park stations, for example `bkp114t` "สวนลุมพินี เขตปทุมวัน", whose `areaTH` leaves out the province.
  - Pollutants with a value (not `-1`) across the 59 `areaTH` stations: PM2.5 59, PM10 28, O3 1, CO 1, NO2 1, SO2 0.
  - Every value is a string: `lat` and `long` on all 182 stations, and every pollutant `value`. `-1` means missing.
  - The `forecast` array was empty on all 182 stations.
  - Timestamps: 160 stations at 20:00, 2 at 19:00 and 12 at 17:00. Some stations lag by 3 hours or more.
  - `areaEN` is free text. A `Khet <name>` pattern matched only 10 of the 59.
- Licence: none published. This is the same as the main session's finding in plan.md section 22.

### 2.5 RainViewer (weather spec, superseded 2026-12-20)
- Call: `GET https://api.rainviewer.com/public/weather-maps.json`, HTTP 200, 818 B, 0.68 s.
- Shape: `{"version":"2.0","host":"https://tilecache.rainviewer.com","radar":{"past":[13 frames {"time":1797774000,"path":"/v2/radar/ff58eecc4443"}],"nowcast":[…]},"satellite":{"infrared":[…]}}`
- API page: https://www.rainviewer.com/api.html (fetched 2026-12-20)
  - "This API is available for personal and educational use only."
  - "You must display credit such as "Weather data by RainViewer" with a link back to rainviewer.com somewhere visible in your app or website. Attribution is mandatory under the free terms of use"
  - "No registration or API key is required for the free tier."

## 3. Reference data (weather spec, superseded 2026-12-20)

### 3.1 Bangkok districts (weather spec, superseded 2026-12-20)
- URL: https://en.wikipedia.org/wiki/List_of_districts_of_Bangkok (wikitext section 0 through the MediaWiki API, fetched 2026-12-20)
- "Bangkok is subdivided into 50 districts (khet, เขต … ), which are further subdivided into 180 subdistricts"
- Not fetched here: centroid coordinates for each district. See 3.2.

### 3.2 District centroids (fetched 2026-12-20) (weather spec, superseded 2026-12-20)
Candidates and licences:
- OCHA HDX, "Thailand - Subnational Administrative Boundaries" (COD-AB). URL: https://data.humdata.org/dataset/cod-ab-tha. CKAN API field `license_title`: "Creative Commons Attribution for Intergovernmental Organisations (CC BY-IGO)". Source field: "Royal Thai Survey Department". Admin level 2 has 928 districts, of which 50 have `adm1_pcode` THA.001 (Bangkok). Fields: `adm2_name` (English), `adm2_name1` (Thai), `adm2_pcode`, polygons as MultiPolygon. Dataset reviewed 30 September 2026, boundaries valid from 2022-01-22.
  - HDX licence page, https://data.humdata.org/faqs/licenses: "Under the CC BY-IGO license, you are free to share (copy and redistribute the material in any medium or format) and or adapt (remix, transform, and build upon the material) for any purpose, even commercially. [...] The license terms are that you must give appropriate credit, provide a link to the license, and indicate if changes were made."
- OpenStreetMap through Overpass (query on the Bangkok area, `boundary=administrative`, `admin_level=6`, which returned 50 relations; Bangkok districts are level 6 in OSM, not 5). Licence ODbL 1.0, which has a share-alike term for a derived database. Used only for the cross-check.
- BMA open data (data.bangkok.go.th): not fetched. The HDX set already has an explicit licence and the same 50 names.
- English Wikipedia district articles: coordinates used only for the cross-check. Wikipedia text is CC BY-SA.

Pick: HDX COD-AB. Reason: CC BY-IGO allows copying and adapting for any purpose including commercial, with credit, a licence link and a note of changes. That fits an MIT repo plus an `ATTRIBUTION.md`. ODbL share-alike would put a licence condition on the committed derived list. The file carries centroids only, not polygons.

Method (script kept outside the data directory, run with `python3 -I`, no dependencies): planar area-weighted centroid per MultiPolygon with holes subtracted, longitude scaled by cos(13.75 deg); point-in-polygon test of each result; rounded to 5 decimals.

Counts and checks (script output):
- 50 districts, 50 unique ids. 0 centroids fell outside their polygon, so 0 representative-point fallbacks. All 50 rounded points are inside their polygons.
- Names: the 50 OSM English names and the 50 Thai names equal the HDX names. Against the Wikipedia list in 3.1, 49 match; HDX and OSM write "Vadhana" and Wikipedia writes "Watthana" (same Thai name วัฒนา). The data uses "Vadhana", id `vadhana`.
- HDX note on the dataset: "Currently the ADM2_TH (Thai language) name for administrative level 2 feature "Pom Prap Sattru Phai" [TH1008] is incorrect. The correct name is ป้อมปราบศัตรูพ่าย." The 2026-12-18 file already has ป้อมปราบศัตรูพ่าย, and it matches OSM.
- Spot checks, our centroid against English Wikipedia article coordinates (a point chosen by editors, often the district office or a landmark, not a geometric centre): Sathon 0.84 km, Chatuchak 0.63 km, Nong Chok 0.64 km, Bang Kapi 0.92 km, Lat Krabang 4.32 km, Bang Khun Thian 7.63 km. The two large gaps are long districts that reach the coast (Bang Khun Thian) or the east (Lat Krabang); the Wikipedia point is the built-up area. Against the OSM relation centre from Overpass (a bounding-box centre, only a rough second geometry): median 0.35 km over 50 districts, maximum 1.33 km (Nong Chok).
- Confidence: medium. Centroids differ from "where people live" in big districts. The result is only a point used to pick a station and a model grid cell.

Nearest Air4Thai Bangkok station (59 stations whose `areaTH` contains "กรุงเทพ", from one call to https://air4thai.pcd.go.th/services/getNewAQI_JSON.php on 2026-12-20), straight-line distance from each centroid:
- 49 of 50 districts have a station within 5 km. The one without is Bang Khun Thian (nearest `03t`, 5.08 km). Next farthest: Khlong Sam Wa 4.14 km (`bkp101t`), Bang Khen 3.81 km (`bkp98t`), Thawi Watthana 3.54 km (`bkp87t`). Median 1.38 km, minimum 0.12 km (Phra Khanong).
- The 50 districts use 48 distinct stations. This is a count of distance only; it does not check `observedAt` age (the 3 h rule in SPEC.md section 4).
- Per-district table: `spikes/district-data/data/nearest-station.tsv` (not committed).

Committed files: `packages/schemas/data/bangkok-districts.json`, `packages/schemas/data/ATTRIBUTION.md`. Moved together on 2026-12-20 to `spikes/weather-repo-seed/` (out of the active tree, kept for the later weather repo; CC BY-IGO needs the credit to travel with the JSON).

## 4. Repo sources used

- `docs/design/DESIGN.md` sections 5, 6, 10, 11, 13 (capabilities, flows, API boundary, threats, item 16).
- `docs/adr/0025`, `0030`, `0031`, `0032`, `0033` (outbox in the same transaction), `0035`, `0036`, `0039`.
- `docs/research/outbox-mongo.md` 3.3 SQLite claim row and line 104 (0 duplicates in 10 of 10 on `node:sqlite`), `two-services.md` 2.5 ("concurrent writers were not tested"; BullMQ "Custom Id cannot contain :"), for SPEC.md section 7.4.
- `docs/research/sec-hardening.md` 2.3, 3.2, 4.1, 4.5 (numbers for the security tests).
- `docs/research/two-services.md` 2.3, 2.5, 2.6 (route count, live push 500/500, event written twice on retry).
- `docs/research/outbox-mongo.md` 3.3 and `security.md` 3.2, as cited in DESIGN.md section 11.
- `docs/research/resilience.md` 3.6 (single-flight 1 call for 100 callers) and `http-client.md` (timeout 2 s, 4 attempts), as cited in DESIGN.md section 6.

## 5. Examples spec sources (2026-12-20)

### 5.1 Nager.Date terms (rejected)
- URL: https://nagerholidays.com/legal/termsofservice ("Last Updated: 2023-09-15", fetched 2026-12-20)
- "The Web API can be used for private or non-profit projects. For commercial purposes we require active sponsorship."
- "It is not allowed to use the holiday information to publish or operate your own holiday portal."
- API page (https://nagerholidays.com/api): "No Rate Limits Unlimited queries".
- Calls: `US/2027` 200, 3,036 B, 0.49 s; `TH/2027` 204.

### 5.2 OpenHolidays API (picked)
- `GET https://openholidaysapi.org/Countries`: 200, 6,055 B, 0.88 s, 36 countries, no TH.
- `GET https://openholidaysapi.org/PublicHolidays?countryIsoCode=DE&languageIsoCode=EN&validFrom=2027-01-01&validTo=2027-12-31`: 200, 5,955 B, 0.71 s, 20 entries, 9 with `nationwide: true`. First entry: `{"startDate": "2027-01-01", "endDate": "2027-01-01", "type": "Public", "name": [{"language": "EN", "text": "New Year's Day"}], "regionalScope": "Regional", "temporalScope": "FullDay", "nationwide": true}`.
- Same call with `countryIsoCode=TH`: 200, body `[]`.
- Licences (GitHub API, 2026-12-20): data repo `openpotato/openholidaysapi.data` ODbL-1.0, 73 stars, last push 2026-04-13, not archived; API code `openpotato/openholidaysapi` AGPL-3.0, 85 stars, last push 2025-12-11, not archived.
- No API terms page and no rate limit statement were found.

### 5.3 JSONPlaceholder
- `GET /todos/1` 200, 83 B; site text "Free for everyone, and it stays that way. No signup, no API key."; repo licence MIT.

### 5.4 worldtimeapi.org
- No response (curl status 000) on 2026-12-20.

### 5.5 GitHub REST API
- Unauthenticated `x-ratelimit-limit: 60`.

### 5.6 react-boilerplate `internals/scripts/clean.js`
- Quote in SPEC.md 3.2.

### 5.7 Linear docs, Triage
- URL: https://linear.app/docs/triage (fetched 2026-12-20)
- "Triage is an issue intake inbox for your team."

### 5.8 Monorepo naming
- Turborepo `examples/basic` package `@repo/ui`; create-t3-turbo `@acme/api`; Novu `apps/` (api, worker, ws, webhook); dotnet eShop `src/` (Catalog.API, Ordering.API, OrderProcessor, Webhooks.API); Plane `apps/` (api, live).

### 5.9 microservices.io, Transactional outbox
- URL: https://microservices.io/patterns/data/transactional-outbox.html (fetched 2026-12-20)
- "The solution is for the service that sends the message to first store the message in the database as part of the transaction that updates the business entities."

### 5.10 Open Database License (ODbL) 1.0, section 4.3
- URL: https://opendatacommons.org/licenses/odbl/1-0/ (fetched 2026-12-20)
- "However, if you Publicly Use a Produced Work, You must include a notice associated with the Produced Work reasonably calculated to make any Person that uses, views, accesses, interacts with, or is otherwise exposed to the Produced Work aware that Content was obtained from the Database, Derivative Database, or the Database as part of a Collective Database, and that it is available under this License."
- "Contains information from DATABASE NAME, which is made available here under the Open Database License (ODbL)."
