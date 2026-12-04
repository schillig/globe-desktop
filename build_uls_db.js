#!/usr/bin/env node
/**
 * @file build_uls_db.js
 * @module BuildUlsDbCli
 * @description
 * Offline CLI Builder for the Local FCC ULS 1°×1° Spatial Transmitter Index (`./cache/fcc_uls_index/`).
 *
 * Usage:
 *   node build_uls_db.js               # Index all 4 FCC ULS archives (l_LMpriv, l_LMcomm, l_micro, l_coast)
 *   node build_uls_db.js --priv-only   # Fast build: Public Safety (PW) & Industrial/Business (IG) only
 */
const { buildCompleteLocalUlsSpatialIndex } = require("./uls_bulk_indexer");

const args = process.argv.slice(2);
const privOnly = args.includes("--priv-only");
const selected = privOnly ? ["l_LMpriv"] : null;

console.info("[ULS BUILDER] Starting Official FCC ULS Bulk Database Downloader & Spatial Indexer...");
if (privOnly) {
  console.info("[ULS BUILDER] Mode: --priv-only (Indexing l_LMpriv.zip: PW Public Safety & IG Business)");
} else {
  console.info("[ULS BUILDER] Mode: Full ULS Index (l_LMpriv, l_LMcomm, l_micro, l_coast). Tip: pass --priv-only for a faster first build.");
}

buildCompleteLocalUlsSpatialIndex(selected)
  .then((total) => {
    console.info(`\n[ULS BUILDER] Finished! Indexed ${total.toLocaleString()} active FCC ULS transmitter locations into cache/fcc_uls_index/.`);
    console.info("[ULS BUILDER] Launch Globes (`npm start`) and click \"Scan Area Here\" in the VHF drawer.");
  })
  .catch((err) => {
    console.error("\n[ULS BUILDER] Error:", err.message);
    process.exit(1);
  });