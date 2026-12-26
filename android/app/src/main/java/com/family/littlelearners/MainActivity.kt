package com.family.littlelearners

import android.annotation.SuppressLint
import android.app.ActivityManager
import android.content.pm.ApplicationInfo
import android.os.Bundle
import android.view.WindowManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader

/** Runs the game full screen from the files inside the app. Nothing is loaded from the internet. */
class MainActivity : ComponentActivity() {
    private lateinit var web: WebView

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        // the back gesture does nothing: a stray swipe must not end the game
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) { override fun handleOnBackPressed() {} })
        start()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun start() {
        val files = WebViewAssetLoader.Builder().addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        WebView.setWebContentsDebuggingEnabled(applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0)
        web = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true            // stickers, photos and settings
            settings.mediaPlaybackRequiresUserGesture = false
            settings.textZoom = 100                      // ignore the tablet's font-size setting
            settings.setSupportZoom(false)
            isHapticFeedbackEnabled = false
            setOnLongClickListener { true }              // no text-selection popups under a resting finger
            overScrollMode = WebView.OVER_SCROLL_NEVER
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(view: WebView, req: WebResourceRequest): WebResourceResponse? {
                    if (req.url.path == "/quit-app") {   // the grown-ups' Quit button (engine/ui.js)
                        runOnUiThread { quit() }
                        return WebResourceResponse("text/plain", "utf-8", "bye".byteInputStream())
                    }
                    return files.shouldInterceptRequest(req.url)?.also { r ->
                        // module scripts are refused without a JavaScript type; some tablets don't know these endings
                        when (req.url.lastPathSegment?.substringAfterLast('.')) {
                            "js", "mjs" -> r.mimeType = "text/javascript"
                            "json" -> r.mimeType = "application/json"
                            "ogg" -> r.mimeType = "audio/ogg"
                            "glb" -> r.mimeType = "model/gltf-binary"
                        }
                    }
                }
                override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest) = true
                // if the tablet runs short of memory and stops the page, start again instead of closing
                override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                    view.destroy(); start(); return true
                }
            }
        }
        setContentView(web)
        hideBars()
        web.loadUrl("https://appassets.androidplatform.net/index.html")
    }

    private fun quit() {
        val pinned = getSystemService(ActivityManager::class.java).lockTaskModeState != ActivityManager.LOCK_TASK_MODE_NONE
        if (pinned) {   // Android will not let a pinned app close itself
            Toast.makeText(this, "This app is pinned. Unpin it first: hold Back and Overview, or swipe up and hold.", Toast.LENGTH_LONG).show()
            web.evaluateJavascript("document.querySelector('#pp-quit').textContent = 'Quit app'", null)
            return
        }
        finishAndRemoveTask()
    }

    private fun hideBars() = WindowInsetsControllerCompat(window, window.decorView).run {
        hide(WindowInsetsCompat.Type.systemBars())
        systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) { super.onWindowFocusChanged(hasFocus); if (hasFocus) hideBars() }
    override fun onPause() { super.onPause(); web.onPause() }   // silence when she leaves the app
    override fun onDestroy() { web.destroy(); super.onDestroy() }
    override fun onResume() { super.onResume(); web.onResume() }
}
