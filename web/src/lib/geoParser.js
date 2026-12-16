// ============================================================================
// AR CONTROL LOTES — PARSER NATIVO DE MAPAS KML / GEOJSON (CERO DEPENDENCIAS)
// ============================================================================

function decodeXmlEntities(str = '') {
  return String(str)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function parseKmlCoordinates(raw = '') {
  return String(raw)
    .trim()
    .split(/\s+/)
    .map(pair => {
      const parts = pair.split(',').map(Number);
      if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
        return { lng: parts[0], lat: parts[1] };
      }
      return null;
    })
    .filter(Boolean);
}

function extractLotHints(name = '', props = {}) {
  const full = String(name || props.name || props.lote || props.lot || '').trim();
  const blockMatch = full.match(/(?:MZA|MZ|MANZANA|BLOQUE)[\s\-_:]*([A-Z0-9]+)/i);
  const lotMatch = full.match(/(?:LOTE|LOT|LT|L)[\s\-_:]*(\d+[A-Z]?)/i) || full.match(/([0-9]+)$/);
  return {
    label: full || 'Parcela',
    block: String(props.block || props.manzana || blockMatch?.[1] || '').trim(),
    lotNumber: String(props.lot_number || props.lote || lotMatch?.[1] || '').trim(),
    areaM2: Number(props.area || props.area_m2 || props.superficie || 0) || null,
    status: props.status || props.estatus || null
  };
}

function parseKmlFeatures(kmlText = '') {
  const features = [];
  const placemarkRegex = /<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/gi;
  let match;
  let idx = 1;
  while ((match = placemarkRegex.exec(kmlText)) !== null) {
    const block = match[1];
    const nameMatch = block.match(/<name[^>]*>([\s\S]*?)<\/name>/i);
    const descMatch = block.match(/<description[^>]*>([\s\S]*?)<\/description>/i);
    const rawName = decodeXmlEntities((nameMatch?.[1] || `Lote ${idx}`).replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).trim();
    const rawDesc = decodeXmlEntities((descMatch?.[1] || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).trim();

    const props = { description: rawDesc };
    const simpleDataRegex = /<SimpleData\s+name=["']([^"']+)["'][^>]*>([\s\S]*?)<\/SimpleData>/gi;
    let sd;
    while ((sd = simpleDataRegex.exec(block)) !== null) {
      props[sd[1].toLowerCase()] = decodeXmlEntities(sd[2]).trim();
    }
    const extDataRegex = /<Data\s+name=["']([^"']+)["'][^>]*>[\s\S]*?<value[^>]*>([\s\S]*?)<\/value>[\s\S]*?<\/Data>/gi;
    let ed;
    while ((ed = extDataRegex.exec(block)) !== null) {
      props[ed[1].toLowerCase()] = decodeXmlEntities(ed[2]).trim();
    }

    const polyCoordsMatch = block.match(/<Polygon[\s\S]*?<coordinates[^>]*>([\s\S]*?)<\/coordinates>/i)
      || block.match(/<LinearRing[\s\S]*?<coordinates[^>]*>([\s\S]*?)<\/coordinates>/i)
      || block.match(/<coordinates[^>]*>([\s\S]*?)<\/coordinates>/i);
    const ring = parseKmlCoordinates(polyCoordsMatch?.[1] || '');
    if (ring.length >= 3) {
      const hints = extractLotHints(rawName, props);
      features.push({
        id: `GEO-${idx}`,
        ...hints,
        properties: props,
        geoPoints: ring
      });
      idx++;
    }
  }
  return features;
}

function parseGeoJsonFeatures(jsonText = '') {
  const parsed = typeof jsonText === 'string' ? JSON.parse(jsonText) : jsonText;
  const rawList = parsed?.type === 'FeatureCollection'
    ? (parsed.features || [])
    : parsed?.type === 'Feature'
      ? [parsed]
      : parsed?.geometry
        ? [{ type: 'Feature', geometry: parsed.geometry, properties: parsed.properties || {} }]
        : [];

  const features = [];
  rawList.forEach((feat, i) => {
    const geom = feat?.geometry;
    if (!geom) return;
    let rawRing = null;
    if (geom.type === 'Polygon' && Array.isArray(geom.coordinates?.[0])) {
      rawRing = geom.coordinates[0];
    } else if (geom.type === 'MultiPolygon' && Array.isArray(geom.coordinates?.[0]?.[0])) {
      rawRing = geom.coordinates[0][0];
    } else if (geom.type === 'Point' && Array.isArray(geom.coordinates) && geom.coordinates.length >= 2) {
      const [lng, lat] = geom.coordinates;
      const d = 0.00009;
      rawRing = [[lng - d, lat - d], [lng + d, lat - d], [lng + d, lat + d], [lng - d, lat + d]];
    }
    if (!rawRing || rawRing.length < 3) return;
    const geoPoints = rawRing
      .map(pt => (Array.isArray(pt) && pt.length >= 2 ? { lng: Number(pt[0]), lat: Number(pt[1]) } : null))
      .filter(p => p && Number.isFinite(p.lat) && Number.isFinite(p.lng));
    if (geoPoints.length < 3) return;
    const props = feat.properties || {};
    const hints = extractLotHints(props.name || props.label || props.title || `Parcela ${i + 1}`, props);
    features.push({
      id: String(feat.id || `GEO-${i + 1}`),
      ...hints,
      properties: props,
      geoPoints
    });
  });
  return features;
}

/**
 * Parsea KML o GeoJSON y proyecta todos los polígonos en coordenadas SVG [40..1020, 75..645]
 * preservando proporciones geográficas y calculando centroides GPS.
 */
export function parseGeoFileToPolygons(rawText = '', fileName = 'mapa.geojson') {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) return { format: 'unknown', polygons: [], bounds: null };

  const isKml = fileName.toLowerCase().endsWith('.kml') || /<\s*kml[\s>]|<Placemark/i.test(trimmed);
  const features = isKml ? parseKmlFeatures(trimmed) : parseGeoJsonFeatures(trimmed);

  if (features.length === 0) {
    return { format: isKml ? 'kml' : 'geojson', polygons: [], bounds: null };
  }

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;

  features.forEach(f => {
    f.geoPoints.forEach(p => {
      if (p.lat < minLat) minLat = p.lat;
      if (p.lat > maxLat) maxLat = p.lat;
      if (p.lng < minLng) minLng = p.lng;
      if (p.lng > maxLng) maxLng = p.lng;
    });
  });

  const spanLng = Math.max(0.00001, maxLng - minLng);
  const spanLat = Math.max(0.00001, maxLat - minLat);
  const viewW = 940;
  const viewH = 540;
  const padX = 60;
  const padY = 85;
  const scale = Math.min(viewW / spanLng, viewH / spanLat);
  const offsetX = padX + (viewW - spanLng * scale) / 2;
  const offsetY = padY + (viewH - spanLat * scale) / 2;

  const polygons = features.map(f => {
    const svgPoints = f.geoPoints.map(p => ({
      x: Number((offsetX + (p.lng - minLng) * scale).toFixed(1)),
      y: Number((offsetY + (maxLat - p.lat) * scale).toFixed(1))
    }));
    const cx = svgPoints.reduce((s, p) => s + p.x, 0) / svgPoints.length;
    const cy = svgPoints.reduce((s, p) => s + p.y, 0) / svgPoints.length;
    const gpsLat = Number((f.geoPoints.reduce((s, p) => s + p.lat, 0) / f.geoPoints.length).toFixed(6));
    const gpsLng = Number((f.geoPoints.reduce((s, p) => s + p.lng, 0) / f.geoPoints.length).toFixed(6));
    return {
      ...f,
      svgPoints,
      pointsAttr: svgPoints.map(p => `${p.x},${p.y}`).join(' '),
      centroid: { x: Number(cx.toFixed(1)), y: Number(cy.toFixed(1)) },
      gpsCenter: { lat: gpsLat, lng: gpsLng }
    };
  });

  return {
    format: isKml ? 'kml' : 'geojson',
    polygons,
    bounds: {
      minLat,
      maxLat,
      minLng,
      maxLng,
      centerLat: Number(((minLat + maxLat) / 2).toFixed(6)),
      centerLng: Number(((minLng + maxLng) / 2).toFixed(6))
    }
  };
}
