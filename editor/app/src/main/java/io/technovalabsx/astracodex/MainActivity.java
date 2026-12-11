package io.technovalabsx.astracodex;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.Collections;
import java.util.HashMap;
import java.util.Objects;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
    private static final String PAGE = "https://novacodex.invalid/index.html";
    private static final int OPEN = 41, SAVE = 42, MAX = 256 * 1024;
    private static final Map<String,String> ASSETS;
    static {
        Map<String,String> files = new HashMap<>();
        files.put("/index.html","text/html");
        files.put("/editor.mjs","application/javascript");
        files.put("/desktop.mjs","application/javascript");
        files.put("/local-git.mjs","application/javascript");
        files.put("/toolkit.mjs","application/javascript");
        files.put("/toolkit-ui.mjs","application/javascript");
        files.put("/lab-core.mjs","application/javascript");
        files.put("/lab-ui.mjs","application/javascript");
        files.put("/design-kit.mjs","application/javascript");
        files.put("/design/icons/manifest.json","application/json");
        files.put("/design/colors.json","application/json");
        files.put("/style.css","text/css");
        files.put("/logo.png","image/png");
        ASSETS = Collections.unmodifiableMap(files);
    }
    private final ExecutorService writer = Executors.newSingleThreadExecutor();
    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private Draft pending;
    private boolean saving;
    private static final class Draft {
        final String id, text;
        final byte[] bytes;
        Draft(String id, String text, byte[] bytes) { this.id=id; this.text=text; this.bytes=bytes; }
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        setContentView(web);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(true);
        web.getSettings().setSupportMultipleWindows(false);
        web.getSettings().setJavaScriptCanOpenWindowsAutomatically(false);
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return !request.isForMainFrame() || !PAGE.equals(request.getUrl().toString());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri u = request.getUrl();
                String path = u.getPath()==null?"":u.getPath();
                String mime = path.matches("/design/icons/svg/[a-z0-9-]+\\.svg") ? "image/svg+xml" : ASSETS.get(path);
                if (!"https".equals(u.getScheme()) || !"novacodex.invalid".equals(u.getAuthority())
                    || !Objects.equals(u.getEncodedPath(),u.getPath()) || u.getQuery()!=null
                    || !"GET".equals(request.getMethod()) || mime==null) {
                    return unavailable();
                }
                try {
                    return new WebResourceResponse(mime, mime.equals("image/png")?null:"UTF-8",
                        getAssets().open("editor"+u.getPath()));
                } catch (IOException ignored) { return unavailable(); }
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb,
                                                        FileChooserParams params) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = cb;
                Intent open = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try { startActivityForResult(open, OPEN); }
                catch (ActivityNotFoundException ex) { chooser = null; cb.onReceiveValue(null); }
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "NovaAndroid");
        web.loadUrl(PAGE);
    }

    private WebResourceResponse unavailable() {
        return new WebResourceResponse("text/plain", "UTF-8", 403, "Not available",
            Collections.singletonMap("Cache-Control","no-store"), new ByteArrayInputStream(new byte[0]));
    }

    private final class Bridge {
        @JavascriptInterface public void saveCopy(String id, String fileName, String text) {
            if (id == null || !id.matches("[A-Za-z0-9.-]{1,80}") || fileName == null
                    || text == null) return;
            int allowed = "lab-export".equals(id) ? 1024 * 1024 : MAX;
            if (text.length() > allowed) return;
            byte[] data = text.getBytes(StandardCharsets.UTF_8);
            if (data.length > allowed) return;
            String safeName = fileName.substring(0, Math.min(110,fileName.length()))
                .replaceAll("[^\\p{L}\\p{N} ._-]", "_").trim();
            if (safeName.isEmpty() || safeName.equals(".") || safeName.equals("..")) safeName = "Untitled.txt";
            String title = safeName;
            runOnUiThread(() -> {
                if (web == null || !PAGE.equals(web.getUrl()) || pending != null || saving) return;
                pending = new Draft(id,text,data);
                Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType(title.endsWith(".json")?"application/json":"text/plain")
                    .putExtra(Intent.EXTRA_TITLE,title);
                try { startActivityForResult(save,SAVE); }
                catch (ActivityNotFoundException ex) {
                    Draft draft=pending; pending=null; reply(draft,false);
                }
            });
        }
    }

    @Override protected void onActivityResult(int request,int result,Intent data) {
        super.onActivityResult(request,result,data);
        Uri uri = result==RESULT_OK&&data!=null?data.getData():null;
        if(uri!=null&&!"content".equals(uri.getScheme())) uri=null;
        if(request==OPEN && chooser!=null){
            ValueCallback<Uri[]> cb=chooser;chooser=null;
            cb.onReceiveValue(uri!=null?new Uri[]{uri}:null);
        } else if(request==SAVE && pending!=null){
            Draft draft=pending;pending=null;
            if(uri==null){reply(draft,false);return;}
            Uri picked=uri;
            saving=true;
            writer.execute(() -> {
                try (OutputStream out=getContentResolver().openOutputStream(picked,"w")) {
                    if (out!=null) {out.write(draft.bytes);out.flush();}
                    else throw new IOException();
                } catch (IOException | SecurityException ignored) { runOnUiThread(() -> finishSave(draft,false));return; }
                runOnUiThread(() -> finishSave(draft,true));
            });
        }
    }
    private void finishSave(Draft draft, boolean ok) {saving=false;reply(draft,ok);}
    private void reply(Draft draft, boolean ok) {
        if(web==null || !PAGE.equals(web.getUrl()))return;
        web.evaluateJavascript("window.novaSaveResult("+JSONObject.quote(draft.id)+","
            +JSONObject.quote(draft.text)+","+ok+")",null);
    }
    @Override protected void onDestroy() {
        if(chooser!=null){chooser.onReceiveValue(null);chooser=null;}
        writer.shutdown();
        if(web!=null){web.removeJavascriptInterface("NovaAndroid");web.destroy();web=null;}
        super.onDestroy();
    }
}
