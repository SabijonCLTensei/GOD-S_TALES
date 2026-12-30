package com.godstales.app;

import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.BridgeWebChromeClient;
import com.getcapacitor.BridgeWebViewClient;

public class MainActivity extends BridgeActivity {
    private ValueCallback<Uri[]> pendingFilePathCallback;
    private ActivityResultLauncher<Intent> galleryPickerLauncher;

    private static final String ANDROID_SHIM_JS =
        "(function(){"
        + "if(window.__gtAndroidShimApplied)return;window.__gtAndroidShimApplied=true;"
        + "if(window.GTAndroidBridge){"
        + "  navigator.share=function(data){"
        + "    try{"
        + "      var d=data||{};"
        + "      window.GTAndroidBridge.share(String(d.title||'GOD\\'S TALES'),String(d.text||''),String(d.url||''));"
        + "      return Promise.resolve();"
        + "    }catch(e){return Promise.reject(e);}"
        + "  };"
        + "}"
        + "document.addEventListener('focusin',function(e){"
        + "  var t=e.target;"
        + "  if(!t)return;"
        + "  var tag=(t.tagName||'').toUpperCase();"
        + "  if(tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'){"
        + "    setTimeout(function(){try{t.scrollIntoView({block:'center',behavior:'smooth'});}catch(_){}},260);"
        + "  }"
        + "});"
        + "})();";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        galleryPickerLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                if (pendingFilePathCallback == null) return;
                Uri[] results = null;
                if (result.getResultCode() == RESULT_OK && result.getData() != null) {
                    Intent data = result.getData();
                    if (data.getData() != null) {
                        results = new Uri[]{ data.getData() };
                    } else if (data.getClipData() != null && data.getClipData().getItemCount() > 0) {
                        int count = data.getClipData().getItemCount();
                        results = new Uri[count];
                        for (int i = 0; i < count; i++) {
                            results[i] = data.getClipData().getItemAt(i).getUri();
                        }
                    }
                }
                pendingFilePathCallback.onReceiveValue(results);
                pendingFilePathCallback = null;
            }
        );

        super.onCreate(savedInstanceState);

        WebView webView = getBridge().getWebView();
        webView.addJavascriptInterface(new ShareBridge(), "GTAndroidBridge");

        getBridge().setWebViewClient(new BridgeWebViewClient(getBridge()) {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (handleFacebookIntent(uri)) {
                    return true;
                }
                return super.shouldOverrideUrlLoading(view, request);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                view.evaluateJavascript(ANDROID_SHIM_JS, null);
            }
        });

        webView.setWebChromeClient(new BridgeWebChromeClient(getBridge()) {
            @Override
            public boolean onShowFileChooser(
                WebView webView,
                ValueCallback<Uri[]> filePathCallback,
                FileChooserParams fileChooserParams
            ) {
                boolean wantsImage = false;
                if (fileChooserParams != null && fileChooserParams.getAcceptTypes() != null) {
                    for (String type : fileChooserParams.getAcceptTypes()) {
                        if (type != null && (type.toLowerCase().contains("image") || type.equalsIgnoreCase(".png") || type.equalsIgnoreCase(".jpg") || type.equalsIgnoreCase(".jpeg") || type.equalsIgnoreCase(".webp"))) {
                            wantsImage = true;
                            break;
                        }
                    }
                }
                if (wantsImage) {
                    if (pendingFilePathCallback != null) {
                        pendingFilePathCallback.onReceiveValue(null);
                    }
                    pendingFilePathCallback = filePathCallback;
                    try {
                        Intent pickIntent = new Intent(Intent.ACTION_PICK, MediaStore.Images.Media.EXTERNAL_CONTENT_URI);
                        pickIntent.setType("image/*");
                        galleryPickerLauncher.launch(pickIntent);
                        return true;
                    } catch (ActivityNotFoundException e) {
                        pendingFilePathCallback = null;
                    }
                }
                return super.onShowFileChooser(webView, filePathCallback, fileChooserParams);
            }
        });

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView wv = getBridge().getWebView();
                if (wv != null && wv.canGoBack()) {
                    wv.goBack();
                    return;
                }
                new AlertDialog.Builder(MainActivity.this)
                    .setTitle("Exit GOD'S TALES?")
                    .setMessage("Do you want to close GOD'S TALES?")
                    .setNegativeButton("Cancel", null)
                    .setPositiveButton("Exit", (dialog, which) -> finish())
                    .show();
            }
        });
    }

    private boolean handleFacebookIntent(Uri uri) {
        if (uri == null) return false;
        String scheme = uri.getScheme() == null ? "" : uri.getScheme().toLowerCase();
        String host = uri.getHost() == null ? "" : uri.getHost().toLowerCase();
        boolean isFacebook = "fb".equals(scheme)
            || host.equals("facebook.com")
            || host.endsWith(".facebook.com")
            || host.equals("fb.me");
        if (!isFacebook) return false;

        try {
            if (isPackageInstalled("com.facebook.katana") && !"fb".equals(scheme)) {
                Intent appIntent = new Intent(Intent.ACTION_VIEW, uri);
                appIntent.setPackage("com.facebook.katana");
                startActivity(appIntent);
                return true;
            }
        } catch (ActivityNotFoundException ignored) {
        }

        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri));
            return true;
        } catch (ActivityNotFoundException ignored) {
            return false;
        }
    }

    private boolean isPackageInstalled(String pkg) {
        try {
            getPackageManager().getPackageInfo(pkg, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    public class ShareBridge {
        @JavascriptInterface
        public void share(String title, String text, String url) {
            runOnUiThread(() -> {
                StringBuilder body = new StringBuilder();
                if (text != null && !text.trim().isEmpty()) {
                    body.append(text.trim());
                }
                if (url != null && !url.trim().isEmpty()) {
                    if (body.length() > 0) body.append("\n");
                    body.append(url.trim());
                }
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_SUBJECT, title == null ? "GOD'S TALES" : title);
                send.putExtra(Intent.EXTRA_TEXT, body.toString());
                startActivity(Intent.createChooser(send, title == null ? "Share via" : title));
            });
        }
    }
}
