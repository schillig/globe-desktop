#!/usr/bin/env node
// ============================================================================
// build_uls_db.js — Run `node build_uls_db.js` to download & index the
// official FCC ULS complete databases into cache/fcc_uls_index/
// ============================================================================
const { buildCompleteLocalUlsSpatialIndex } = require("./uls_bulk_indexer");

const args = process.argv.slice(2);
const privOnly = args.includes("--priv-only");
const selected = privOnly ? ["l_LMpriv"] : null;

console.log("🚀 Starting Official FCC ULS Bulk Database Downloader & Spatial Indexer (Option C)...");
if (privOnly) {
  console.log("ℹ️  Mode: --priv-only (Indexing l_LMpriv.zip: PW Public Safety & IG Business)");
} else {
  console.log("ℹ️  Mode: Full ULS Index (l_LMpriv, l_LMcomm, l_micro, l_coast). Tip: pass --priv-only for a faster first build.");
}

buildCompleteLocalUlsSpatialIndex(selected)
  .then((total) => {
    console.log("\n🎉 Finished! Indexed " + total.toLocaleString() + " active FCC ULS transmitter locations into cache/fcc_uls_index/.");
    console.log("👉 Launch or refresh your 3D Globe (./run.sh) and click \"Scan Area Here\"!");
  })
  .catch((err) => {
    console.error("\n❌ ULS Bulk Indexer Error:", err.message);
    process.exit(1);
  });