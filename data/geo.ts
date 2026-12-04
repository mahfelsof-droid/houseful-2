/**
 * Coordinates for the map, from OpenStreetMap via Nominatim (geocoded once, 26 Nov 2026;
 * data © OpenStreetMap contributors, ODbL). No house numbers are ever geocoded:
 *  - "street": the centre point OpenStreetMap gives for the street — the flat is somewhere on it.
 *  - "area":   only a postcode or neighbourhood is known (or the household is fictional);
 *              shown on the map as an approximate circle, never a pin.
 * Spaces sharing one area centre get a small fixed offset so their markers don't stack.
 */
export interface GeoPoint {
  lat: number;
  lng: number;
  precision: "street" | "area";
  basis: string; // what the point represents, shown to users
}

export const LANDMARKS = {
  hsg: { lat: 47.43, lng: 9.37222, name: "University of St.Gallen (HSG)", short: "HSG campus" },
  station: { lat: 47.42325, lng: 9.36981, name: "St.Gallen main station (HB)", short: "Main station" },
} as const;

const street = (lat: number, lng: number, name: string): GeoPoint => ({ lat, lng, precision: "street", basis: `Centre of ${name} (street only, no house number)` });
const area = (lat: number, lng: number, basis: string): GeoPoint => ({ lat, lng, precision: "area", basis });

export const SPACE_GEO: Record<string, GeoPoint> = {
  // sourced listings with a published street
  "vadian-corner": street(47.42285, 9.37288, "Vadianstrasse"),
  "bahnhof-balcony": street(47.4253, 9.37284, "Hintere Bahnhofstrasse"),
  "gallus-old-town": street(47.42325, 9.376, "Gallusstrasse"),
  "konkordia-second-floor": street(47.42626, 9.38486, "Konkordiastrasse"),
  "wildegg-balcony": street(47.42376, 9.38386, "Wildeggstrasse"),
  "schreiner-summer": street(47.42198, 9.37332, "Schreinerstrasse"),
  "zwingli-furnished": street(47.42482, 9.36693, "Zwinglistrasse"),
  "harfenberg-four": street(47.42322, 9.38006, "Harfenbergstrasse"),
  // only postcode / neighbourhood known
  "east-three": area(47.43945, 9.39006, "Postcode 9008 area (exact location not published)"),
  "east-maisonette": area(47.4379, 9.3935, "Postcode 9008 area (exact location not published)"),
  "north-spring-sublet": area(47.4391, 9.37736, "Postcode 9010 area (exact location not published)"),
  "centre-open-ended": area(47.42399, 9.37428, "Postcode 9000, central St.Gallen (exact location not published)"),
  "innenstadt-three": area(47.4255, 9.3775, "City centre (exact location not published)"),
  "rosenberg-view": area(47.4282, 9.3692, "Rosenberg hill (exact location not published)"),
  // fictional households: approximate areas only
  "rosenberg-five": area(47.4288, 9.3742, "Rosenberg, below the campus (fictional household)"),
  "noahs-semester-sublet": area(47.4362, 9.3889, "St.Gallen East (fictional household)"),
};
