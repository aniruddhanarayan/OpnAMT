// KML color format is aabbggrr (alpha, blue, green, red)
const COLOR_MAP: Record<string, string> = {
  red: "ff0000ff",
  blue: "ffff0000",
  green: "ff00ff00",
  yellow: "ff00ffff",
  orange: "ff00a5ff",
  purple: "ffff00ff",
  white: "ffffffff",
  black: "ff000000",
  cyan: "ffffff00",
  pink: "ffcbc0ff",
};

export function colorToKml(color: string): string {
  const lower = color.toLowerCase();
  if (COLOR_MAP[lower]) {
    return COLOR_MAP[lower];
  }
  // If hex color provided (e.g., #ff0000), convert to KML format
  if (color.startsWith("#") && color.length === 7) {
    const r = color.slice(1, 3);
    const g = color.slice(3, 5);
    const b = color.slice(5, 7);
    return `ff${b}${g}${r}`;
  }
  return COLOR_MAP.red; // default
}

export interface KmlMarker {
  id: string;
  name: string;
  description?: string;
  lat: number;
  lng: number;
  color: string;
  icon?: string;
}

export interface KmlPolygon {
  id: string;
  name: string;
  description?: string;
  coordinates: Array<{ lat: number; lng: number }>;
  fillColor: string;
  strokeColor: string;
  fillOpacity?: number;
}

export interface KmlRoute {
  id: string;
  name: string;
  description?: string;
  waypoints: Array<{ lat: number; lng: number; name?: string }>;
  color: string;
  width?: number;
  dashed?: boolean;
}

export interface KmlData {
  name: string;
  description?: string;
  markers: KmlMarker[];
  polygons: KmlPolygon[];
  routes: KmlRoute[];
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function generateMarkerKml(marker: KmlMarker): string {
  const iconUrl = marker.icon || "http://maps.google.com/mapfiles/kml/paddle/red-circle.png";
  return `
    <Placemark id="${escapeXml(marker.id)}">
      <name>${escapeXml(marker.name)}</name>
      ${marker.description ? `<description>${escapeXml(marker.description)}</description>` : ""}
      <Style>
        <IconStyle>
          <color>${colorToKml(marker.color)}</color>
          <Icon><href>${iconUrl}</href></Icon>
        </IconStyle>
      </Style>
      <Point>
        <coordinates>${marker.lng},${marker.lat},0</coordinates>
      </Point>
    </Placemark>`;
}

function generatePolygonKml(polygon: KmlPolygon): string {
  const coords = polygon.coordinates
    .map((c) => `${c.lng},${c.lat},0`)
    .join(" ");
  // Close the polygon
  const firstCoord = polygon.coordinates[0];
  const closedCoords = coords + ` ${firstCoord.lng},${firstCoord.lat},0`;

  const fillOpacity = polygon.fillOpacity ?? 0.4;
  const fillAlpha = Math.round(fillOpacity * 255).toString(16).padStart(2, "0");
  const fillColor = fillAlpha + colorToKml(polygon.fillColor).slice(2);

  return `
    <Placemark id="${escapeXml(polygon.id)}">
      <name>${escapeXml(polygon.name)}</name>
      ${polygon.description ? `<description>${escapeXml(polygon.description)}</description>` : ""}
      <Style>
        <LineStyle>
          <color>${colorToKml(polygon.strokeColor)}</color>
          <width>2</width>
        </LineStyle>
        <PolyStyle>
          <color>${fillColor}</color>
        </PolyStyle>
      </Style>
      <Polygon>
        <outerBoundaryIs>
          <LinearRing>
            <coordinates>${closedCoords}</coordinates>
          </LinearRing>
        </outerBoundaryIs>
      </Polygon>
    </Placemark>`;
}

function generateRouteKml(route: KmlRoute): string {
  const coords = route.waypoints
    .map((w) => `${w.lng},${w.lat},0`)
    .join(" ");

  const width = route.width ?? 3;

  return `
    <Placemark id="${escapeXml(route.id)}">
      <name>${escapeXml(route.name)}</name>
      ${route.description ? `<description>${escapeXml(route.description)}</description>` : ""}
      <Style>
        <LineStyle>
          <color>${colorToKml(route.color)}</color>
          <width>${width}</width>
        </LineStyle>
      </Style>
      <LineString>
        <tessellate>1</tessellate>
        <coordinates>${coords}</coordinates>
      </LineString>
    </Placemark>`;
}

export function generateKml(data: KmlData): string {
  const markers = data.markers.map(generateMarkerKml).join("\n");
  const polygons = data.polygons.map(generatePolygonKml).join("\n");
  const routes = data.routes.map(generateRouteKml).join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${escapeXml(data.name)}</name>
    ${data.description ? `<description>${escapeXml(data.description)}</description>` : ""}

    <Folder>
      <name>Markers</name>
      ${markers}
    </Folder>

    <Folder>
      <name>Zones</name>
      ${polygons}
    </Folder>

    <Folder>
      <name>Routes</name>
      ${routes}
    </Folder>
  </Document>
</kml>`;
}
