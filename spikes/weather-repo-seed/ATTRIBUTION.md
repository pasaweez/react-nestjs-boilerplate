# Attribution for bangkok-districts.json

`bangkok-districts.json` lists Bangkok's 50 districts (khet): `id`, `nameTh`, `nameEn`, `lat`, `lon`.

## Source

- Dataset: "Thailand - Subnational Administrative Boundaries" (COD-AB), admin level 2, features with `adm1_pcode` THA.001 (Bangkok).
- Publisher: OCHA Regional Office for Asia and the Pacific, on the Humanitarian Data Exchange. Original data: Royal Thai Survey Department, acquired by ICRC and made available to OCHA.
- URL: https://data.humdata.org/dataset/cod-ab-tha
- File used: `tha_admin_boundaries.geojson.zip`, `tha_admin2.geojson`, dataset version 01, updated 2026-12-18 on HDX.
- Fetched: 2026-12-20.

## Licence

Creative Commons Attribution 3.0 IGO (CC BY-IGO), https://creativecommons.org/licenses/by/3.0/igo/

HDX licence page (https://data.humdata.org/faqs/licenses, fetched 2026-12-20):
"Under the CC BY-IGO license, you are free to share (copy and redistribute the material in any medium or format) and or adapt (remix, transform, and build upon the material) for any purpose, even commercially. [...] The license terms are that you must give appropriate credit, provide a link to the license, and indicate if changes were made."

## Changes made

The boundary polygons are not redistributed. For each district, `lat` and `lon` are the area-weighted centroid of the polygon (planar, longitude scaled by cos 13.75 degrees), rounded to 5 decimals. Every centroid fell inside its polygon, so no representative-point fallback was used. `id` is the lower-case English name with hyphens. The names are copied from `adm2_name` and `adm2_name1`.

The English name of one district differs from the English Wikipedia list: this file has "Vadhana" (id `vadhana`), and Wikipedia writes "Watthana". The Thai name is the same.

## Credit line for the app footer

District data: OCHA / Royal Thai Survey Department, CC BY 3.0 IGO. Centroids computed from the boundaries.
