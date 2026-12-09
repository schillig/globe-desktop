/**
 * @file kml_kmz_engine.js
 * @module KmlKmzEngine
 * @description
 * Client-side KML & KMZ file reader for Globes REV 14.00.
 * Pure-JS ZIP extractor (Stored + Deflate-raw via DecompressionStream) for KMZ,
 * full XML KML parser (Placemarks, Points, LineStrings, Polygons, MultiGeometry,
 * Style/StyleMap colors, sanitized description & ExtendedData), 3D Three.js globe
 * rendering on globeGroup, 2D canvas labels with solid-body Earth occlusion,
 * hover tooltips, and click-to-inspect cards.
 */

function escHtml(v) {
  return String(v == null ? "" : v)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function sanitizeKmlDescription(htmlStr) {
  let s = String(htmlStr || "");
  s = s.replace(/<script[\s\S]*?<\/script>/gi, "");
  s = s.replace(/<iframe[\s\S]*?<\/iframe>/gi, "");
  s = s.replace(/<object[\s\S]*?<\/object>/gi, "");
  s = s.replace(/on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "");
  s = s.replace(/javascript\s*:/gi, "");
  return s.trim();
}

export function kmlColorToHex(kmlColor) {
  const c = String(kmlColor || "").trim().replace(/^#/, "");
  if (!/^[0-9a-fA-F]{8}$/.test(c)) {
    return { hex: "#22d3ee", alpha: 0.85, rgba: "rgba(34,211,238,0.85)" };
  }
  const aa = parseInt(c.slice(0, 2), 16) / 255;
  const bb = c.slice(2, 4);
  const gg = c.slice(4, 6);
  const rr = c.slice(6, 8);
  const hex = `#${rr}${gg}${bb}`.toLowerCase();
  const r = parseInt(rr, 16);
  const g = parseInt(gg, 16);
  const b = parseInt(bb, 16);
  return {
    hex,
    alpha: Number(aa.toFixed(3)),
    rgba: `rgba(${r},${g},${b},${aa.toFixed(3)})`
  };
}

function parseCoordinatesString(coordText) {
  const out = [];
  const tokens = String(coordText || "").trim().split(/\s+/);
  for (const tok of tokens) {
    if (!tok) continue;
    const parts = tok.split(",");
    if (parts.length < 2) continue;
    const lon = Number(parts[0]);
    const lat = Number(parts[1]);
    const alt = parts.length >= 3 ? Number(parts[2]) || 0 : 0;
    if (Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180) {
      out.push([lat, lon, alt]);
    }
  }
  return out;
}

function childElementsByLocalName(parent, localName) {
  const res = [];
  if (!parent || !parent.children) return res;
  for (const ch of parent.children) {
    const ln = (ch.localName || ch.nodeName || "").split(":").pop();
    if (ln === localName) res.push(ch);
  }
  return res;
}

function firstChildText(parent, localName) {
  const list = childElementsByLocalName(parent, localName);
  return list.length ? String(list[0].textContent || "").trim() : "";
}

function parseStyleElement(styleEl) {
  const lineStyleEl = childElementsByLocalName(styleEl, "LineStyle")[0];
  const polyStyleEl = childElementsByLocalName(styleEl, "PolyStyle")[0];
  const iconStyleEl = childElementsByLocalName(styleEl, "IconStyle")[0];

  const lineColorRaw = lineStyleEl ? firstChildText(lineStyleEl, "color") : "";
  const polyColorRaw = polyStyleEl ? firstChildText(polyStyleEl, "color") : "";
  const iconColorRaw = iconStyleEl ? firstChildText(iconStyleEl, "color") : "";

  const lineC = kmlColorToHex(lineColorRaw || "ffeed322");
  const polyC = kmlColorToHex(polyColorRaw || "66ee9922");
  const iconC = kmlColorToHex(iconColorRaw || lineColorRaw || "ff6efacc");

  return {
    lineHex: lineC.hex,
    lineAlpha: Math.max(0.25, lineC.alpha),
    lineWidth: Math.max(1, Math.min(6, Number(lineStyleEl ? firstChildText(lineStyleEl, "width") : 2) || 2)),
    polyHex: polyC.hex,
    polyAlpha: Math.max(0.12, Math.min(0.85, polyC.alpha)),
    polyFill: polyStyleEl ? firstChildText(polyStyleEl, "fill") !== "0" : true,
    polyOutline: polyStyleEl ? firstChildText(polyStyleEl, "outline") !== "0" : true,
    iconHex: iconC.hex
  };
}

function extractGeometries(node) {
  const points = [];
  const lines = [];
  const polygons = [];

  function walkGeom(el) {
    if (!el) return;
    const ln = (el.localName || el.nodeName || "").split(":").pop();
    if (ln === "Point") {
      const coords = parseCoordinatesString(firstChildText(el, "coordinates"));
      if (coords.length) points.push(coords[0]);
    } else if (ln === "LineString") {
      const coords = parseCoordinatesString(firstChildText(el, "coordinates"));
      if (coords.length >= 2) lines.push(coords);
    } else if (ln === "Polygon") {
      const outerEl = childElementsByLocalName(el, "outerBoundaryIs")[0];
      const outerRingEl = outerEl ? childElementsByLocalName(outerEl, "LinearRing")[0] : null;
      const outer = outerRingEl ? parseCoordinatesString(firstChildText(outerRingEl, "coordinates")) : [];
      if (outer.length >= 3) {
        const holes = [];
        for (const innerEl of childElementsByLocalName(el, "innerBoundaryIs")) {
          const ringEl = childElementsByLocalName(innerEl, "LinearRing")[0];
          const hole = ringEl ? parseCoordinatesString(firstChildText(ringEl, "coordinates")) : [];
          if (hole.length >= 3) holes.push(hole);
        }
        polygons.push({ outer, holes });
      }
    } else if (ln === "MultiGeometry" || ln === "Track") {
      if (ln === "Track") {
        const trackPts = [];
        for (const ch of el.children || []) {
          const cln = (ch.localName || ch.nodeName || "").split(":").pop();
          if (cln === "coord") {
            const p = String(ch.textContent || "").trim().split(/\s+/).map(Number);
            if (p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])) {
              trackPts.push([p[1], p[0], Number(p[2]) || 0]);
            }
          }
        }
        if (trackPts.length >= 2) lines.push(trackPts);
      } else {
        for (const ch of el.children || []) walkGeom(ch);
      }
    }
  }

  for (const ch of node.children || []) {
    const ln = (ch.localName || ch.nodeName || "").split(":").pop();
    if (ln === "Point" || ln === "LineString" || ln === "Polygon" || ln === "MultiGeometry" || ln === "Track") {
      walkGeom(ch);
    }
  }
  return { points, lines, polygons };
}

function extractExtendedData(pmEl) {
  const rows = [];
  const extEl = childElementsByLocalName(pmEl, "ExtendedData")[0];
  if (!extEl) return rows;
  for (const d of childElementsByLocalName(extEl, "Data")) {
    const k = d.getAttribute("name") || "Field";
    const v = firstChildText(d, "value");
    if (k && v) rows.push({ key: k, value: v });
  }
  for (const sd of childElementsByLocalName(extEl, "SchemaData")) {
    for (const s of childElementsByLocalName(sd, "SimpleData")) {
      const k = s.getAttribute("name") || "Attr";
      const v = String(s.textContent || "").trim();
      if (k && v) rows.push({ key: k, value: v });
    }
  }
  return rows.slice(0, 20);
}

export function parseKmlText(kmlText, fileName = "layer.kml", ParserClass = (typeof DOMParser !== "undefined" ? DOMParser : null)) {
  if (!ParserClass) throw new Error("DOMParser unavailable");
  const parser = new ParserClass();
  const doc = parser.parseFromString(String(kmlText || ""), "text/xml");
  const errNode = doc.querySelector("parsererror");
  if (errNode) {
    throw new Error("Invalid KML XML structure");
  }

  const styles = new Map();
  const styleMaps = new Map();

  const walkStyles = (el) => {
    const ln = (el.localName || el.nodeName || "").split(":").pop();
    if (ln === "Style") {
      const id = el.getAttribute("id");
      if (id) styles.set(`#${id}`, parseStyleElement(el));
    } else if (ln === "StyleMap") {
      const id = el.getAttribute("id");
      if (id) {
        for (const pair of childElementsByLocalName(el, "Pair")) {
          if (firstChildText(pair, "key") === "normal") {
            const su = firstChildText(pair, "styleUrl");
            if (su) styleMaps.set(`#${id}`, su);
          }
        }
      }
    }
    for (const ch of el.children || []) walkStyles(ch);
  };
  walkStyles(doc.documentElement);

  const features = [];
  let minLat = 90, maxLat = -90, minLon = 180, maxLon = -180;
  const includePt = (pt) => {
    if (!pt) return;
    if (pt[0] < minLat) minLat = pt[0];
    if (pt[0] > maxLat) maxLat = pt[0];
    if (pt[1] < minLon) minLon = pt[1];
    if (pt[1] > maxLon) maxLon = pt[1];
  };

  const walkPlacemarks = (el, folderPath = []) => {
    const ln = (el.localName || el.nodeName || "").split(":").pop();
    if (ln === "Folder" || ln === "Document") {
      const folderName = firstChildText(el, "name");
      const nextPath = folderName && ln === "Folder" ? [...folderPath, folderName] : folderPath;
      for (const ch of el.children || []) walkPlacemarks(ch, nextPath);
      return;
    }
    if (ln === "Placemark") {
      const name = firstChildText(el, "name") || `Placemark ${features.length + 1}`;
      const descriptionHtml = sanitizeKmlDescription(firstChildText(el, "description"));
      const styleUrl = firstChildText(el, "styleUrl");
      const resolvedUrl = styleMaps.get(styleUrl) || styleUrl;
      const inlineStyleEl = childElementsByLocalName(el, "Style")[0];
      const style = inlineStyleEl
        ? parseStyleElement(inlineStyleEl)
        : (styles.get(resolvedUrl) || {
            lineHex: "#38bdf8",
            lineAlpha: 0.9,
            lineWidth: 2,
            polyHex: "#10b981",
            polyAlpha: 0.32,
            polyFill: true,
            polyOutline: true,
            iconHex: "#fde047"
          });
      const geom = extractGeometries(el);
      const extData = extractExtendedData(el);

      const allPts = [];
      for (const p of geom.points) { allPts.push(p); includePt(p); }
      for (const line of geom.lines) { for (const p of line) { allPts.push(p); includePt(p); } }
      for (const poly of geom.polygons) { for (const p of poly.outer) { allPts.push(p); includePt(p); } }

      if (!allPts.length) return;
      let sumLat = 0, sumLon = 0;
      for (const p of allPts) { sumLat += p[0]; sumLon += p[1]; }
      features.push({
        id: `kml_${features.length + 1}`,
        name,
        folderPath: folderPath.join(" / "),
        descriptionHtml,
        extData,
        style,
        points: geom.points,
        lines: geom.lines,
        polygons: geom.polygons,
        lat: Number((sumLat / allPts.length).toFixed(5)),
        lon: Number((sumLon / allPts.length).toFixed(5))
      });
      return;
    }
    for (const ch of el.children || []) walkPlacemarks(ch, folderPath);
  };

  walkPlacemarks(doc.documentElement, []);

  const docName = firstChildText(childElementsByLocalName(doc.documentElement, "Document")[0], "name") || fileName;
  const centerLat = minLat <= maxLat ? (minLat + maxLat) * 0.5 : 0;
  const centerLon = minLon <= maxLon ? (minLon + maxLon) * 0.5 : 0;
  const spanDeg = Math.max(Math.abs(maxLat - minLat), Math.abs(maxLon - minLon), 0.05);

  return {
    fileName,
    docName,
    features,
    bounds: { minLat, maxLat, minLon, maxLon, centerLat, centerLon, spanDeg }
  };
}

export async function parseKmzBuffer(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Locate ZIP End of Central Directory (signature 0x06054b50)
  let eocdOffset = -1;
  const minScan = Math.max(0, bytes.length - 65560);
  for (let i = bytes.length - 22; i >= minScan; i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset < 0) throw new Error("KMZ archive End-of-Central-Directory record not found");

  const cdOffset = view.getUint32(eocdOffset + 16, true);
  const cdEntries = view.getUint16(eocdOffset + 10, true);

  let pos = cdOffset;
  const kmlFiles = [];
  const decoder = new TextDecoder("utf-8");

  for (let idx = 0; idx < cdEntries && pos + 46 <= bytes.length; idx++) {
    if (view.getUint32(pos, true) !== 0x02014b50) break;
    const method = view.getUint16(pos + 10, true);
    const compSize = view.getUint32(pos + 20, true);
    const fnameLen = view.getUint16(pos + 28, true);
    const extraLen = view.getUint16(pos + 30, true);
    const commentLen = view.getUint16(pos + 32, true);
    const localHeaderOff = view.getUint32(pos + 42, true);

    const entryName = decoder.decode(bytes.subarray(pos + 46, pos + 46 + fnameLen));
    pos += 46 + fnameLen + extraLen + commentLen;

    if (!entryName.toLowerCase().endsWith(".kml")) continue;
    if (localHeaderOff + 30 > bytes.length || view.getUint32(localHeaderOff, true) !== 0x04034b50) continue;

    const lhFnameLen = view.getUint16(localHeaderOff + 26, true);
    const lhExtraLen = view.getUint16(localHeaderOff + 28, true);
    const dataStart = localHeaderOff + 30 + lhFnameLen + lhExtraLen;
    const compressed = bytes.subarray(dataStart, dataStart + compSize);

    let kmlText = "";
    if (method === 0) {
      kmlText = decoder.decode(compressed);
    } else if (method === 8) {
      if (typeof DecompressionStream === "undefined") {
        throw new Error("DecompressionStream('deflate-raw') not available in this runtime");
      }
      const ds = new DecompressionStream("deflate-raw");
      const writer = ds.writable.getWriter();
      writer.write(compressed);
      writer.close();
      const outBuf = await new Response(ds.readable).arrayBuffer();
      kmlText = decoder.decode(new Uint8Array(outBuf));
    } else {
      continue;
    }

    if (kmlText.trim()) kmlFiles.push({ entryName, kmlText });
  }

  if (!kmlFiles.length) throw new Error("No .kml document found inside KMZ archive");
  // Prefer doc.kml if present, otherwise combine first KML
  kmlFiles.sort((a, b) => (a.entryName.toLowerCase() === "doc.kml" ? -1 : b.entryName.toLowerCase() === "doc.kml" ? 1 : 0));
  return kmlFiles;
}

// Runtime layer management inside Globes 3D scene
const kmlRuntime = {
  layers: [],
  hitTargets: [],
  deps: {},
  group: null
};

function clearGroupChildren(grp) {
  if (!grp) return;
  while (grp.children.length > 0) {
    const ch = grp.children[0];
    grp.remove(ch);
    if (ch.geometry) ch.geometry.dispose();
    if (ch.material) {
      if (Array.isArray(ch.material)) ch.material.forEach((m) => m.dispose());
      else ch.material.dispose();
    }
  }
}

function buildSubdividedArcPoints(pts, radius, THREE, latLonToVector3) {
  const vecs = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    vecs.push(latLonToVector3(a[0], a[1], radius));
    if (i < pts.length - 1) {
      const b = pts[i + 1];
      const distDeg = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (distDeg > 0.35) {
        const steps = Math.min(48, Math.ceil(distDeg / 0.35));
        for (let s = 1; s < steps; s++) {
          const t = s / steps;
          vecs.push(latLonToVector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, radius));
        }
      }
    }
  }
  return vecs;
}

function rebuildKml3DGeometry() {
  const { THREE, globeGroup, R_BASE_GLOBE, latLonToVector3 } = kmlRuntime.deps;
  if (!THREE || !globeGroup || !latLonToVector3) return;
  if (!kmlRuntime.group) {
    kmlRuntime.group = new THREE.Group();
    kmlRuntime.group.name = "kml_kmz_layers_group";
    globeGroup.add(kmlRuntime.group);
  }
  clearGroupChildren(kmlRuntime.group);

  const pointVerts = [];
  const pointColors = [];
  const colorTmp = new THREE.Color();

  for (const layer of kmlRuntime.layers) {
    if (!layer.visible) continue;
    for (const f of layer.features) {
      // 1. Points anchored strictly to R_BASE_GLOBE
      colorTmp.set(f.style.iconHex || "#fde047");
      for (const p of f.points) {
        const v = latLonToVector3(p[0], p[1], R_BASE_GLOBE);
        pointVerts.push(v.x, v.y, v.z);
        pointColors.push(colorTmp.r, colorTmp.g, colorTmp.b);
      }

      // 2. Lines anchored strictly to R_BASE_GLOBE
      for (const line of f.lines) {
        const vecs = buildSubdividedArcPoints(line, R_BASE_GLOBE, THREE, latLonToVector3);
        if (vecs.length >= 2) {
          const geom = new THREE.BufferGeometry().setFromPoints(vecs);
          const mat = new THREE.LineBasicMaterial({
            color: new THREE.Color(f.style.lineHex || "#38bdf8"),
            transparent: true,
            opacity: f.style.lineAlpha || 0.9,
            depthTest: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -3,
            polygonOffsetUnits: -3
          });
          const lineMesh = new THREE.Line(geom, mat);
          lineMesh.renderOrder = 33;
          kmlRuntime.group.add(lineMesh);
        }
      }

      // 3. Polygons (outline + spherical tangent-plane triangulated fill) anchored strictly to R_BASE_GLOBE
      for (const poly of f.polygons) {
        if (f.style.polyOutline && poly.outer.length >= 3) {
          const closedOuter = [...poly.outer, poly.outer[0]];
          const vecs = buildSubdividedArcPoints(closedOuter, R_BASE_GLOBE, THREE, latLonToVector3);
          const geom = new THREE.BufferGeometry().setFromPoints(vecs);
          const mat = new THREE.LineBasicMaterial({
            color: new THREE.Color(f.style.lineHex || f.style.polyHex || "#10b981"),
            transparent: true,
            opacity: f.style.lineAlpha || 0.9,
            depthTest: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -3,
            polygonOffsetUnits: -3
          });
          const outlineMesh = new THREE.Line(geom, mat);
          outlineMesh.renderOrder = 33;
          kmlRuntime.group.add(outlineMesh);
        }

        if (f.style.polyFill && poly.outer.length >= 3 && poly.outer.length <= 2500) {
          try {
            const cLat = f.lat;
            const cLon = f.lon;
            const cosLat = Math.max(0.15, Math.cos((cLat * Math.PI) / 180));
            const contour2d = poly.outer.map((pt) => new THREE.Vector2((pt[1] - cLon) * cosLat, pt[0] - cLat));
            const holes2d = (poly.holes || []).map((h) => h.map((pt) => new THREE.Vector2((pt[1] - cLon) * cosLat, pt[0] - cLat)));
            const tris = THREE.ShapeUtils.triangulateShape(contour2d, holes2d);
            if (tris.length > 0) {
              const all2dPts = [...poly.outer, ...(poly.holes || []).flat()];
              const flatPos = [];
              for (const tri of tris) {
                for (const idx of tri) {
                  const pt = all2dPts[idx];
                  if (!pt) continue;
                  const v = latLonToVector3(pt[0], pt[1], R_BASE_GLOBE);
                  flatPos.push(v.x, v.y, v.z);
                }
              }
              if (flatPos.length >= 9) {
                const meshGeom = new THREE.BufferGeometry();
                meshGeom.setAttribute("position", new THREE.Float32BufferAttribute(flatPos, 3));
                const meshMat = new THREE.MeshBasicMaterial({
                  color: new THREE.Color(f.style.polyHex || "#10b981"),
                  transparent: true,
                  opacity: Math.max(0.15, Math.min(0.65, f.style.polyAlpha || 0.3)),
                  side: THREE.DoubleSide,
                  depthTest: true,
                  depthWrite: false,
                  polygonOffset: true,
                  polygonOffsetFactor: -2,
                  polygonOffsetUnits: -2
                });
                const fillMesh = new THREE.Mesh(meshGeom, meshMat);
                fillMesh.renderOrder = 32;
                kmlRuntime.group.add(fillMesh);
              }
            }
          } catch (_e) {}
        }
      }
    }
  }

  if (pointVerts.length >= 3) {
    const pGeom = new THREE.BufferGeometry();
    pGeom.setAttribute("position", new THREE.Float32BufferAttribute(pointVerts, 3));
    pGeom.setAttribute("color", new THREE.Float32BufferAttribute(pointColors, 3));
    const pMat = new THREE.PointsMaterial({
      size: 6.5,
      sizeAttenuation: false,
      vertexColors: true,
      transparent: true,
      opacity: 0.96,
      depthTest: true,
      depthWrite: false
    });
    const ptsMesh = new THREE.Points(pGeom, pMat);
    ptsMesh.renderOrder = 34;
    kmlRuntime.group.add(ptsMesh);
  }
}

function renderKmlLayersUi() {
  const listEl = document.getElementById("kml-layers-list");
  const countEl = document.getElementById("kml-count-label");
  const totalFeat = kmlRuntime.layers.reduce((acc, l) => acc + l.features.length, 0);
  if (countEl) countEl.textContent = `${kmlRuntime.layers.length} files • ${totalFeat} items`;
  if (!listEl) return;

  if (!kmlRuntime.layers.length) {
    listEl.innerHTML = "";
    return;
  }

  listEl.innerHTML = kmlRuntime.layers.map((l) => `
    <div class="rev14-row-item" data-kml-id="${escHtml(l.id)}">
      <button type="button" class="zoom-btn-mini kml-btn-vis" title="Toggle Layer Visibility" style="width:22px; height:18px; font-size:10px; color:${l.visible ? "#4ade80" : "#64748b"};">${l.visible ? "👁" : "∅"}</button>
      <button type="button" class="kml-btn-fly" title="Fly to ${escHtml(l.docName)}" style="flex:1; min-width:0; text-align:left; background:transparent; border:none; color:#f8fafc; font-size:9.6px; font-weight:700; cursor:pointer; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; padding:0 3px;">
        ${escHtml(l.docName)} <span style="color:#a7f3d0; font-weight:400; font-size:8.6px;">(${l.features.length})</span>
      </button>
      <button type="button" class="zoom-btn-mini kml-btn-del" title="Remove Layer" style="width:20px; height:18px; font-size:10px; color:#fda4af; border-color:rgba(244,63,94,0.4);">✕</button>
    </div>
  `).join("");

  for (const row of listEl.querySelectorAll("[data-kml-id]")) {
    const id = row.getAttribute("data-kml-id");
    const layer = kmlRuntime.layers.find((x) => x.id === id);
    if (!layer) continue;

    row.querySelector(".kml-btn-vis")?.addEventListener("click", () => {
      layer.visible = !layer.visible;
      rebuildKml3DGeometry();
      renderKmlLayersUi();
    });
    row.querySelector(".kml-btn-fly")?.addEventListener("click", () => {
      const { startCameraSlerpTo, setFocusToEarth } = kmlRuntime.deps;
      if (typeof setFocusToEarth === "function" && document.body?.dataset?.uiContext !== "EARTH") {
        setFocusToEarth();
      }
      if (typeof startCameraSlerpTo === "function") {
        const b = layer.bounds;
        const altUnits = Math.max(0.015, Math.min(2.6, (b.spanDeg || 2) * 0.03));
        startCameraSlerpTo(b.centerLat, b.centerLon, altUnits);
      }
    });
    row.querySelector(".kml-btn-del")?.addEventListener("click", () => {
      kmlRuntime.layers = kmlRuntime.layers.filter((x) => x.id !== id);
      rebuildKml3DGeometry();
      renderKmlLayersUi();
    });
  }
}

function showKmlFeatureCard(feature, layerName) {
  const card = document.getElementById("selected-card");
  const cardName = document.getElementById("card-name");
  const cardDetails = document.getElementById("card-details");
  if (!card || !cardName || !cardDetails) return;

  cardName.textContent = `📌 ${feature.name}`;
  const extRows = feature.extData?.length
    ? `<div style="display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:4px; margin-top:6px;">` +
      feature.extData.map((r) => `<div style="background:rgba(15,23,42,0.8); padding:3px 6px; border-radius:5px; border:1px solid rgba(148,163,184,0.2);"><span style="font-size:8.8px; color:#94a3b8; display:block;">${escHtml(r.key)}</span><b style="font-size:10px; color:#e2e8f0;">${escHtml(r.value)}</b></div>`).join("") +
      `</div>`
    : "";

  const geomBadge = `${feature.points.length} pts • ${feature.lines.length} tracks • ${feature.polygons.length} polygons`;
  const descBlock = feature.descriptionHtml
    ? `<div style="margin-top:6px; padding:6px 8px; border-radius:6px; background:rgba(15,23,42,0.72); border:1px solid rgba(56,189,248,0.22); max-height:140px; overflow-y:auto; font-size:10.5px; color:#cbd5e1;">${feature.descriptionHtml}</div>`
    : "";

  cardDetails.innerHTML = `
    <div style="font-size:10px; color:#a7f3d0; font-family:monospace;">Layer: ${escHtml(layerName)}${feature.folderPath ? ` (${escHtml(feature.folderPath)})` : ""}</div>
    <div style="font-size:10px; color:#7dd3fc; font-family:monospace; margin-top:2px;">Coords: ${feature.lat.toFixed(5)}°, ${feature.lon.toFixed(5)}° &bull; ${escHtml(geomBadge)}</div>
    ${descBlock}
    ${extRows}
  `;
  card.style.display = "block";
  window.__layoutGlobesOverlays?.();
}

function buildFeaturePickObject(feature, layer) {
  return {
    service: "KML_FEATURE",
    callSign: feature.name,
    lat: feature.lat,
    lon: feature.lon,
    feature,
    layerName: layer.docName,
    renderTooltipHtml: () => `
      <div class="tt-header">
        <span class="tt-call" style="color:#a7f3d0;">📌 ${escHtml(feature.name)}</span>
        <span class="tt-freq" style="color:#7dd3fc;">KML/KMZ</span>
      </div>
      <div class="tt-meta">
        <div>Layer: <b>${escHtml(layer.docName)}</b></div>
        <div>${feature.lat.toFixed(4)}°, ${feature.lon.toFixed(4)}° &bull; ${feature.points.length}P / ${feature.lines.length}L / ${feature.polygons.length}A</div>
      </div>`,
    onSelect: () => showKmlFeatureCard(feature, layer.docName)
  };
}

export async function loadKmlOrKmzFile(file) {
  if (!file) return null;
  const name = String(file.name || "layer.kml");
  const lower = name.toLowerCase();
  const buf = await file.arrayBuffer();
  const parsedDocs = [];
  if (lower.endsWith(".kmz")) {
    const kmlEntries = await parseKmzBuffer(buf);
    for (const entry of kmlEntries) {
      parsedDocs.push(parseKmlText(entry.kmlText, kmlEntries.length === 1 ? name : `${name}:${entry.entryName}`));
    }
  } else {
    const kmlText = new TextDecoder("utf-8").decode(new Uint8Array(buf));
    parsedDocs.push(parseKmlText(kmlText, name));
  }

  for (const parsed of parsedDocs) {
    if (!parsed.features.length) continue;
    const layer = {
      id: `kml_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      fileName: name,
      docName: parsed.docName || name,
      features: parsed.features,
      bounds: parsed.bounds,
      visible: true,
      loadedAtMs: Date.now()
    };
    kmlRuntime.layers.push(layer);
  }

  rebuildKml3DGeometry();
  renderKmlLayersUi();

  const lastLayer = kmlRuntime.layers[kmlRuntime.layers.length - 1];
  if (lastLayer) {
    const { startCameraSlerpTo, setFocusToEarth } = kmlRuntime.deps;
    if (typeof setFocusToEarth === "function" && document.body?.dataset?.uiContext !== "EARTH") {
      setFocusToEarth();
    }
    if (typeof startCameraSlerpTo === "function") {
      const b = lastLayer.bounds;
      const altUnits = Math.max(0.015, Math.min(2.6, (b.spanDeg || 2) * 0.03));
      startCameraSlerpTo(b.centerLat, b.centerLon, altUnits);
    }
  }
  return lastLayer;
}

function renderKml2DOverlay({ labelsCtx, globeGroup, camera, R_BASE_GLOBE, latLonToVector3, THREE, currentAlt, showLabels }) {
  kmlRuntime.hitTargets.length = 0;
  if (!labelsCtx || !globeGroup || !camera || !kmlRuntime.layers.length) return;
  if (document.body?.dataset?.uiContext !== "EARTH") return;

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const worldPos = new THREE.Vector3();
  const camNorm = camera.position.clone().normalize();
  const altUnits = Number.isFinite(currentAlt) ? currentAlt : Math.max(0.001, camera.position.length() - R_BASE_GLOBE);
  const horizonDotMin = R_BASE_GLOBE / (R_BASE_GLOBE + altUnits);

  for (const layer of kmlRuntime.layers) {
    if (!layer.visible) continue;
    let drawnLabels = 0;
    for (const f of layer.features) {
      if (kmlRuntime.hitTargets.length > 400) break;
      latLonToVector3(f.lat, f.lon, R_BASE_GLOBE, worldPos);
      globeGroup.localToWorld(worldPos);
      const dirNorm = worldPos.clone().normalize();
      if (dirNorm.dot(camNorm) < horizonDotMin) continue; // Solid Earth occlusion

      const proj = worldPos.clone().project(camera);
      if (proj.z < -1 || proj.z > 1) continue;
      const sx = (proj.x * 0.5 + 0.5) * vw;
      const sy = (-proj.y * 0.5 + 0.5) * vh;
      if (sx < -20 || sx > vw + 20 || sy < -20 || sy > vh + 20) continue;

      const color = f.points.length ? f.style.iconHex : (f.style.lineHex || "#38bdf8");
      labelsCtx.save();
      labelsCtx.fillStyle = color;
      labelsCtx.strokeStyle = "#09111f";
      labelsCtx.lineWidth = 2;
      labelsCtx.beginPath();
      labelsCtx.arc(sx, sy, 4.5, 0, Math.PI * 2);
      labelsCtx.fill();
      labelsCtx.stroke();

      if (showLabels !== false && drawnLabels < 45) {
        drawnLabels++;
        labelsCtx.font = "700 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
        const label = f.name.length > 26 ? `${f.name.slice(0, 24)}…` : f.name;
        const tw = labelsCtx.measureText(label).width;
        labelsCtx.fillStyle = "rgba(9, 15, 29, 0.82)";
        labelsCtx.fillRect(sx + 7, sy - 9, tw + 8, 16);
        labelsCtx.fillStyle = "#e2e8f0";
        labelsCtx.fillText(label, sx + 11, sy + 3);
      }
      labelsCtx.restore();

      kmlRuntime.hitTargets.push({ x: sx, y: sy, r: 13, feature: f, layer });
    }
  }
}

export function initKmlKmzEngine(deps = {}) {
  kmlRuntime.deps = deps;
  if (window.__KML_KMZ_ENGINE_INIT) return;
  window.__KML_KMZ_ENGINE_INIT = true;

  const fileInput = document.getElementById("kml-file-input");
  const openBtn = document.getElementById("btn-kml-open-file");
  const clearBtn = document.getElementById("btn-kml-clear-all");
  const dropZone = document.getElementById("kml-drop-zone");

  const handleFiles = async (fileList) => {
    for (const file of Array.from(fileList || [])) {
      const lower = String(file.name || "").toLowerCase();
      if (!lower.endsWith(".kml") && !lower.endsWith(".kmz")) continue;
      try {
        await loadKmlOrKmzFile(file);
        const sub = document.getElementById("status-subtitle");
        if (sub) sub.textContent = `📂 Loaded KML/KMZ: ${file.name}`;
      } catch (err) {
        console.warn("[KML/KMZ REV 14.00] Parse error:", err.message);
        const sub = document.getElementById("status-subtitle");
        if (sub) sub.textContent = `⚠️ KML/KMZ load failed: ${err.message}`;
      }
    }
  };

  openBtn?.addEventListener("click", () => fileInput?.click());
  dropZone?.addEventListener("click", () => fileInput?.click());
  fileInput?.addEventListener("change", (ev) => {
    handleFiles(ev.target.files);
    ev.target.value = "";
  });

  clearBtn?.addEventListener("click", () => {
    kmlRuntime.layers = [];
    rebuildKml3DGeometry();
    renderKmlLayersUi();
  });

  for (const target of [dropZone, document.body]) {
    if (!target) continue;
    target.addEventListener("dragover", (ev) => {
      ev.preventDefault();
      if (dropZone) dropZone.classList.add("drag-over");
    });
    target.addEventListener("dragleave", () => {
      if (dropZone) dropZone.classList.remove("drag-over");
    });
    target.addEventListener("drop", (ev) => {
      ev.preventDefault();
      if (dropZone) dropZone.classList.remove("drag-over");
      if (ev.dataTransfer?.files?.length) handleFiles(ev.dataTransfer.files);
    });
  }

  window.__EARTH_2D_OVERLAY_HOOKS = window.__EARTH_2D_OVERLAY_HOOKS || [];
  window.__EARTH_2D_OVERLAY_HOOKS.push(renderKml2DOverlay);

  window.__EARTH_HOVER_PICK_HOOKS = window.__EARTH_HOVER_PICK_HOOKS || [];
  window.__EARTH_HOVER_PICK_HOOKS.push((clientX, clientY) => {
    let best = null;
    let bestD = 999;
    for (const h of kmlRuntime.hitTargets) {
      const d = Math.hypot(clientX - h.x, clientY - h.y);
      if (d <= h.r && d < bestD) {
        bestD = d;
        best = h;
      }
    }
    return best ? buildFeaturePickObject(best.feature, best.layer) : null;
  });

  window.__KML_KMZ_ENGINE = {
    getLayers: () => kmlRuntime.layers,
    loadKmlOrKmzFile,
    clearAll: () => { kmlRuntime.layers = []; rebuildKml3DGeometry(); renderKmlLayersUi(); }
  };
  console.log("[KML/KMZ REV 14.00] KML/KMZ parser, ZIP extractor & 3D globe plotter initialized.");
}
