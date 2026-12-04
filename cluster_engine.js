/**
 * @file cluster_engine.js
 * @module ClusterEngine
 * @description
 * 32-Slot Radial Spiral Non-Overlapping Label & Marker Clustering Engine (`#am-labels-canvas`).
 *
 * Responsibilities:
 * 1. Projects thousands of simultaneous RF towers (EiBi 0–30 MHz, AM, FM, LW, TIS, SDR, NWR, Ham,
 *    FCC ULS PW/IG/MW), retail POIs, aircraft, and US Census 2020 demographic centroids into 2D
 *    screen grid cells without label overlap.
 * 2. Places callsign/frequency badges along a 32-slot outward spiral (`SPIRAL_OFFSETS`) with
 *    leader lines and separate gold US Census TIGERweb demographic plaques.
 */
console.info('[CLUSTER ENGINE] 32-slot spiral collision-free RF & Census label renderer loaded.');

const SPIRAL_OFFSETS = [
  { dx: 9, dy: -8, align: "right" },
  { dx: 9, dy: -25, align: "right" },
  { dx: 9, dy: 9, align: "right" },
  { dx: -9, dy: -8, align: "left" },
  { dx: -9, dy: -25, align: "left" },
  { dx: -9, dy: 9, align: "left" },
  { dx: 0, dy: -26, align: "center" },
  { dx: 0, dy: 11, align: "center" },
  { dx: 14, dy: -42, align: "right" },
  { dx: 14, dy: 26, align: "right" },
  { dx: -14, dy: -42, align: "left" },
  { dx: -14, dy: 26, align: "left" },
  { dx: 0, dy: -44, align: "center" },
  { dx: 0, dy: 28, align: "center" },
  { dx: 28, dy: -16, align: "right" },
  { dx: -28, dy: -16, align: "left" },
  { dx: 18, dy: -59, align: "right" },
  { dx: 18, dy: 43, align: "right" },
  { dx: -18, dy: -59, align: "left" },
  { dx: -18, dy: 43, align: "left" },
  { dx: 0, dy: -61, align: "center" },
  { dx: 0, dy: 45, align: "center" },
  { dx: 42, dy: -33, align: "right" },
  { dx: -42, dy: -33, align: "left" },
  { dx: 24, dy: -76, align: "right" },
  { dx: 24, dy: 60, align: "right" },
  { dx: -24, dy: -76, align: "left" },
  { dx: -24, dy: 60, align: "left" },
  { dx: 56, dy: -20, align: "right" },
  { dx: -56, dy: -20, align: "left" },
  { dx: 56, dy: 20, align: "right" },
  { dx: -56, dy: 20, align: "left" }
];

function boxesOverlap(a, b, pad = 1.2) {
  return (
    a.x < b.x + b.w + pad &&
    a.x + a.w + pad > b.x &&
    a.y < b.y + b.h + pad &&
    a.y + a.h + pad > b.y
  );
}

function boxCoversProtectedDot(box, dots, ownClusterId) {
  const r = 4.5;
  for (let i = 0; i < dots.length; i++) {
    const d = dots[i];
    if (d.clusterId === ownClusterId) continue;
    if (
      d.sx + r > box.x &&
      d.sx - r < box.x + box.w &&
      d.sy + r > box.y &&
      d.sy - r < box.y + box.h
    ) {
      return true;
    }
  }
  return false;
}

export function buildScreenClusters(rawProjected, altUnits, clusterModeEnabled = true) {
  const clusterRadiusPx = !clusterModeEnabled
    ? 3.0
    : altUnits < 0.03
      ? 9.0
      : altUnits < 0.12
        ? 13.0
        : 16.0;
  const radiusSq = clusterRadiusPx * clusterRadiusPx;
  const clusters = [];

  for (let i = 0; i < rawProjected.length; i++) {
    const item = rawProjected[i];
    const isCensus = item.st.service === "CENSUS" || item.st.service === "IONO" || item.st.service === "QUAKE";
    let foundCluster = null;

    // US Census entities are never grouped into radio/retail clusters!
    if (!isCensus) {
      for (let c = 0; c < clusters.length; c++) {
        const cl = clusters[c];
        if (cl.isCensusCluster) continue;
        const dx = cl.sx - item.sx;
        const dy = cl.sy - item.sy;
        if (dx * dx + dy * dy <= radiusSq) {
          foundCluster = cl;
          break;
        }
      }
    }

    if (foundCluster) {
      foundCluster.members.push(item.st);
      foundCluster.memberCoords.push({ sx: item.sx, sy: item.sy, st: item.st });
      if (item.isHighlighted) {
        foundCluster.isHighlighted = true;
        foundCluster.primaryStation = item.st;
      }
    } else {
      clusters.push({
        clusterId: clusters.length,
        isCensusCluster: isCensus,
        sx: item.sx,
        sy: item.sy,
        distFromCenterSq: item.distFromCenterSq,
        primaryStation: item.st,
        members: [item.st],
        memberCoords: [{ sx: item.sx, sy: item.sy, st: item.st }],
        isHighlighted: item.isHighlighted
      });
    }
  }

  return clusters;
}

function drawCensusDiamondMarker(ctx, sx, sy, isHovered) {
  const r = isHovered ? 7.5 : 5.8;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(sx, sy - r);
  ctx.lineTo(sx + r, sy);
  ctx.lineTo(sx, sy + r);
  ctx.lineTo(sx - r, sy);
  ctx.closePath();
  ctx.fillStyle = isHovered ? "#ffffff" : "#facc15";
  ctx.fill();
  ctx.lineWidth = isHovered ? 2.0 : 1.4;
  ctx.strokeStyle = "#422006";
  ctx.stroke();
  ctx.restore();
}

function drawQuakeEpicenterMarker(ctx, sx, sy, mag, dotColorHex, isHovered) {
  const baseR = Math.max(4.2, Math.min(11.5, (mag || 3.0) * 1.45));
  ctx.save();
  // Outer seismic shockwave ring
  ctx.beginPath();
  ctx.arc(sx, sy, baseR + (isHovered ? 5.5 : 3.5), 0, Math.PI * 2);
  ctx.strokeStyle = isHovered ? "#ffffff" : (dotColorHex || "#f97316");
  ctx.lineWidth = isHovered ? 1.8 : 1.2;
  ctx.stroke();

  // Inner epicenter core
  ctx.beginPath();
  ctx.arc(sx, sy, isHovered ? baseR + 1.2 : baseR * 0.65, 0, Math.PI * 2);
  ctx.fillStyle = isHovered ? "#ffffff" : (dotColorHex || "#f97316");
  ctx.fill();
  ctx.lineWidth = 1.3;
  ctx.strokeStyle = "#050811";
  ctx.stroke();
  ctx.restore();
}

function drawIonosondeHexMarker(ctx, sx, sy, dotColorHex, isHovered) {
  const r = isHovered ? 7.8 : 6.0;
  ctx.save();
  ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    const ang = (Math.PI / 3) * k - Math.PI / 6;
    const px = sx + r * Math.cos(ang);
    const py = sy + r * Math.sin(ang);
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = isHovered ? "#ffffff" : (dotColorHex || "#06b6d4");
  ctx.fill();
  ctx.lineWidth = isHovered ? 2.0 : 1.4;
  ctx.strokeStyle = "#050811";
  ctx.stroke();
  ctx.restore();
}

function drawCensusPlaqueTag(ctx, boxX, boxY, boxW, boxH, labelText, isHovered) {
  ctx.save();
  // Warm dark-bronze demographic plaque background
  ctx.fillStyle = isHovered ? "rgba(234, 179, 8, 0.96)" : "rgba(28, 19, 6, 0.94)";
  ctx.strokeStyle = isHovered ? "#ffffff" : "#facc15";
  ctx.lineWidth = isHovered ? 1.8 : 1.25;
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeRect(boxX, boxY, boxW, boxH);

  // Left demographic gold accent bar (4px wide)
  ctx.fillStyle = isHovered ? "#422006" : "#facc15";
  ctx.fillRect(boxX, boxY, 4.5, boxH);

  ctx.fillStyle = isHovered ? "#050811" : "#fef08a";
  ctx.fillText(labelText, boxX + 8.5, boxY + boxH * 0.5);
  ctx.restore();
}

export function renderClusteredLabelsAndMarkers({
  ctx,
  width,
  height,
  rawProjected,
  altUnits,
  hoveredStation,
  selectedStation,
  showCalls,
  denseCallLabels,
  clusterModeEnabled,
  fanOutAll,
  formatMapBadgeText
}) {
  const interactiveHitBoxes = [];
  if (rawProjected.length === 0) return interactiveHitBoxes;

  const clusters = buildScreenClusters(rawProjected, altUnits, clusterModeEnabled);
  const protectedDots = clusters.map((c) => ({
    clusterId: c.clusterId,
    sx: c.sx,
    sy: c.sy
  }));

  const occupiedBoxes = [];
  const maxLabels = denseCallLabels ? 1400 : altUnits < 0.8 ? 950 : 500;
  let drawnLabels = 0;

  ctx.font = "700 10.2px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
  ctx.textBaseline = "middle";

  for (let i = 0; i < clusters.length; i++) {
    const cl = clusters[i];
    const { sx, sy, members, memberCoords, isCensusCluster } = cl;
    const count = members.length;
    const st = cl.primaryStation;
    const isClusterHovered = members.some((m) => m === hoveredStation || m === selectedStation);
    const inHudZone = sx < 458 && sy < 915;

    if (st.service === "QUAKE") {
      drawQuakeEpicenterMarker(ctx, sx, sy, st.magnitude, st.dotColorHex, isClusterHovered);
    } else if (isCensusCluster) {
      if (st.service === "IONO") { drawIonosondeHexMarker(ctx, sx, sy, st.dotColorHex, isClusterHovered); } else { drawCensusDiamondMarker(ctx, sx, sy, isClusterHovered); }
    } else {
      if (count > 1 && memberCoords.length > 1) {
        ctx.save();
        ctx.strokeStyle = isClusterHovered ? "rgba(254, 240, 138, 0.75)" : "rgba(148, 163, 184, 0.42)";
        ctx.lineWidth = isClusterHovered ? 1.3 : 0.9;
        ctx.beginPath();
        for (let m = 1; m < memberCoords.length; m++) {
          ctx.moveTo(sx, sy);
          ctx.lineTo(memberCoords[m].sx, memberCoords[m].sy);
        }
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      if (count > 1) {
        ctx.beginPath();
        ctx.arc(sx, sy, isClusterHovered ? 8.5 : 7.0, 0, Math.PI * 2);
        ctx.strokeStyle = isClusterHovered ? "#fef08a" : (st.dotColorHex || "#ec4899");
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(sx, sy, isClusterHovered ? 6.0 : count > 1 ? 4.8 : 4.0, 0, Math.PI * 2);
      ctx.fillStyle = isClusterHovered ? "#fef08a" : st.dotColorHex || "#ec4899";
      ctx.fill();
      ctx.lineWidth = isClusterHovered ? 1.8 : 1.2;
      ctx.strokeStyle = "#050811";
      ctx.stroke();
      ctx.restore();
    }

    if (!showCalls || (inHudZone && !isClusterHovered)) {
      interactiveHitBoxes.push({
        st,
        members,
        sx,
        sy,
        boxX: sx - 8,
        boxY: sy - 8,
        boxW: 16,
        boxH: 16,
        hasLabel: true
      });
      continue;
    }

    if (!isClusterHovered && drawnLabels >= maxLabels) continue;

    const shouldFanOut = !isCensusCluster && count > 1 && (isClusterHovered || fanOutAll || altUnits < 0.12);

    if (shouldFanOut) {
      const stackLimit = isClusterHovered || fanOutAll ? Math.min(count, 14) : Math.min(count, 6);
      const rowH = 16;
      const totalH = stackLimit * rowH;

      let startY = Math.round(sy - totalH * 0.5);
      startY = Math.max(10, Math.min(height - totalH - 10, startY));
      const placeLeft = sx + 195 > width - 12;

      for (let mIdx = 0; mIdx < stackLimit; mIdx++) {
        const memSt = members[mIdx];
        const isMemHigh = memSt === hoveredStation || memSt === selectedStation;
        const moreSuffix =
          mIdx === stackLimit - 1 && count > stackLimit ? " (+" + (count - stackLimit) + " more)" : "";
        const labelText = formatMapBadgeText(memSt, altUnits, true) + moreSuffix;
        const textW = ctx.measureText(labelText).width;
        const boxW = Math.ceil(textW + 9);
        const boxH = 15;
        const boxX = placeLeft ? Math.round(sx - 12 - boxW) : Math.round(sx + 12);
        const boxY = startY + mIdx * rowH;
        const midY = boxY + boxH * 0.5;

        occupiedBoxes.push({ x: boxX, y: boxY, w: boxW, h: boxH });
        drawnLabels++;

        ctx.strokeStyle = isMemHigh ? "#fef08a" : memSt.dotColorHex || "#ec4899";
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(placeLeft ? boxX + boxW : boxX, midY);
        ctx.stroke();

        ctx.fillStyle = isMemHigh ? "rgba(245, 158, 11, 0.96)" : "rgba(10, 16, 30, 0.93)";
        ctx.strokeStyle = isMemHigh ? "#fef08a" : memSt.dotColorHex || "#ec4899";
        ctx.lineWidth = isMemHigh ? 1.6 : 1.1;
        ctx.fillRect(boxX, boxY, boxW, boxH);
        ctx.strokeRect(boxX, boxY, boxW, boxH);

        ctx.fillStyle = isMemHigh ? "#050811" : memSt.colorHex || "#fbcfe8";
        ctx.fillText(labelText, boxX + 4.5, midY);

        interactiveHitBoxes.push({
          st: memSt,
          members,
          sx,
          sy,
          boxX,
          boxY,
          boxW,
          boxH,
          hasLabel: true
        });
      }
      continue;
    }

    const prefix = !isCensusCluster && count > 1 ? "[+" + count + "] " : "";
    const labelText = prefix + formatMapBadgeText(st, altUnits, isClusterHovered);
    const textW = ctx.measureText(labelText).width;
    const boxW = Math.ceil(textW + (isCensusCluster ? 14 : 9));
    const boxH = isCensusCluster ? 17 : 15;

    let chosenBox = null;

    for (let slotIdx = 0; slotIdx < SPIRAL_OFFSETS.length; slotIdx++) {
      const slot = SPIRAL_OFFSETS[slotIdx];
      let bx = sx + slot.dx;
      if (slot.align === "left") bx = sx + slot.dx - boxW;
      else if (slot.align === "center") bx = sx - boxW * 0.5;
      const by = sy + slot.dy;

      const cand = {
        x: Math.round(bx),
        y: Math.round(by),
        w: boxW,
        h: boxH
      };

      if (cand.x < 8 || cand.x + cand.w > width - 8 || cand.y < 8 || cand.y + cand.h > height - 8) continue;
      if (!isClusterHovered && cand.x < 458 && cand.y < 915) continue;
      if (boxCoversProtectedDot(cand, protectedDots, cl.clusterId)) continue;

      let collidesLabel = false;
      for (let b = 0; b < occupiedBoxes.length; b++) {
        if (boxesOverlap(cand, occupiedBoxes[b], 1.2)) {
          collidesLabel = true;
          break;
        }
      }

      if (!collidesLabel) {
        chosenBox = cand;
        break;
      }
    }

    if (!chosenBox && (isClusterHovered || isCensusCluster || denseCallLabels || altUnits < 0.08)) {
      chosenBox = {
        x: Math.min(width - boxW - 10, Math.round(sx + 10)),
        y: Math.max(10, Math.min(height - boxH - 10, Math.round(sy - 8))),
        w: boxW,
        h: boxH
      };
    }

    if (!chosenBox) {
      interactiveHitBoxes.push({
        st,
        members,
        sx,
        sy,
        boxX: sx - 8,
        boxY: sy - 8,
        boxW: 16,
        boxH: 16,
        hasLabel: true
      });
      continue;
    }

    occupiedBoxes.push(chosenBox);
    drawnLabels++;

    const anchorX =
      chosenBox.x > sx
        ? chosenBox.x
        : chosenBox.x + chosenBox.w < sx
          ? chosenBox.x + chosenBox.w
          : sx;
    const anchorY = chosenBox.y + chosenBox.h * 0.5;

    ctx.strokeStyle = isClusterHovered ? "#ffffff" : isCensusCluster ? "#facc15" : (st.dotColorHex || "#ec4899");
    ctx.lineWidth = isCensusCluster ? 1.4 : 1.15;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(anchorX, anchorY);
    ctx.stroke();

    if (st.service === "CENSUS") {
      // Use the dedicated US Census Demographic Plaque template!
      drawCensusPlaqueTag(ctx, chosenBox.x, chosenBox.y, chosenBox.w, chosenBox.h, labelText, isClusterHovered);
    } else {
      ctx.fillStyle = isClusterHovered
        ? "rgba(245, 158, 11, 0.96)"
        : count > 1
          ? "rgba(15, 23, 42, 0.94)"
          : "rgba(10, 16, 30, 0.90)";
      ctx.strokeStyle = isClusterHovered ? "#fef08a" : st.dotColorHex || "#ec4899";
      ctx.lineWidth = isClusterHovered || count > 1 ? 1.5 : 1.1;
      ctx.fillRect(chosenBox.x, chosenBox.y, chosenBox.w, chosenBox.h);
      ctx.strokeRect(chosenBox.x, chosenBox.y, chosenBox.w, chosenBox.h);

      ctx.fillStyle = isClusterHovered ? "#050811" : st.colorHex || "#fbcfe8";
      ctx.fillText(labelText, chosenBox.x + 4.5, anchorY);
    }

    interactiveHitBoxes.push({
      st,
      members,
      sx,
      sy,
      boxX: chosenBox.x,
      boxY: chosenBox.y,
      boxW: chosenBox.w,
      boxH: chosenBox.h,
      hasLabel: true
    });
  }

  return interactiveHitBoxes;
}
// ============================================================================
// [END: CLUSTER_ENGINE_MODULE]
// ============================================================================