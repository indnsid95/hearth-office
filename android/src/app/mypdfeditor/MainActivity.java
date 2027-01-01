package app.mypdfeditor;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.*;
import org.json.JSONObject;
import java.io.*;
import java.util.*;

/** Shows the bundled editor. Everything it needs is inside the APK, so it opens fast and works offline. */
public class MainActivity extends Activity {
  static final String HOST = "appassets.androidplatform.net", HOME = "https://" + HOST + "/index.html";
  static final int PICK = 1, SAVE = 2, OPEN = 3, CAMERA = 4;
  static final String[] DOCS = {"application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "application/vnd.openxmlformats-officedocument.presentationml.presentation", "text/csv", "text/comma-separated-values", "text/plain", "text/html"};
  PermissionRequest asking;
  WebView web;
  ValueCallback<Uri[]> picking;
  Uri incoming;
  OutputStream saving;
  String saveName = "Document.pdf";
  boolean ready;

  File temp() { return new File(getCacheDir(), "save.tmp"); }

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    web = new WebView(this);
    setContentView(web);
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setAllowFileAccess(false);
    s.setAllowContentAccess(false);
    web.addJavascriptInterface(new Bridge(), "Android");
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
        return HOST.equals(r.getUrl().getHost()) ? serve(r.getUrl().getPath()) : null;
      }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
        if (HOST.equals(r.getUrl().getHost())) return false;
        browse(r.getUrl().toString());
        return true;
      }
      @Override public void onPageFinished(WebView v, String u) { ready = true; }
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
        if (picking != null) picking.onReceiveValue(null);
        picking = cb;
        boolean image = false, pdf = false;
        for (String t : p.getAcceptTypes()) { if (t.startsWith("image")) image = true; if (t.contains("pdf")) pdf = true; }
        Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(image ? "image/*" : pdf ? "application/pdf" : "*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
        try { startActivityForResult(i, PICK); } catch (ActivityNotFoundException e) { picking = null; return false; }
        return true;
      }
      @Override public void onPermissionRequest(final PermissionRequest r) { // the document scanner asks for the camera
        if (!HOST.equals(r.getOrigin().getHost()) || !Arrays.asList(r.getResources()).contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE)) { r.deny(); return; }
        if (checkSelfPermission(android.Manifest.permission.CAMERA) == android.content.pm.PackageManager.PERMISSION_GRANTED) { r.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE}); return; }
        asking = r; requestPermissions(new String[]{android.Manifest.permission.CAMERA}, CAMERA);
      }
    });
    s.setMediaPlaybackRequiresUserGesture(false);
    take(getIntent(), false);
    web.loadUrl(HOME);
  }

  @Override public void onRequestPermissionsResult(int code, String[] p, int[] g) {
    if (code != CAMERA || asking == null) return;
    if (g.length > 0 && g[0] == android.content.pm.PackageManager.PERMISSION_GRANTED) asking.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE}); else asking.deny();
    asking = null;
  }

  WebResourceResponse serve(String path) {
    try {
      if (path.startsWith("/__incoming")) return reply("application/octet-stream", getContentResolver().openInputStream(incoming));
      if (path.equals("/")) path = "/index.html";
      String t = path.endsWith(".html") ? "text/html" : path.endsWith(".js") ? "text/javascript" : path.endsWith(".wasm") ? "application/wasm" : path.endsWith(".png") ? "image/png" : path.endsWith(".woff2") ? "font/woff2" : path.endsWith(".webmanifest") ? "application/manifest+json" : "application/octet-stream";
      return reply(t, getAssets().open("www" + path));
    } catch (Exception e) {
      return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<String, String>(), new ByteArrayInputStream(new byte[0]));
    }
  }

  WebResourceResponse reply(String type, InputStream in) {
    return new WebResourceResponse(type, type.startsWith("text") ? "utf-8" : null, 200, "OK", new HashMap<String, String>(), in);
  }

  void browse(String url) {
    if (!url.startsWith("https://")) return;
    try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (ActivityNotFoundException e) { /* no browser */ }
  }

  void js(String code) { web.evaluateJavascript(code, null); }

  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); take(i, true); }

  /** A PDF opened or shared from another app, or the Google sign-in coming back from the browser. */
  void take(Intent i, boolean running) {
    if (i == null) return;
    if (i.getData() != null && "mypdfeditor".equals(i.getData().getScheme()) || i.hasExtra("token")) {
      final String call = "window.onGoogleToken&&onGoogleToken(" + JSONObject.quote(String.valueOf(i.getStringExtra("token"))) + "," + JSONObject.quote(String.valueOf(i.getStringExtra("exp"))) + "," + JSONObject.quote(String.valueOf(i.getStringExtra("state"))) + ")";
      web.postDelayed(new Runnable() { public void run() { js(call); } }, running && ready ? 0 : 1500);
      return;
    }
    Uri u = Intent.ACTION_SEND.equals(i.getAction()) ? (Uri) i.getParcelableExtra(Intent.EXTRA_STREAM) : i.getData();
    if (u == null || !"content".equals(u.getScheme()) || getPackageName().equals(u.getAuthority())) return;
    incoming = u;
    if (running && ready) js(openCall(u));
  }

  String openCall(Uri u) { return "openIncoming(" + JSONObject.quote(nameOf(u)) + "," + JSONObject.quote(writable(u) ? u.toString() : "") + ")"; }

  /** True when this app may save back into the file, which AutoSave needs. */
  boolean writable(Uri u) { return checkUriPermission(u, android.os.Process.myPid(), android.os.Process.myUid(), Intent.FLAG_GRANT_WRITE_URI_PERMISSION) == android.content.pm.PackageManager.PERMISSION_GRANTED; }

  void keep(Uri u) { try { getContentResolver().takePersistableUriPermission(u, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION); } catch (SecurityException e) { /* this file can only be used until the app closes */ } }

  boolean copyTo(Uri u) {
    try (InputStream in = new FileInputStream(temp()); OutputStream out = getContentResolver().openOutputStream(u, "wt")) {
      byte[] b = new byte[65536]; int n; while ((n = in.read(b)) > 0) out.write(b, 0, n); return true;
    } catch (Exception e) { return false; }
  }

  String typeOf(String n) { n = n.toLowerCase(Locale.ROOT); return n.endsWith(".pdf") ? DOCS[0] : n.endsWith(".docx") ? DOCS[1] : n.endsWith(".xlsx") ? DOCS[2] : n.endsWith(".pptx") ? DOCS[3] : n.endsWith(".png") ? "image/png" : n.endsWith(".zip") ? "application/zip" : n.endsWith(".csv") ? "text/csv" : n.endsWith(".html") ? "text/html" : "text/plain"; }

  String nameOf(Uri u) {
    try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
      if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0);
    } catch (Exception e) { /* fall through */ }
    return "Document.pdf";
  }

  /** The GitHub project (owner/name) this APK was downloaded from, for updates. stamp.py writes it next to the signature. */
  String project() {
    try (RandomAccessFile f = new RandomAccessFile(getApplicationInfo().sourceDir, "r")) {
      byte[] b = new byte[(int) Math.min(f.length(), 65557)]; f.seek(f.length() - b.length); f.readFully(b);
      java.nio.ByteBuffer z = java.nio.ByteBuffer.wrap(b).order(java.nio.ByteOrder.LITTLE_ENDIAN); int e = b.length - 22; while (e >= 0 && z.getInt(e) != 0x06054b50) e--;
      long dir = z.getInt(e + 16) & 0xffffffffL; byte[] t = new byte[24]; f.seek(dir - 24); f.readFully(t);
      long size = java.nio.ByteBuffer.wrap(t).order(java.nio.ByteOrder.LITTLE_ENDIAN).getLong(0); if (!new String(t, 8, 16, "US-ASCII").equals("APK Sig Block 42") || size > 1 << 20) return "";
      byte[] d = new byte[(int) size - 24]; f.seek(dir - size); f.readFully(d); java.nio.ByteBuffer p = java.nio.ByteBuffer.wrap(d).order(java.nio.ByteOrder.LITTLE_ENDIAN);
      while (p.remaining() >= 12) { int n = (int) p.getLong(), at = p.position(); if (p.getInt() == 0x48525448) { String r = new String(d, at + 4, n - 4, "UTF-8"); return r.matches("[\\w.-]+/[\\w.-]+") ? r : ""; } p.position(at + n); }
    } catch (Exception e) { /* not stamped */ }
    return "";
  }

  class Bridge {
    boolean named;
    @JavascriptInterface public String incoming() { if (incoming == null || named) return ""; named = true; return nameOf(incoming); }
    @JavascriptInterface public String incomingUri() { return incoming != null && writable(incoming) ? incoming.toString() : ""; }
    @JavascriptInterface public void openDoc() { runOnUiThread(new Runnable() { public void run() {
      try { startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*").putExtra(Intent.EXTRA_MIME_TYPES, DOCS), OPEN); } catch (ActivityNotFoundException e) { /* no file app */ }
    } }); }
    @JavascriptInterface public boolean saveTo(String uri) throws IOException { saving.close(); Uri u = Uri.parse(uri); boolean ok = "content".equals(u.getScheme()) && copyTo(u); temp().delete(); return ok; }
    @JavascriptInterface public String repo() { return project(); }
    @JavascriptInterface public void openUrl(final String u) { runOnUiThread(new Runnable() { public void run() { browse(u); } }); }
    @JavascriptInterface public void saveStart(String name) throws IOException { saveName = name; saving = new BufferedOutputStream(new FileOutputStream(temp())); }
    @JavascriptInterface public void saveChunk(String b64) throws IOException { saving.write(Base64.decode(b64, Base64.DEFAULT)); }
    @JavascriptInterface public void saveEnd() throws IOException {
      saving.close();
      runOnUiThread(new Runnable() { public void run() {
        try { startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(typeOf(saveName)).putExtra(Intent.EXTRA_TITLE, saveName), SAVE); }
        catch (ActivityNotFoundException e) { js("onNativeSave(false,'')"); }
      } });
    }
  }

  @Override protected void onActivityResult(int code, int result, Intent d) {
    Uri u = result == RESULT_OK && d != null ? d.getData() : null;
    if (code == PICK && picking != null) {
      Uri[] l = u == null ? null : new Uri[]{u};
      if (result == RESULT_OK && d != null && d.getClipData() != null) { l = new Uri[d.getClipData().getItemCount()]; for (int k = 0; k < l.length; k++) l[k] = d.getClipData().getItemAt(k).getUri(); }
      picking.onReceiveValue(l); picking = null;
    }
    if (code == OPEN && u != null) { keep(u); incoming = u; js(openCall(u)); }
    if (code == SAVE) { boolean ok = u != null && copyTo(u); if (ok) keep(u); temp().delete(); js("onNativeSave(" + ok + "," + JSONObject.quote(ok ? u.toString() : "") + ")"); }
  }

  @Override public void onBackPressed() {
    web.evaluateJavascript("!!(window.onBack&&onBack())", new ValueCallback<String>() { public void onReceiveValue(String v) { if (!"true".equals(v)) finish(); } });
  }
}
