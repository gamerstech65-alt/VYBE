package com.gamerstech65.vybe;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import com.google.firebase.messaging.FirebaseMessaging;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;

public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String LIVE = "https://getvybe.pages.dev/";
    private static final String BUNDLED = "https://" + HOST + "/index.html";
    private WebView web;
    private boolean usingBundled = false;
    private ValueCallback<Uri[]> fileCallback;
    private PermissionRequest pendingPermission;
    private static final int PICK_FILES = 1, MEDIA_PERMISSIONS = 2, NOTIFICATION_PERMISSION = 3;

    private class NativeBridge {
        @JavascriptInterface public String getFcmToken() {
            return getSharedPreferences("vybe_push", MODE_PRIVATE).getString("fcm_token", "");
        }
    }

    private static String androidPermission(String resource) {
        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) return android.Manifest.permission.RECORD_AUDIO;
        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) return android.Manifest.permission.CAMERA;
        return null;
    }

    private void answerPermission(PermissionRequest request) {
        java.util.List<String> allowed = new java.util.ArrayList<>();
        for (String res : request.getResources()) {
            String p = androidPermission(res);
            if (p != null && checkSelfPermission(p) == android.content.pm.PackageManager.PERMISSION_GRANTED) allowed.add(res);
        }
        if (allowed.isEmpty()) request.deny(); else request.grant(allowed.toArray(new String[0]));
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        if (code == NOTIFICATION_PERMISSION) return;
        if (code == MEDIA_PERMISSIONS && pendingPermission != null) {
            answerPermission(pendingPermission);
            pendingPermission = null;
        }
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code != PICK_FILES || fileCallback == null) return;
        Uri[] uris = null;
        if (result == RESULT_OK && data != null) {
            if (data.getClipData() != null) {
                uris = new Uri[data.getClipData().getItemCount()];
                for (int i = 0; i < uris.length; i++) uris[i] = data.getClipData().getItemAt(i).getUri();
            } else if (data.getData() != null) {
                uris = new Uri[]{data.getData()};
            }
        }
        fileCallback.onReceiveValue(uris);
        fileCallback = null;
    }

    private static boolean isLive(Uri u) {
        return "https".equals(u.getScheme()) && "getvybe.pages.dev".equals(u.getHost());
    }

    private void fallBack(WebResourceRequest r) {
        if (usingBundled || !r.isForMainFrame() || !isLive(r.getUrl())) return;
        usingBundled = true;
        web.post(() -> web.loadUrl(BUNDLED));
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(0xFF120A26);
        FrameLayout root = new FrameLayout(this);
        root.setFitsSystemWindows(true);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setSupportMultipleWindows(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.addJavascriptInterface(new NativeBridge(), "VybeNative");
        web.setOverScrollMode(android.view.View.OVER_SCROLL_NEVER);
        FirebaseMessaging.getInstance().getToken().addOnSuccessListener(token ->
                getSharedPreferences("vybe_push", MODE_PRIVATE).edit().putString("fcm_token", token).apply());
        if (android.os.Build.VERSION.SDK_INT >= 33 && checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{android.Manifest.permission.POST_NOTIFICATIONS}, NOTIFICATION_PERMISSION);
        }
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                boolean video = false;
                for (String type : params.getAcceptTypes()) if (type != null && type.startsWith("video")) video = true;
                i.setType(video ? "video/*" : "image/*");
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try {
                    startActivityForResult(i, PICK_FILES);
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
                return true;
            }

            @Override
            public void onPermissionRequest(PermissionRequest request) {
                runOnUiThread(() -> {
                    String host = request.getOrigin().getHost();
                    if (!HOST.equals(host) && !"getvybe.pages.dev".equals(host)) { request.deny(); return; }
                    java.util.List<String> missing = new java.util.ArrayList<>();
                    for (String res : request.getResources()) {
                        String p = androidPermission(res);
                        if (p != null && checkSelfPermission(p) != android.content.pm.PackageManager.PERMISSION_GRANTED) missing.add(p);
                    }
                    if (missing.isEmpty()) { answerPermission(request); return; }
                    if (pendingPermission != null) pendingPermission.deny();
                    pendingPermission = request;
                    requestPermissions(missing.toArray(new String[0]), MEDIA_PERMISSIONS);
                });
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                String path = u.getPath();
                if (path == null || path.equals("/")) path = "/index.html";
                String lower = path.toLowerCase(java.util.Locale.ROOT);
                String mime = lower.endsWith(".js") ? "text/javascript"
                        : lower.endsWith(".css") ? "text/css"
                        : lower.endsWith(".json") ? "application/json"
                        : lower.endsWith(".svg") ? "image/svg+xml"
                        : lower.endsWith(".png") ? "image/png"
                        : lower.endsWith(".jpg") || lower.endsWith(".jpeg") ? "image/jpeg"
                        : lower.endsWith(".webp") ? "image/webp"
                        : lower.endsWith(".woff2") ? "font/woff2"
                        : lower.endsWith(".woff") ? "font/woff"
                        : lower.endsWith(".ttf") ? "font/ttf" : "text/html";
                try {
                    return new WebResourceResponse(mime, "utf-8", getAssets().open("www" + path));
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                            null, new ByteArrayInputStream(new byte[0]));
                }
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                fallBack(r);
            }

            @Override
            public void onReceivedHttpError(WebView v, WebResourceRequest r, WebResourceResponse e) {
                fallBack(r);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost()) || isLive(u)) return false;
                String scheme = u.getScheme();
                if (r.isForMainFrame() && ("https".equals(scheme) || "http".equals(scheme))) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) {}
                }
                return true;
            }
        });
        if (state == null || web.restoreState(state) == null) {
            // Load the live website first so the website and APK always run the same
            // deployed frontend and share the same Supabase-backed experience.
            // If the live site cannot be reached, fallBack() loads the bundled copy.
            usingBundled = false;
            web.loadUrl(LIVE);
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
}
