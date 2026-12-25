package io.github.ushaochn.junqi;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Collections;

public final class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";
    private WebView board;

    private static String mime(String path) {
        if (path.endsWith(".js") || path.endsWith(".mjs")) return "text/javascript";
        if (path.endsWith(".svg")) return "image/svg+xml";
        if (path.endsWith(".woff2")) return "font/woff2";
        String type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(
            MimeTypeMap.getFileExtensionFromUrl(path));
        return type != null ? type : "application/octet-stream";
    }

    private final WebViewClient local = new WebViewClient() {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !HOME.equals(request.getUrl().toString());
        }
        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            String path = url.getPath();
            if ("https".equals(url.getScheme()) && HOST.equals(url.getAuthority()) &&
                    path != null && path.startsWith("/") && !path.contains("..")) {
                try {
                    return new WebResourceResponse(mime(path), null, 200, "OK",
                        Collections.singletonMap("Cache-Control", "no-store"),
                        getAssets().open(path.substring(1)));
                } catch (IOException missing) { /* deny requests outside the bundle */ }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null,
                new ByteArrayInputStream(new byte[0]));
        }
    };

    @SuppressLint("SetJavaScriptEnabled")
    @Override protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        FrameLayout frame = new FrameLayout(this);
        if (Build.VERSION.SDK_INT >= 35) {
            frame.setOnApplyWindowInsetsListener(new View.OnApplyWindowInsetsListener() {
                @Override public WindowInsets onApplyWindowInsets(View v, WindowInsets windowInsets) {
                    Insets safe = windowInsets.getInsets(WindowInsets.Type.systemBars() |
                        WindowInsets.Type.displayCutout());
                    v.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                    return WindowInsets.CONSUMED;
                }
            });
        }
        board = new WebView(this);
        WebSettings settings = board.getSettings();
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccess(false);
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        board.setWebViewClient(local);
        frame.addView(board);
        setContentView(frame);
        board.loadUrl(HOME);
    }

    @Override protected void onPause() { board.onPause(); super.onPause(); }
    @Override protected void onResume() { super.onResume(); board.onResume(); }
    @Override protected void onDestroy() {
        ((FrameLayout) board.getParent()).removeView(board);
        board.destroy();
        super.onDestroy();
    }
}
