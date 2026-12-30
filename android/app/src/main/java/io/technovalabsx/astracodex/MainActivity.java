package io.technovalabsx.astracodex;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.UriPermission;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.provider.Settings;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.widget.FrameLayout;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
    private static final String PAGE = "https://novacodex.invalid/index.html";
    private static final String WS_PREFS = "astra_workspace_prefs";
    private static final String KEY_TREE_URI = "last_tree_uri";
    private static final String KEY_ROOT_NAME = "last_root_name";
    private static final String KEY_RECENT_TREES = "recent_trees";
    private static final int OPEN_PICKER = 41, SAVE_COPY = 42, OPEN_DOC = 43, OPEN_TREE = 44, REQ_NOTIF_PERM = 45;
    private static final int MAX_FILE = 256 * 1024;
    private static final int MAX_TREE_FILES = 150;
    private static final int MAX_TREE_DEPTH = 5;
    private static final Set<String> SKIP_DIRS;
    private static final Map<String, String> ASSETS;

    static {
        Set<String> skip = new HashSet<>();
        skip.add(".git");
        skip.add("node_modules");
        skip.add("build");
        skip.add(".gradle");
        skip.add("__pycache__");
        skip.add(".venv");
        SKIP_DIRS = Collections.unmodifiableSet(skip);

        Map<String, String> files = new HashMap<>();
        files.put("/index.html", "text/html");
        files.put("/style.css", "text/css");
        files.put("/logo.png", "image/png");
        files.put("/developer-photo.png", "image/png");
        files.put("/catalog-roadmap.json", "application/json");
        files.put("/developer-roadmap.json", "application/json");
        files.put("/ide-state.mjs", "application/javascript");
        files.put("/ide-app.mjs", "application/javascript");
        files.put("/editor-tools.mjs", "application/javascript");
        files.put("/runtime-runner.mjs", "application/javascript");
        files.put("/diagnostics.mjs", "application/javascript");
        files.put("/preview.mjs", "application/javascript");
        files.put("/console.mjs", "application/javascript");
        files.put("/toolkit.mjs", "application/javascript");
        files.put("/lab-core.mjs", "application/javascript");
        files.put("/local-git.mjs", "application/javascript");
        files.put("/design/icons/manifest.json", "application/json");
        files.put("/design/colors.json", "application/json");
        files.put("/runtimes/micropython.mjs", "application/javascript");
        files.put("/runtimes/micropython.wasm", "application/wasm");
        files.put("/runtimes/py-worker.mjs", "application/javascript");
        files.put("/runtimes/sql-wasm.js", "application/javascript");
        files.put("/runtimes/sql-wasm.wasm", "application/wasm");
        files.put("/runtimes/sql-worker.js", "application/javascript");
        files.put("/runtimes/typescript.js", "application/javascript");
        files.put("/runtimes/ts-worker.js", "application/javascript");
        files.put("/runtimes/js-sandbox.html", "text/html");
        files.put("/runtimes/licenses/micropython-LICENSE", "text/plain");
        files.put("/runtimes/licenses/sqljs-LICENSE", "text/plain");
        files.put("/runtimes/licenses/typescript-LICENSE", "text/plain");
        files.put("/ai-agent.mjs", "application/javascript");
        files.put("/astra-events.mjs", "application/javascript");
        files.put("/astra-studio.mjs", "application/javascript");
        files.put("/astra-studio-ui.mjs", "application/javascript");
        files.put("/extensions-100.mjs", "application/javascript");
        files.put("/extensions-50.mjs", "application/javascript");
        files.put("/extensions-dev.mjs", "application/javascript");
        ASSETS = Collections.unmodifiableMap(files);
    }

    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final ExecutorService aiIo = Executors.newSingleThreadExecutor();
    private AiVault aiVault;
    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private Draft pendingSaveCopy;
    private String pendingOpenReqId;
    private String pendingTreeReqId;
    private boolean saving;
    private Object backCallback;

    private static final class Draft {
        final String id, text;
        final byte[] bytes;
        Draft(String id, String text, byte[] bytes) { this.id = id; this.text = text; this.bytes = bytes; }
    }

    @android.annotation.TargetApi(Build.VERSION_CODES.TIRAMISU)
    private static final class Api33Back {
        static Object register(Activity activity, Runnable onBack) {
            OnBackInvokedCallback cb = onBack::run;
            activity.getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT, cb);
            return cb;
        }
        static void unregister(Activity activity, Object cb) {
            if (cb instanceof OnBackInvokedCallback) {
                activity.getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback(
                    (OnBackInvokedCallback) cb);
            }
        }
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        WebView.setWebContentsDebuggingEnabled(false);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#181818"));
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            if (insets == null) return null;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                android.graphics.Insets bars = insets.getInsets(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return WindowInsets.CONSUMED;
            }
            @SuppressWarnings("deprecation")
            int l = insets.getSystemWindowInsetLeft(),
                t = insets.getSystemWindowInsetTop(),
                r = insets.getSystemWindowInsetRight(),
                b = insets.getSystemWindowInsetBottom();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P && insets.getDisplayCutout() != null) {
                android.view.DisplayCutout dc = insets.getDisplayCutout();
                l = Math.max(l, dc.getSafeInsetLeft());
                t = Math.max(t, dc.getSafeInsetTop());
                r = Math.max(r, dc.getSafeInsetRight());
                b = Math.max(b, dc.getSafeInsetBottom());
            }
            view.setPadding(l, t, r, b);
            return insets;
        });
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#181818"));
        root.addView(web, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);
        // Must run AFTER setContentView() so PhoneWindow.mDecor is initialized on API 30-36.
        applySystemBars();
        ensureNotificationChannels();
        root.requestApplyInsets();
        try { aiVault = new AiVault(this); } catch (Exception ignored) { aiVault = null; }
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(true);
        web.getSettings().setSupportMultipleWindows(false);
        web.getSettings().setJavaScriptCanOpenWindowsAutomatically(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (request == null || request.getUrl() == null) return true;
                return !request.isForMainFrame() || !PAGE.equals(request.getUrl().toString());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (request == null || request.getUrl() == null) return unavailable();
                Uri u = request.getUrl();
                String path = u.getPath() == null ? "" : u.getPath();
                String mime = (path.matches("/examples/[a-z0-9-]+\\.svg") || path.matches("/design/icons/svg/[a-z0-9-]+\\.svg")
                    || path.matches("/icons/(action|languages|extension|dev-roadmap)/[a-z0-9-]+\\.svg")) ? "image/svg+xml" : ASSETS.get(path);
                if (!"https".equals(u.getScheme()) || !"novacodex.invalid".equals(u.getAuthority())
                    || !Objects.equals(u.getEncodedPath(), u.getPath()) || u.getQuery() != null
                    || !"GET".equals(request.getMethod()) || mime == null) {
                    return unavailable();
                }
                try {
                    String charset = (mime.equals("image/png") || mime.equals("application/wasm")) ? null : "UTF-8";
                    return new WebResourceResponse(mime, charset, getAssets().open("editor" + path));
                } catch (IOException ignored) {
                    return unavailable();
                }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = cb;
                Intent open = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) {
                    open.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                }
                String[] rawTypes = params.getAcceptTypes();
                java.util.ArrayList<String> validMimes = new java.util.ArrayList<>();
                if (rawTypes != null) {
                    for (String entry : rawTypes) {
                        if (entry == null) continue;
                        for (String part : entry.split(",")) {
                            String m = part.trim().toLowerCase(java.util.Locale.ROOT);
                            if (m.matches("[a-z0-9.+*-]+/[a-z0-9.+*-]+") && !validMimes.contains(m)) {
                                validMimes.add(m);
                            }
                        }
                    }
                }
                if (validMimes.size() == 1) {
                    open.setType(validMimes.get(0));
                } else if (validMimes.size() > 1 && !validMimes.contains("*/*")) {
                    open.setType("*/*");
                    open.putExtra(Intent.EXTRA_MIME_TYPES, validMimes.toArray(new String[0]));
                }
                try { startActivityForResult(open, OPEN_PICKER); }
                catch (ActivityNotFoundException ex) { chooser = null; cb.onReceiveValue(null); }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "NovaAndroid");
        web.loadUrl(PAGE);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            backCallback = Api33Back.register(this, this::handleBackNavigation);
        }
    }

    @SuppressWarnings("deprecation")
    private void applySystemBars() {
        Window w = getWindow();
        if (w == null) return;
        // Explicitly initialize DecorView before accessing WindowInsetsController (fixes API 30-36 NPE).
        View decor = w.getDecorView();
        if (decor == null) return;
        if (Build.VERSION.SDK_INT < 35) {
            w.setStatusBarColor(Color.parseColor("#181818"));
            w.setNavigationBarColor(Color.parseColor("#181818"));
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            android.view.WindowManager.LayoutParams lp = w.getAttributes();
            if (lp != null) {
                lp.layoutInDisplayCutoutMode = android.view.WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
                w.setAttributes(lp);
            }
            WindowInsetsController ctrl = w.getInsetsController();
            if (ctrl != null) {
                ctrl.setSystemBarsAppearance(0,
                    WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
                ctrl.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_DEFAULT);
                w.setDecorFitsSystemWindows(false);
                ctrl.show(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
            }
        } else {
            decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
        decor.requestApplyInsets();
    }

    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) applySystemBars();
    }

    private void handleBackNavigation() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript(
            "window.astraHandleBack ? window.astraHandleBack() : false",
            value -> { if (!"true".equals(value)) moveTaskToBack(true); });
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) handleBackNavigation();
        else super.onBackPressed();
    }

    private WebResourceResponse unavailable() {
        return new WebResourceResponse("text/plain", "UTF-8", 403, "Not available",
            Collections.singletonMap("Cache-Control", "no-store"), new ByteArrayInputStream(new byte[0]));
    }

    private boolean isSafeReqId(String id) {
        return PathValidator.isSafeReqId(id);
    }

    private String sanitizeName(String name) {
        return PathValidator.sanitizeFileName(name);
    }

    private String readUtf8Bounded(Uri uri, int maxBytes) throws IOException {
        try (InputStream in = getContentResolver().openInputStream(uri)) {
            if (in == null) throw new IOException("Stream unavailable");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[8192];
            int total = 0, n;
            while ((n = in.read(buf)) >= 0) {
                total += n;
                if (total > maxBytes) throw new IOException("File exceeds 256 KiB limit");
                out.write(buf, 0, n);
            }
            byte[] data = out.toByteArray();
            for (byte b : data) {
                if (b == 0) throw new IOException("Binary file skipped");
            }
            return new String(data, StandardCharsets.UTF_8);
        }
    }

    private String queryDisplayName(Uri uri) {
        String[] proj = { DocumentsContract.Document.COLUMN_DISPLAY_NAME };
        try (Cursor c = getContentResolver().query(uri, proj, null, null, null)) {
            if (c != null && c.moveToFirst() && !c.isNull(0)) return c.getString(0);
        } catch (Exception ignored) { }
        String last = uri.getLastPathSegment();
        if (last == null) return "Untitled.txt";
        int idx = last.lastIndexOf('/');
        return idx >= 0 ? last.substring(idx + 1) : last;
    }

    private int queryFlags(Uri uri) {
        String[] proj = { DocumentsContract.Document.COLUMN_FLAGS };
        try (Cursor c = getContentResolver().query(uri, proj, null, null, null)) {
            if (c != null && c.moveToFirst() && !c.isNull(0)) return c.getInt(0);
        } catch (Exception ignored) { }
        return 0;
    }

    private void walkTree(Uri treeUri, String parentDocId, String prefix, int depth,
                          JSONArray folders, JSONArray files, int[] fileCount) {
        if (depth > MAX_TREE_DEPTH || fileCount[0] >= MAX_TREE_FILES) return;
        ContentResolver cr = getContentResolver();
        Uri childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, parentDocId);
        String[] proj = {
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_MIME_TYPE,
            DocumentsContract.Document.COLUMN_SIZE,
            DocumentsContract.Document.COLUMN_FLAGS
        };
        try (Cursor c = cr.query(childrenUri, proj, null, null, null)) {
            if (c == null) return;
            while (c.moveToNext() && fileCount[0] < MAX_TREE_FILES) {
                String docId = c.getString(0);
                String name = c.getString(1);
                String mime = c.getString(2);
                long size = c.isNull(3) ? 0 : c.getLong(3);
                int flags = c.isNull(4) ? 0 : c.getInt(4);
                if (name == null || name.isEmpty()) continue;
                String rel = prefix.isEmpty() ? name : (prefix + "/" + name);
                boolean isDir = DocumentsContract.Document.MIME_TYPE_DIR.equals(mime);
                Uri docUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
                if (isDir) {
                    if (SKIP_DIRS.contains(name)) continue;
                    JSONObject fObj = new JSONObject();
                    fObj.put("path", rel);
                    fObj.put("uri", docUri.toString());
                    fObj.put("docId", docId);
                    folders.put(fObj);
                    walkTree(treeUri, docId, rel, depth + 1, folders, files, fileCount);
                } else {
                    if (size > MAX_FILE) continue;
                    try {
                        String text = readUtf8Bounded(docUri, MAX_FILE);
                        JSONObject item = new JSONObject();
                        item.put("path", rel);
                        item.put("name", name);
                        item.put("uri", docUri.toString());
                        item.put("writable", (flags & DocumentsContract.Document.FLAG_SUPPORTS_WRITE) != 0);
                        item.put("text", text);
                        files.put(item);
                        fileCount[0]++;
                    } catch (IOException | SecurityException ignored) { }
                }
            }
        } catch (Exception ignored) { }
    }

    private Uri findFolderUri(Uri treeUri, String relFolderPath) {
        String rootDocId = DocumentsContract.getTreeDocumentId(treeUri);
        if (relFolderPath == null || relFolderPath.trim().isEmpty()) {
            return DocumentsContract.buildDocumentUriUsingTree(treeUri, rootDocId);
        }
        String currentDocId = rootDocId;
        String[] parts = relFolderPath.split("/");
        ContentResolver cr = getContentResolver();
        for (String rawPart : parts) {
            String part = rawPart.trim();
            if (part.isEmpty() || part.equals(".") || part.equals("..")) continue;
            Uri childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, currentDocId);
            String foundDocId = null;
            String[] proj = {
                DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                DocumentsContract.Document.COLUMN_MIME_TYPE
            };
            try (Cursor c = cr.query(childrenUri, proj, null, null, null)) {
                if (c != null) {
                    while (c.moveToNext()) {
                        if (part.equals(c.getString(1))
                            && DocumentsContract.Document.MIME_TYPE_DIR.equals(c.getString(2))) {
                            foundDocId = c.getString(0);
                            break;
                        }
                    }
                }
            } catch (Exception ignored) { }
            if (foundDocId == null) {
                Uri parentUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, currentDocId);
                try {
                    Uri created = DocumentsContract.createDocument(
                        cr, parentUri, DocumentsContract.Document.MIME_TYPE_DIR, part);
                    if (created != null) foundDocId = DocumentsContract.getDocumentId(created);
                } catch (Exception ignored) { return null; }
            }
            if (foundDocId == null) return null;
            currentDocId = foundDocId;
        }
        return DocumentsContract.buildDocumentUriUsingTree(treeUri, currentDocId);
    }

    private void emitJs(String fnName, JSONObject payload) {
        runOnUiThread(() -> {
            if (web == null || !PAGE.equals(web.getUrl())) return;
            web.evaluateJavascript(
                "window." + fnName + " && window." + fnName + "(" + payload.toString() + ")", null);
        });
    }

    private final class Bridge {
        @JavascriptInterface public void saveCopy(String id, String fileName, String text) {
            if (!isSafeReqId(id) || fileName == null || text == null) return;
            int allowed = "lab-export".equals(id) ? 1024 * 1024 : MAX_FILE;
            if (text.length() > allowed) return;
            byte[] data = text.getBytes(StandardCharsets.UTF_8);
            if (data.length > allowed) return;
            String title = sanitizeName(fileName);
            runOnUiThread(() -> {
                if (web == null || !PAGE.equals(web.getUrl()) || pendingSaveCopy != null || saving) return;
                pendingSaveCopy = new Draft(id, text, data);
                Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(PathValidator.mimeForFileName(title))
                    .putExtra(Intent.EXTRA_TITLE, title);
                try { startActivityForResult(save, SAVE_COPY); }
                catch (ActivityNotFoundException ex) {
                    Draft draft = pendingSaveCopy;
                    pendingSaveCopy = null;
                    replySaveCopy(draft, false);
                }
            });
        }

        @JavascriptInterface public void saveBase64Copy(String id, String fileName, String base64Data) {
            if (!isSafeReqId(id) || fileName == null || base64Data == null) return;
            if (base64Data.length() > (PathValidator.MAX_EXPORT_BYTES * 2)) return;
            byte[] data;
            try {
                data = android.util.Base64.decode(base64Data, android.util.Base64.DEFAULT);
            } catch (IllegalArgumentException ex) {
                return;
            }
            if (data.length > PathValidator.MAX_EXPORT_BYTES) return;
            String title = sanitizeName(fileName);
            runOnUiThread(() -> {
                if (web == null || !PAGE.equals(web.getUrl()) || pendingSaveCopy != null || saving) return;
                pendingSaveCopy = new Draft(id, "", data);
                Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(PathValidator.mimeForFileName(title))
                    .putExtra(Intent.EXTRA_TITLE, title);
                try { startActivityForResult(save, SAVE_COPY); }
                catch (ActivityNotFoundException ex) {
                    Draft draft = pendingSaveCopy;
                    pendingSaveCopy = null;
                    replySaveCopy(draft, false);
                }
            });
        }

        @JavascriptInterface public void openDocument(String reqId) {
            if (!isSafeReqId(reqId)) return;
            runOnUiThread(() -> {
                if (pendingOpenReqId != null) return;
                pendingOpenReqId = reqId;
                Intent open = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                        | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                        | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
                try { startActivityForResult(open, OPEN_DOC); }
                catch (ActivityNotFoundException ex) {
                    pendingOpenReqId = null;
                    emitError("astraOpenFileResult", reqId, "File picker unavailable");
                }
            });
        }

        @JavascriptInterface public void openFolder(String reqId) {
            if (!isSafeReqId(reqId)) return;
            runOnUiThread(() -> {
                if (pendingTreeReqId != null) return;
                pendingTreeReqId = reqId;
                Intent open = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                        | Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                        | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION
                        | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
                try { startActivityForResult(open, OPEN_TREE); }
                catch (ActivityNotFoundException ex) {
                    pendingTreeReqId = null;
                    emitError("astraOpenFolderResult", reqId, "Folder picker unavailable");
                }
            });
        }

        @JavascriptInterface public void reopenFolder(String reqId, String treeUriStr) {
            if (!isSafeReqId(reqId) || treeUriStr == null) return;
            if (!PathValidator.isContentScheme(treeUriStr)) {
                emitError("astraOpenFolderResult", reqId, "Invalid folder URI");
                return;
            }
            io.execute(() -> loadTree(reqId, Uri.parse(treeUriStr)));
        }

        @JavascriptInterface public String getPersistedWorkspace() {
            return buildPersistedWorkspaceJson().toString();
        }

        @JavascriptInterface public void releasePersistedWorkspace(String reqId, String treeUriStr) {
            if (!isSafeReqId(reqId)) return;
            io.execute(() -> {
                JSONObject res = new JSONObject();
                try {
                    res.put("reqId", reqId);
                    SharedPreferences prefs = getSharedPreferences(WS_PREFS, MODE_PRIVATE);
                    String current = prefs.getString(KEY_TREE_URI, "");
                    if (treeUriStr != null && PathValidator.isContentScheme(treeUriStr)) {
                        try {
                            getContentResolver().releasePersistableUriPermission(
                                Uri.parse(treeUriStr),
                                Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
                        } catch (SecurityException ignored) { }
                        if (treeUriStr.equals(current)) {
                            prefs.edit().remove(KEY_TREE_URI).remove(KEY_ROOT_NAME).apply();
                        }
                    } else {
                        prefs.edit().remove(KEY_TREE_URI).remove(KEY_ROOT_NAME).apply();
                    }
                    res.put("ok", true);
                } catch (Exception e) {
                    try { res.put("ok", false); res.put("error", e.getMessage()); } catch (JSONException ignored) { }
                }
                emitJs("astraActionResult", res);
            });
        }

        @JavascriptInterface public void saveToUri(String reqId, String uriStr, String text) {
            if (!isSafeReqId(reqId) || uriStr == null || text == null) return;
            byte[] data = text.getBytes(StandardCharsets.UTF_8);
            if (data.length > MAX_FILE) { emitError("astraActionResult", reqId, "Exceeds 256 KiB limit"); return; }
            Uri uri = Uri.parse(uriStr);
            if (!"content".equals(uri.getScheme())) { emitError("astraActionResult", reqId, "Invalid URI"); return; }
            io.execute(() -> {
                JSONObject res = new JSONObject();
                try {
                    res.put("reqId", reqId);
                    try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                        if (out == null) throw new IOException("Write stream unavailable");
                        out.write(data);
                        out.flush();
                    }
                    res.put("ok", true);
                    res.put("uri", uriStr);
                } catch (Exception e) {
                    try { res.put("ok", false); res.put("error", e.getMessage()); } catch (JSONException ignored) { }
                }
                emitJs("astraActionResult", res);
            });
        }

        @JavascriptInterface public void createEntry(String reqId, String treeUriStr, String parentPath,
                                                     String name, boolean isFolder, String content) {
            if (!isSafeReqId(reqId) || treeUriStr == null || name == null) return;
            String safe = sanitizeName(name);
            Uri treeUri = Uri.parse(treeUriStr);
            if (!"content".equals(treeUri.getScheme())) { emitError("astraActionResult", reqId, "Invalid folder URI"); return; }
            io.execute(() -> {
                JSONObject res = new JSONObject();
                try {
                    res.put("reqId", reqId);
                    Uri parent = findFolderUri(treeUri, parentPath);
                    if (parent == null) throw new IOException("Parent folder unavailable");
                    String mime = isFolder ? DocumentsContract.Document.MIME_TYPE_DIR : "text/plain";
                    Uri created = DocumentsContract.createDocument(getContentResolver(), parent, mime, safe);
                    if (created == null) throw new IOException("Could not create entry");
                    if (!isFolder && content != null && !content.isEmpty()) {
                        byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
                        if (bytes.length <= MAX_FILE) {
                            try (OutputStream out = getContentResolver().openOutputStream(created, "wt")) {
                                if (out != null) { out.write(bytes); out.flush(); }
                            }
                        }
                    }
                    res.put("ok", true);
                    res.put("uri", created.toString());
                    res.put("name", queryDisplayName(created));
                } catch (Exception e) {
                    try { res.put("ok", false); res.put("error", e.getMessage()); } catch (JSONException ignored) { }
                }
                emitJs("astraActionResult", res);
            });
        }

        @JavascriptInterface public void renameEntry(String reqId, String uriStr, String newName) {
            if (!isSafeReqId(reqId) || uriStr == null || newName == null) return;
            String safe = sanitizeName(newName);
            Uri uri = Uri.parse(uriStr);
            if (!"content".equals(uri.getScheme())) { emitError("astraActionResult", reqId, "Invalid URI"); return; }
            io.execute(() -> {
                JSONObject res = new JSONObject();
                try {
                    res.put("reqId", reqId);
                    Uri renamed = DocumentsContract.renameDocument(getContentResolver(), uri, safe);
                    if (renamed == null) throw new IOException("Rename failed");
                    res.put("ok", true);
                    res.put("uri", renamed.toString());
                    res.put("name", safe);
                } catch (Exception e) {
                    try { res.put("ok", false); res.put("error", e.getMessage()); } catch (JSONException ignored) { }
                }
                emitJs("astraActionResult", res);
            });
        }

        @JavascriptInterface public void deleteEntry(String reqId, String uriStr) {
            if (!isSafeReqId(reqId) || uriStr == null) return;
            Uri uri = Uri.parse(uriStr);
            if (!"content".equals(uri.getScheme())) { emitError("astraActionResult", reqId, "Invalid URI"); return; }
            io.execute(() -> {
                JSONObject res = new JSONObject();
                try {
                    res.put("reqId", reqId);
                    boolean ok = DocumentsContract.deleteDocument(getContentResolver(), uri);
                    res.put("ok", ok);
                    if (!ok) res.put("error", "Delete refused by provider");
                } catch (Exception e) {
                    try { res.put("ok", false); res.put("error", e.getMessage()); } catch (JSONException ignored) { }
                }
                emitJs("astraActionResult", res);
            });
        }

        @JavascriptInterface public String getAiConfig() {
            if (aiVault == null) {
                return "{\"ok\":false,\"nativeVault\":true,\"hasKey\":false,\"connected\":false,\"error\":\"Android Keystore unavailable on this device.\"}";
            }
            return aiVault.toSafeJson().toString();
        }

        @JavascriptInterface public void saveAiConfig(String reqId, String provider, String endpoint, String model, String apiKey) {
            if (!isSafeReqId(reqId)) return;
            if (aiVault == null) { emitError("astraAiConfigResult", reqId, "Android Keystore unavailable."); return; }
            String p = AiHttpClient.normalizeProvider(provider);
            String ep = endpoint == null ? "" : endpoint.trim();
            String mod = model == null ? "" : model.trim();
            String epErr = AiHttpClient.validateEndpoint(ep);
            if (epErr != null) { emitError("astraAiConfigResult", reqId, epErr); return; }
            if (mod.isEmpty() || mod.length() > 120) { emitError("astraAiConfigResult", reqId, "Enter a valid model ID."); return; }
            aiIo.execute(() -> {
                JSONObject res;
                try {
                    aiVault.save(p, ep, mod, apiKey);
                    res = aiVault.toSafeJson();
                    res.put("reqId", reqId);
                } catch (Exception e) {
                    res = new JSONObject();
                    try {
                        res.put("reqId", reqId);
                        res.put("ok", false);
                        res.put("error", "Keystore save failed: " + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()));
                    } catch (JSONException ignored) { }
                }
                emitJs("astraAiConfigResult", res);
            });
        }

        @JavascriptInterface public void clearAiConfig(String reqId) {
            if (!isSafeReqId(reqId)) return;
            if (aiVault == null) { emitError("astraAiConfigResult", reqId, "Android Keystore unavailable."); return; }
            aiIo.execute(() -> {
                aiVault.clear();
                JSONObject res = aiVault.toSafeJson();
                try { res.put("reqId", reqId); } catch (JSONException ignored) { }
                emitJs("astraAiConfigResult", res);
            });
        }

        @JavascriptInterface public void testAiConnection(String reqId) {
            if (!isSafeReqId(reqId)) return;
            if (aiVault == null || !aiVault.hasKey()) {
                emitError("astraAiResult", reqId, "No API key saved in Android Keystore.");
                return;
            }
            aiIo.execute(() -> {
                JSONObject res = new JSONObject();
                try {
                    res.put("reqId", reqId);
                    res.put("kind", "test");
                    String key = aiVault.readApiKey();
                    String p = aiVault.getProvider();
                    String ep = aiVault.getEndpoint();
                    String m = aiVault.getModel();
                    AiHttpClient.Response r = AiHttpClient.post(
                        p, ep, m, key,
                        "Connection probe. Reply with exactly: OK",
                        "Ping", 32);
                    aiVault.setConnected(r.ok);
                    res.put("ok", r.ok);
                    res.put("provider", p);
                    res.put("model", m);
                    res.put("host", AiHttpClient.hostOf(ep));
                    res.put("statusCode", r.statusCode);
                    res.put("text", r.ok ? r.text : "");
                    res.put("usage", r.usage);
                    res.put("error", r.error);
                } catch (Exception e) {
                    try {
                        res.put("ok", false);
                        res.put("error", "Test failed: " + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()));
                    } catch (JSONException ignored) { }
                }
                emitJs("astraAiResult", res);
            });
        }

        @JavascriptInterface public void copyToClipboard(String reqId, String text) {
            if (!isSafeReqId(reqId)) return;
            runOnUiThread(() -> {
                JSONObject res = new JSONObject();
                try {
                    res.put("reqId", reqId);
                    res.put("kind", "write");
                    android.content.ClipboardManager cm = (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                    if (cm == null) {
                        res.put("ok", false);
                        res.put("error", "Clipboard service unavailable.");
                    } else {
                        String safe = text == null ? "" : text;
                        cm.setPrimaryClip(android.content.ClipData.newPlainText("Astra Codex", safe));
                        res.put("ok", true);
                    }
                } catch (Exception e) {
                    try { res.put("ok", false); res.put("error", e.getMessage() == null ? "Clipboard write failed." : e.getMessage()); } catch (JSONException ignored) { }
                }
                emitJs("astraClipboardResult", res);
            });
        }

        @JavascriptInterface public void readClipboard(String reqId) {
            if (!isSafeReqId(reqId)) return;
            runOnUiThread(() -> {
                JSONObject res = new JSONObject();
                try {
                    res.put("reqId", reqId);
                    res.put("kind", "read");
                    android.content.ClipboardManager cm = (android.content.ClipboardManager) getSystemService(CLIPBOARD_SERVICE);
                    if (cm == null || !cm.hasPrimaryClip()) {
                        res.put("ok", false);
                        res.put("error", "Clipboard is empty.");
                    } else {
                        android.content.ClipData clip = cm.getPrimaryClip();
                        CharSequence seq = (clip != null && clip.getItemCount() > 0) ? clip.getItemAt(0).coerceToText(MainActivity.this) : "";
                        String txt = seq == null ? "" : seq.toString();
                        if (txt.length() > 256 * 1024) txt = txt.substring(0, 256 * 1024);
                        res.put("ok", true);
                        res.put("text", txt);
                    }
                } catch (Exception e) {
                    try { res.put("ok", false); res.put("error", e.getMessage() == null ? "Clipboard read failed." : e.getMessage()); } catch (JSONException ignored) { }
                }
                emitJs("astraClipboardResult", res);
            });
        }

        @JavascriptInterface public void sendAiRequestWithAttachments(String reqId, String systemPrompt, String userPrompt, int maxTokens, String attachmentsJson) {
            if (!isSafeReqId(reqId)) return;
            if (aiVault == null || !aiVault.hasKey()) {
                emitError("astraAiResult", reqId, "AI provider is not connected. Configure your API key in Settings → AI Providers.");
                return;
            }
            if (attachmentsJson != null && attachmentsJson.length() > 4 * 1024 * 1024) {
                emitError("astraAiResult", reqId, "Attached images exceed 4 MiB transport limit.");
                return;
            }
            String safeSys = systemPrompt == null ? "" : systemPrompt.substring(0, Math.min(8000, systemPrompt.length()));
            String safeUser = userPrompt == null ? "" : userPrompt.substring(0, Math.min(96000, userPrompt.length()));
            aiIo.execute(() -> {
                JSONObject res = new JSONObject();
                try {
                    res.put("reqId", reqId);
                    res.put("kind", "chat");
                    org.json.JSONArray imgs = null;
                    if (attachmentsJson != null && !attachmentsJson.trim().isEmpty()) {
                        org.json.JSONArray raw = new org.json.JSONArray(attachmentsJson);
                        imgs = new org.json.JSONArray();
                        for (int i = 0; i < Math.min(4, raw.length()); i++) {
                            JSONObject it = raw.optJSONObject(i);
                            if (it == null) continue;
                            String mime = it.optString("mime", "");
                            String b64 = it.optString("base64", "");
                            if (AiHttpClient.isAllowedImageMime(mime) && !b64.isEmpty()) {
                                imgs.put(new JSONObject().put("mime", mime).put("base64", b64));
                            }
                        }
                    }
                    String key = aiVault.readApiKey();
                    String p = aiVault.getProvider();
                    String ep = aiVault.getEndpoint();
                    String m = aiVault.getModel();
                    AiHttpClient.Response r = AiHttpClient.post(p, ep, m, key, safeSys, safeUser, maxTokens, imgs);
                    if (r.ok) aiVault.setConnected(true);
                    res.put("ok", r.ok);
                    res.put("provider", p);
                    res.put("model", m);
                    res.put("host", AiHttpClient.hostOf(ep));
                    res.put("statusCode", r.statusCode);
                    res.put("text", r.text);
                    res.put("usage", r.usage);
                    res.put("error", r.error);
                } catch (Exception e) {
                    try {
                        res.put("ok", false);
                        res.put("error", "Request failed: " + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()));
                    } catch (JSONException ignored) { }
                }
                emitJs("astraAiResult", res);
            });
        }

        @JavascriptInterface public void sendAiRequest(String reqId, String systemPrompt, String userPrompt, int maxTokens) {
            if (!isSafeReqId(reqId)) return;
            if (aiVault == null || !aiVault.hasKey()) {
                emitError("astraAiResult", reqId, "AI provider is not connected. Configure your API key in Settings → AI Providers.");
                return;
            }
            String safeSys = systemPrompt == null ? "" : systemPrompt.substring(0, Math.min(8000, systemPrompt.length()));
            String safeUser = userPrompt == null ? "" : userPrompt.substring(0, Math.min(64000, userPrompt.length()));
            aiIo.execute(() -> {
                JSONObject res = new JSONObject();
                try {
                    res.put("reqId", reqId);
                    res.put("kind", "chat");
                    String key = aiVault.readApiKey();
                    String p = aiVault.getProvider();
                    String ep = aiVault.getEndpoint();
                    String m = aiVault.getModel();
                    AiHttpClient.Response r = AiHttpClient.post(p, ep, m, key, safeSys, safeUser, maxTokens);
                    if (r.ok) aiVault.setConnected(true);
                    res.put("ok", r.ok);
                    res.put("provider", p);
                    res.put("model", m);
                    res.put("host", AiHttpClient.hostOf(ep));
                    res.put("statusCode", r.statusCode);
                    res.put("text", r.text);
                    res.put("usage", r.usage);
                    res.put("error", r.error);
                } catch (Exception e) {
                    try {
                        res.put("ok", false);
                        res.put("error", "Request failed: " + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()));
                    } catch (JSONException ignored) { }
                }
                emitJs("astraAiResult", res);
            });
        }

        @JavascriptInterface public String getNotificationStatus() {
            JSONObject out = new JSONObject();
            try {
                boolean allowed = canPostSystemNotifications();
                out.put("ok", true);
                out.put("sdk", Build.VERSION.SDK_INT);
                out.put("granted", allowed);
                out.put("needsRuntimePrompt", Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !allowed);
            } catch (JSONException ignored) { }
            return out.toString();
        }

        @JavascriptInterface public void requestFirstLaunchNotificationPermission() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return;
                SharedPreferences prefs = getSharedPreferences("astra_onboarding", MODE_PRIVATE);
                if (prefs.getBoolean("notification_prompted", false)) return;
                if (!prefs.edit().putBoolean("notification_prompted", true).commit()) return;
                requestNotificationPermission();
            });
        }

        @JavascriptInterface public void requestNotificationPermission() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    if (checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                        == PackageManager.PERMISSION_GRANTED) {
                        JSONObject res = new JSONObject();
                        try { res.put("granted", true); res.put("already", true); } catch (JSONException ignored) { }
                        emitJs("astraNotificationPermissionResult", res);
                    } else {
                        requestPermissions(new String[]{ android.Manifest.permission.POST_NOTIFICATIONS }, REQ_NOTIF_PERM);
                    }
                } else {
                    JSONObject res = new JSONObject();
                    try { res.put("granted", canPostSystemNotifications()); res.put("legacy", true); } catch (JSONException ignored) { }
                    emitJs("astraNotificationPermissionResult", res);
                }
            });
        }

        @JavascriptInterface public void openNotificationSettings() {
            runOnUiThread(() -> {
                try {
                    Intent i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                        .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName());
                    startActivity(i);
                } catch (ActivityNotFoundException ignored) {
                    try {
                        Intent fallback = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                            Uri.fromParts("package", getPackageName(), null));
                        startActivity(fallback);
                    } catch (ActivityNotFoundException ignored2) { }
                }
            });
        }

        @JavascriptInterface public boolean postSystemNotification(String notifId, String category, String title, String message) {
            if (!canPostSystemNotifications()) return false;
            String ch = resolveChannelId(category);
            String safeTitle = clampPublicText(title, 64, "Astra Codex");
            String safeMsg = clampPublicText(message, 140, "Task updated.");
            int intId = (notifId == null ? safeTitle : notifId).hashCode() & 0x7fffffff;
            try {
                NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
                if (nm == null) return false;
                Intent launch = new Intent(MainActivity.this, MainActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                PendingIntent pi = PendingIntent.getActivity(
                    MainActivity.this, 0, launch,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
                Notification.Builder b = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O)
                    ? new Notification.Builder(MainActivity.this, ch)
                    : new Notification.Builder(MainActivity.this);
                b.setSmallIcon(R.mipmap.ic_launcher)
                    .setContentTitle(safeTitle)
                    .setContentText(safeMsg)
                    .setAutoCancel(true)
                    .setVisibility(Notification.VISIBILITY_PRIVATE)
                    .setContentIntent(pi);
                nm.notify(intId, b.build());
                return true;
            } catch (Exception ignored) {
                return false;
            }
        }
    }

    private static String clampPublicText(String raw, int max, String fallback) {
        if (raw == null) return fallback;
        String clean = raw.replaceAll("[\\r\\n\\t]+", " ").trim();
        if (clean.isEmpty()) return fallback;
        return clean.length() > max ? clean.substring(0, max - 1) + "…" : clean;
    }

    private static String resolveChannelId(String category) {
        if ("ai".equals(category)) return "astra_ai_tasks";
        if ("runtime".equals(category)) return "astra_runtime_builds";
        if ("extensions".equals(category)) return "astra_extensions";
        if ("study".equals(category)) return "astra_study_timer";
        return "astra_workspace";
    }

    private boolean canPostSystemNotifications() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (nm == null) return false;
        if (!nm.areNotificationsEnabled()) return false;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED;
        }
        return true;
    }

    private void ensureNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        try {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm == null) return;
            nm.createNotificationChannel(new NotificationChannel("astra_ai_tasks", "AI Tasks", NotificationManager.IMPORTANCE_DEFAULT));
            nm.createNotificationChannel(new NotificationChannel("astra_runtime_builds", "Runtime & Builds", NotificationManager.IMPORTANCE_DEFAULT));
            nm.createNotificationChannel(new NotificationChannel("astra_extensions", "Extensions", NotificationManager.IMPORTANCE_LOW));
            nm.createNotificationChannel(new NotificationChannel("astra_workspace", "Workspace", NotificationManager.IMPORTANCE_LOW));
            nm.createNotificationChannel(new NotificationChannel("astra_study_timer", "Study Timer", NotificationManager.IMPORTANCE_DEFAULT));
        } catch (Exception ignored) { }
    }

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == REQ_NOTIF_PERM) {
            boolean granted = grantResults != null && grantResults.length > 0
                && grantResults[0] == PackageManager.PERMISSION_GRANTED;
            JSONObject res = new JSONObject();
            try {
                res.put("granted", granted);
                res.put("deniedPermanently", !granted && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                    && !shouldShowRequestPermissionRationale(android.Manifest.permission.POST_NOTIFICATIONS));
            } catch (JSONException ignored) { }
            emitJs("astraNotificationPermissionResult", res);
        }
    }

    private void emitError(String fnName, String reqId, String msg) {
        JSONObject res = new JSONObject();
        try { res.put("reqId", reqId); res.put("ok", false); res.put("error", msg); } catch (JSONException ignored) { }
        emitJs(fnName, res);
    }

    private void savePersistedTree(Uri treeUri, String rootName) {
        if (treeUri == null) return;
        SharedPreferences prefs = getSharedPreferences(WS_PREFS, MODE_PRIVATE);
        String uriStr = treeUri.toString();
        String safeName = (rootName == null || rootName.trim().isEmpty()) ? "Workspace" : rootName.trim();
        JSONArray next = new JSONArray();
        try {
            JSONObject cur = new JSONObject();
            cur.put("treeUri", uriStr);
            cur.put("name", safeName);
            cur.put("ts", System.currentTimeMillis());
            next.put(cur);
            JSONArray old = new JSONArray(prefs.getString(KEY_RECENT_TREES, "[]"));
            for (int i = 0; i < old.length() && next.length() < 8; i++) {
                JSONObject o = old.optJSONObject(i);
                if (o != null && !uriStr.equals(o.optString("treeUri"))) next.put(o);
            }
        } catch (JSONException ignored) { }
        prefs.edit()
            .putString(KEY_TREE_URI, uriStr)
            .putString(KEY_ROOT_NAME, safeName)
            .putString(KEY_RECENT_TREES, next.toString())
            .apply();
    }

    private JSONObject buildPersistedWorkspaceJson() {
        JSONObject out = new JSONObject();
        try {
            SharedPreferences prefs = getSharedPreferences(WS_PREFS, MODE_PRIVATE);
            String savedUri = prefs.getString(KEY_TREE_URI, "");
            String savedName = prefs.getString(KEY_ROOT_NAME, "");
            List<UriPermission> perms = getContentResolver().getPersistedUriPermissions();
            boolean hasGrant = false, canRead = false, canWrite = false;
            String matchedUri = savedUri;
            // Match saved URI first; if missing, check any valid persisted tree URI
            if (savedUri != null && !savedUri.isEmpty()) {
                for (UriPermission p : perms) {
                    if (savedUri.equals(p.getUri().toString())) {
                        hasGrant = true;
                        canRead = p.isReadPermission();
                        canWrite = p.isWritePermission();
                        break;
                    }
                }
            }
            if (!hasGrant) {
                for (UriPermission p : perms) {
                    if (p.isReadPermission() && DocumentsContract.isTreeUri(p.getUri())) {
                        matchedUri = p.getUri().toString();
                        hasGrant = true;
                        canRead = p.isReadPermission();
                        canWrite = p.isWritePermission();
                        break;
                    }
                }
            }
            out.put("ok", true);
            out.put("hasGrant", hasGrant);
            out.put("canRead", canRead);
            out.put("canWrite", canWrite);
            out.put("treeUri", matchedUri == null ? "" : matchedUri);
            out.put("rootName", savedName == null ? "" : savedName);
            out.put("recentTrees", new JSONArray(prefs.getString(KEY_RECENT_TREES, "[]")));
        } catch (Exception e) {
            try { out.put("ok", false); out.put("hasGrant", false); out.put("error", e.getMessage()); } catch (JSONException ignored) { }
        }
        return out;
    }

    private void loadTree(String reqId, Uri treeUri) {
        JSONObject res = new JSONObject();
        try {
            res.put("reqId", reqId);
            String rootDocId = DocumentsContract.getTreeDocumentId(treeUri);
            Uri rootDocUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, rootDocId);
            String rootName = queryDisplayName(rootDocUri);
            JSONArray folders = new JSONArray();
            JSONArray files = new JSONArray();
            walkTree(treeUri, rootDocId, "", 0, folders, files, new int[]{0});
            savePersistedTree(treeUri, rootName);
            res.put("ok", true);
            res.put("treeUri", treeUri.toString());
            res.put("name", rootName);
            res.put("folders", folders);
            res.put("files", files);
        } catch (SecurityException se) {
            try {
                res.put("ok", false);
                res.put("permissionRevoked", true);
                res.put("error", "Folder permission was revoked or unavailable. Use Open Folder to grant access again.");
            } catch (JSONException ignored) { }
        } catch (Exception e) {
            try { res.put("ok", false); res.put("error", e.getMessage()); } catch (JSONException ignored) { }
        }
        emitJs("astraOpenFolderResult", res);
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        if (uri != null && !"content".equals(uri.getScheme())) uri = null;

        if (request == OPEN_PICKER && chooser != null) {
            ValueCallback<Uri[]> cb = chooser;
            chooser = null;
            java.util.ArrayList<Uri> picked = new java.util.ArrayList<>();
            if (result == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    android.content.ClipData clip = data.getClipData();
                    int lim = Math.min(8, clip.getItemCount());
                    for (int i = 0; i < lim; i++) {
                        Uri u = clip.getItemAt(i).getUri();
                        if (u != null && "content".equals(u.getScheme())) picked.add(u);
                    }
                } else if (uri != null) {
                    picked.add(uri);
                }
            }
            cb.onReceiveValue(picked.isEmpty() ? null : picked.toArray(new Uri[0]));
        } else if (request == SAVE_COPY && pendingSaveCopy != null) {
            Draft draft = pendingSaveCopy;
            pendingSaveCopy = null;
            if (uri == null) { replySaveCopy(draft, false); return; }
            Uri picked = uri;
            saving = true;
            io.execute(() -> {
                try (OutputStream out = getContentResolver().openOutputStream(picked, "w")) {
                    if (out != null) { out.write(draft.bytes); out.flush(); }
                    else throw new IOException();
                } catch (IOException | SecurityException ignored) {
                    runOnUiThread(() -> finishSaveCopy(draft, false));
                    return;
                }
                runOnUiThread(() -> finishSaveCopy(draft, true));
            });
        } else if (request == OPEN_DOC && pendingOpenReqId != null) {
            String reqId = pendingOpenReqId;
            pendingOpenReqId = null;
            if (uri == null) { emitError("astraOpenFileResult", reqId, "Canceled"); return; }
            Uri picked = uri;
            persistUriGrant(picked, data);
            io.execute(() -> {
                JSONObject res = new JSONObject();
                try {
                    res.put("reqId", reqId);
                    res.put("ok", true);
                    res.put("uri", picked.toString());
                    res.put("name", queryDisplayName(picked));
                    int flags = queryFlags(picked);
                    res.put("writable", (flags & DocumentsContract.Document.FLAG_SUPPORTS_WRITE) != 0);
                    res.put("text", readUtf8Bounded(picked, MAX_FILE));
                } catch (Exception e) {
                    try { res.put("ok", false); res.put("error", e.getMessage()); } catch (JSONException ignored) { }
                }
                emitJs("astraOpenFileResult", res);
            });
        } else if (request == OPEN_TREE && pendingTreeReqId != null) {
            String reqId = pendingTreeReqId;
            pendingTreeReqId = null;
            if (uri == null) { emitError("astraOpenFolderResult", reqId, "Canceled"); return; }
            Uri picked = uri;
            persistUriGrant(picked, data);
            io.execute(() -> loadTree(reqId, picked));
        }
    }

    private void persistUriGrant(Uri uri, Intent data) {
        if (data == null) return;
        int raw = data.getFlags();
        boolean read = (raw & Intent.FLAG_GRANT_READ_URI_PERMISSION) != 0;
        boolean write = (raw & Intent.FLAG_GRANT_WRITE_URI_PERMISSION) != 0;
        try {
            if (read && write) {
                getContentResolver().takePersistableUriPermission(
                    uri, Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            } else if (read) {
                getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
            } else if (write) {
                getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            }
        } catch (SecurityException ignored) { }
    }

    private void finishSaveCopy(Draft draft, boolean ok) {
        saving = false;
        replySaveCopy(draft, ok);
    }

    private void replySaveCopy(Draft draft, boolean ok) {
        if (web == null || !PAGE.equals(web.getUrl())) return;
        web.evaluateJavascript("window.novaSaveResult && window.novaSaveResult("
            + JSONObject.quote(draft.id) + "," + JSONObject.quote(draft.text) + "," + ok + ")", null);
    }

    @Override protected void onDestroy() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && backCallback != null) {
            Api33Back.unregister(this, backCallback);
            backCallback = null;
        }
        if (chooser != null) { chooser.onReceiveValue(null); chooser = null; }
        io.shutdown();
        aiIo.shutdown();
        if (web != null) { web.removeJavascriptInterface("NovaAndroid"); web.destroy(); web = null; }
        super.onDestroy();
    }
}
