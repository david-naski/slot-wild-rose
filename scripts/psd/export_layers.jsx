// Wild Rose — batch export of every layer and group from the art PSDs.
// Run in Photoshop: File > Scripts > Browse... > this file.
// Output: C:/Projects/slot-wild-rose/art/psd-export/<doc>/<group__layer>.png (trimmed, effects applied)
//         + manifest.json per doc (bounds in document pixels, visibility, opacity, blend)
//         + _composite.jpg per doc (flattened preview, 50%)
//         + C:/Projects/slot-wild-rose/art/psd-export/log.txt (progress)
#target photoshop
app.displayDialogs = DialogModes.NO;
app.preferences.rulerUnits = Units.PIXELS;

var SRC = new Folder("C:/Users/bkhac/Downloads");
var OUT = new Folder("C:/Projects/slot-wild-rose/art/psd-export");
// Composite only (marketing / concept docs)
var COMPOSITE_ONLY = { "sketches": 1, "wild_rose_poster": 1 };
var SKIP_NAMES = { "Paper": 1 };

function ensure(f) { if (!f.exists) f.create(); return f; }
function slug(s) {
  s = String(s).replace(/\.psd$/i, "").replace(/^Wild[ _]Rose[ _]-[ _]/i, "");
  return s.replace(/[^A-Za-z0-9]+/g, "_").replace(/^_+|_+$/g, "").toLowerCase() || "unnamed";
}
function q(s) { return '"' + String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"'; }
var logFile = null;
function log(msg) {
  logFile.open("a"); logFile.writeln(new Date().toTimeString().substr(0, 8) + " " + msg); logFile.close();
}
function px(v) { return Math.round(v.as ? v.as("px") : Number(v)); }

function exportNode(doc, L, dir, fname, entries, relPath) {
  var b = L.bounds;
  var l = px(b[0]), t = px(b[1]), r = px(b[2]), bt = px(b[3]);
  if (r - l <= 0 || bt - t <= 0) return;
  var wasVisible = L.visible;
  var tmp = app.documents.add(doc.width, doc.height, doc.resolution, "wr_tmp", NewDocumentMode.RGB, DocumentFill.TRANSPARENT);
  app.activeDocument = doc;
  var dup = L.duplicate(tmp, ElementPlacement.PLACEATBEGINNING);
  app.activeDocument = tmp;
  try { tmp.layers[0].visible = true; } catch (e) {}
  if (tmp.layers[0].typename == "LayerSet") { try { tmp.layers[0].opacity = 100; } catch (e) {} }
  else { try { tmp.layers[0].opacity = 100; tmp.layers[0].blendMode = BlendMode.NORMAL; } catch (e) {} }
  try { tmp.mergeVisibleLayers(); } catch (e) {}
  var mb = tmp.activeLayer.bounds;
  var ml = px(mb[0]), mt = px(mb[1]), mr = px(mb[2]), mbt = px(mb[3]);
  if (mr - ml > 0 && mbt - mt > 0) {
    tmp.crop([UnitValue(ml, "px"), UnitValue(mt, "px"), UnitValue(mr, "px"), UnitValue(mbt, "px")]);
    var opts = new PNGSaveOptions(); opts.compression = 6; opts.interlaced = false;
    tmp.saveAs(new File(dir.fsName + "/" + fname + ".png"), opts, true, Extension.LOWERCASE);
    entries.push("{" + [
      '"file":' + q(fname + ".png"), '"path":' + q(relPath), '"type":' + q(L.typename == "LayerSet" ? "group" : "layer"),
      '"visible":' + (wasVisible ? "true" : "false"), '"opacity":' + Math.round(L.opacity),
      '"blend":' + q(String(L.blendMode).replace("BlendMode.", "")),
      '"x":' + ml, '"y":' + mt, '"w":' + (mr - ml), '"h":' + (mbt - mt)
    ].join(",") + "}");
  }
  tmp.close(SaveOptions.DONOTSAVECHANGES);
  app.activeDocument = doc;
}

function walk(doc, layers, prefix, relPrefix, dir, entries, used) {
  for (var i = 0; i < layers.length; i++) {
    var L = layers[i];
    if (SKIP_NAMES[L.name] && !prefix) continue;
    var base = prefix + slug(L.name);
    var fname = base, n = 2;
    while (used[fname]) { fname = base + "_" + n; n++; }
    used[fname] = 1;
    var rel = relPrefix + L.name;
    try { exportNode(doc, L, dir, fname, entries, rel); log("  " + fname); }
    catch (e) { log("  ERR " + fname + ": " + e); try { if (app.activeDocument.name == "wr_tmp") app.activeDocument.close(SaveOptions.DONOTSAVECHANGES); } catch (e2) {} app.activeDocument = doc; }
    if (L.typename == "LayerSet") walk(doc, L.layers, fname + "__", rel + "/", dir, entries, used);
  }
}

ensure(OUT.parent.parent); ensure(OUT.parent); ensure(OUT);
logFile = new File(OUT.fsName + "/log.txt");
log("START");
var files = SRC.getFiles(function (f) { return f instanceof File && /wild[ _]rose.*\.psd$/i.test(decodeURI(f.name)); });
for (var fi = 0; fi < files.length; fi++) {
  var f = files[fi];
  var key = slug(decodeURI(f.name));
  var dir = ensure(new Folder(OUT.fsName + "/" + key));
  if (new File(dir.fsName + "/manifest.json").exists) { log("SKIP done " + key); continue; }
  log("OPEN " + decodeURI(f.name));
  var doc = app.open(f);
  try {
    // flattened preview
    var comp = doc.duplicate("wr_comp", true);
    comp.resizeImage(UnitValue(Math.round(px(doc.width) / 2), "px"), null, null, ResampleMethod.BICUBIC);
    var jo = new JPEGSaveOptions(); jo.quality = 9;
    comp.saveAs(new File(dir.fsName + "/_composite.jpg"), jo, true, Extension.LOWERCASE);
    comp.close(SaveOptions.DONOTSAVECHANGES);
    app.activeDocument = doc;
    var entries = [];
    if (!COMPOSITE_ONLY[key]) walk(doc, doc.layers, "", "", dir, entries, {});
    var mf = new File(dir.fsName + "/manifest.json");
    mf.encoding = "UTF-8"; mf.open("w");
    mf.write('{"doc":' + q(decodeURI(f.name)) + ',"width":' + px(doc.width) + ',"height":' + px(doc.height) + ',"nodes":[\n' + entries.join(",\n") + "\n]}");
    mf.close();
    log("DONE " + key + " (" + entries.length + " pngs)");
  } catch (e) { log("ERR doc " + key + ": " + e); }
  doc.close(SaveOptions.DONOTSAVECHANGES);
}
log("ALL DONE");
alert("Wild Rose export finished. See art/psd-export/log.txt");
