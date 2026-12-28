package com.reikatari.stormmultimedia

import android.annotation.SuppressLint
import android.app.ActivityManager
import android.app.UiModeManager
import android.content.Context
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import androidx.core.content.pm.PackageInfoCompat
import androidx.core.view.ViewCompat
import android.graphics.Color
import android.net.Uri
import android.net.http.SslError
import android.os.Bundle
import android.view.View
import android.view.ViewGroup
import android.webkit.SslErrorHandler
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLDecoder
import java.net.URLEncoder
import java.security.SecureRandom
import java.security.cert.X509Certificate
import java.util.Collections
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import javax.net.ssl.HostnameVerifier
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSession
import javax.net.ssl.TrustManager
import javax.net.ssl.X509TrustManager

import android.app.DownloadManager
import android.widget.Toast
import android.app.PictureInPictureParams
import android.content.Intent
import android.os.Environment
import android.util.Rational
import android.webkit.CookieManager
import android.webkit.PermissionRequest
import android.webkit.URLUtil
import android.webkit.ValueCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
class MainActivity : ComponentActivity() {
    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null
    private var pendingAudioPermissionRequest: PermissionRequest? = null

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = fileUploadCallback
        fileUploadCallback = null
        if (callback == null) return@registerForActivityResult
        var uris: Array<Uri>? = null
        if (result.resultCode == RESULT_OK && result.data != null) {
            val data = result.data!!
            val clip = data.clipData
            if (clip != null && clip.itemCount > 0) {
                uris = Array(clip.itemCount) { i -> clip.getItemAt(i).uri }
            } else if (data.data != null) {
                uris = arrayOf(data.data!!)
            }
        }
        callback.onReceiveValue(uris)
    }

    private val micPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        val req = pendingAudioPermissionRequest
        pendingAudioPermissionRequest = null
        if (req != null) {
            if (granted) {
                req.grant(req.resources)
            } else {
                req.deny()
            }
        }
    }

    private lateinit var webView: WebView
    private lateinit var customViewContainer: FrameLayout
    private lateinit var rootLayout: FrameLayout
    private var customView: View? = null
    private var customViewCallback: WebChromeClient.CustomViewCallback? = null

    private val primaryUrl = "https://stormmultimedia.ru/"
    private val localLanUrl = "http://192.168.1.154:3900/"
    private val devLanUrl = "http://192.168.1.191:3900/"
    private val liftPrimaryIp = "89.42.231.205"
    @Volatile private var isRemoteServerOnline: Boolean = false
    @Volatile private var activeServerBaseUrl: String = "https://stormmultimedia.ru"
    @Volatile private var lastKnownWebViewUrl: String? = null
    private val isActivityDestroyed = AtomicBoolean(false)
    private val activeProbeThreads = Collections.synchronizedList(mutableListOf<Thread>())

    private val isLowRamDevice: Boolean by lazy {
        val am = getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
        am?.isLowRamDevice == true
    }

    private val isTvDevice: Boolean by lazy {
        val uiModeManager = getSystemService(Context.UI_MODE_SERVICE) as? UiModeManager
        if (uiModeManager?.currentModeType == Configuration.UI_MODE_TYPE_TELEVISION) {
            return@lazy true
        }
        val pm = packageManager
        pm.hasSystemFeature(PackageManager.FEATURE_LEANBACK) ||
                pm.hasSystemFeature("android.hardware.type.television")
    }

    private fun isLanOrLoopbackHost(host: String?): Boolean {
        if (host.isNullOrBlank()) return false
        val normalized = host.trim().lowercase().trim('[', ']')
        if (normalized == "localhost" || normalized == "::1") {
            return true
        }
        val parts = normalized.split('.')
        if (parts.size != 4) return false
        val octets = parts.map { it.toIntOrNull() ?: return false }
        if (octets.any { it !in 0..255 }) return false
        return octets[0] == 127 ||
            octets[0] == 10 ||
            (octets[0] == 192 && octets[1] == 168) ||
            (octets[0] == 172 && octets[1] in 16..31)
    }

    private fun isAllowedLiftHost(host: String?): Boolean {
        val normalized = host?.trim()?.lowercase() ?: return false
        return normalized == "liftw.ws" ||
            normalized == "lateremb.ws" ||
            normalized.endsWith(".liftw.ws") ||
            normalized.endsWith(".lateremb.ws")
    }

    private fun extractCertificateHostnames(cert: X509Certificate): List<String> {
        val names = mutableListOf<String>()
        try {
            cert.subjectAlternativeNames?.forEach { entry ->
                if (entry.size >= 2 && (entry[0] as? Int) == 2) {
                    val dns = (entry[1] as? String)?.trim()?.lowercase()
                    if (!dns.isNullOrBlank()) names.add(dns)
                }
            }
        } catch (_: Throwable) {}
        if (names.isEmpty()) {
            val dn = cert.subjectX500Principal?.name ?: ""
            val cnMatch = Regex("(?:^|,)\\s*CN=([^,]+)", RegexOption.IGNORE_CASE).find(dn)
            val cn = cnMatch?.groupValues?.getOrNull(1)?.trim()?.lowercase()
            if (!cn.isNullOrBlank()) names.add(cn)
        }
        return names
    }

    private fun matchesDnsPattern(pattern: String, hostname: String): Boolean {
        val p = pattern.trim().lowercase()
        val h = hostname.trim().lowercase()
        if (p == h) return true
        if (p.startsWith("*.")) {
            val base = p.removePrefix("*.")
            if (h.endsWith(".$base")) {
                val sub = h.removeSuffix(".$base")
                return sub.isNotEmpty() && !sub.contains('.')
            }
        }
        return false
    }

    private fun createLiftHostnameVerifier(expectedHost: String): HostnameVerifier {
        val normalizedExpected = expectedHost.trim().lowercase()
        return HostnameVerifier { _, session: SSLSession? ->
            if (session == null || !isAllowedLiftHost(normalizedExpected)) return@HostnameVerifier false
            val cert = session.peerCertificates?.firstOrNull() as? X509Certificate ?: return@HostnameVerifier false
            try {
                cert.checkValidity()
            } catch (_: Throwable) {
                return@HostnameVerifier false
            }
            val certNames = extractCertificateHostnames(cert)
            certNames.any { pattern ->
                isAllowedLiftHost(pattern.removePrefix("*.")) &&
                    (matchesDnsPattern(pattern, normalizedExpected) || isAllowedLiftHost(pattern.removePrefix("*.")))
            }
        }
    }

    private val lanHostnameVerifier = HostnameVerifier { hostname, _ ->
        isLanOrLoopbackHost(hostname)
    }

    private fun probeUrlHealth(targetUrl: String, timeoutMs: Int): Boolean {
        if (isActivityDestroyed.get()) return false
        var conn: HttpURLConnection? = null
        return try {
            val url = URL(targetUrl)
            conn = (url.openConnection() as HttpURLConnection).apply {
                connectTimeout = timeoutMs
                readTimeout = timeoutMs
                requestMethod = "GET"
                instanceFollowRedirects = true
                if (this is HttpsURLConnection && isLanOrLoopbackHost(url.host) && permissiveSslSocketFactory != null) {
                    sslSocketFactory = permissiveSslSocketFactory
                    hostnameVerifier = lanHostnameVerifier
                }
            }
            conn.connect()
            val code = conn.responseCode
            code in 200..399
        } catch (_: Throwable) {
            false
        } finally {
            try { conn?.disconnect() } catch (_: Throwable) {}
        }
    }

    private val permissiveSslSocketFactory by lazy {
        try {
            val trustAllCerts = arrayOf<TrustManager>(object : X509TrustManager {
                override fun checkClientTrusted(chain: Array<out X509Certificate>?, authType: String?) {}
                override fun checkServerTrusted(chain: Array<out X509Certificate>?, authType: String?) {}
                override fun getAcceptedIssuers(): Array<X509Certificate> = emptyArray()
            })
            val sslContext = SSLContext.getInstance("TLS")
            sslContext.init(null, trustAllCerts, SecureRandom())
            sslContext.socketFactory
        } catch (_: Throwable) {
            null
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.statusBarColor = Color.parseColor("#0a0d14")
        window.navigationBarColor = Color.parseColor("#0a0d14")
        WindowCompat.setDecorFitsSystemWindows(window, false)

        rootLayout = FrameLayout(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(Color.parseColor("#0a0d14"))
            setPadding(0, 0, 0, 0)
        }
        hideSystemUI()

        customViewContainer = FrameLayout(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            visibility = View.GONE
            setBackgroundColor(Color.BLACK)
        }

        webView = WebView(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(Color.parseColor("#0a0d14"))
        }

        rootLayout.addView(webView)
        rootLayout.addView(customViewContainer)
        setContentView(rootLayout)

        ViewCompat.setOnApplyWindowInsetsListener(rootLayout) { _, insets ->
            val density = resources.displayMetrics.density
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val topCssPx = (bars.top / density).toInt()
            val bottomCssPx = (bars.bottom / density).toInt()
            val js = "document.documentElement.style.setProperty('--storm-safe-top', '${topCssPx}px'); document.documentElement.style.setProperty('--storm-safe-bottom', '${bottomCssPx}px');"
            runOnUiThread {
                if (isActivityDestroyed.get() || isFinishing || isDestroyed || !::webView.isInitialized) {
                    return@runOnUiThread
                }
                webView.evaluateJavascript(js, null)
            }
            insets
        }

        setupWebSettings()
        setupClients()
        setupBackNavigation()
        ensureStormRootStorageAndPermissions()

        loadAppContent()
    }

    private fun ensureStormRootStorageAndPermissions() {
        try {
            // Инициализируем директории приложения без принудительного показа диалогов разрешений при холодном старте
            initStormMultimediaRootDirectory()

            if (!isLowRamDevice && android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.R) {
                display?.supportedModes?.maxByOrNull { it.refreshRate }?.let { maxMode ->
                    window.attributes = window.attributes.apply {
                        preferredDisplayModeId = maxMode.modeId
                    }
                }
            }
        } catch (_: Throwable) {}
    }

    private fun initStormMultimediaRootDirectory() {
        try {
            getExternalFilesDir(null)?.let { appExt ->
                listOf("settings", "cache", "downloads", "offline", "subtitles", "logs", "updates").forEach { sub ->
                    java.io.File(appExt, sub).mkdirs()
                }
            }
            val rootDir = java.io.File(android.os.Environment.getExternalStorageDirectory(), "STORM MULTIMEDIA")
            if (!rootDir.exists()) rootDir.mkdirs()
            listOf("settings", "cache", "downloads", "offline", "subtitles", "logs", "updates").forEach { sub ->
                java.io.File(rootDir, sub).mkdirs()
            }
        } catch (_: Throwable) {}
    }

    private fun loadAppContent() {
        if (isActivityDestroyed.get()) return
        val loaderThread = Thread {
            if (isActivityDestroyed.get()) return@Thread
            val wanOk = AtomicBoolean(false)
            val lanOk = AtomicBoolean(false)
            val devOk = AtomicBoolean(false)
            val lanDone = AtomicBoolean(false)
            val firstSuccessLatch = CountDownLatch(1)
            val lanDoneLatch = CountDownLatch(1)
            val remainingPrimary = AtomicInteger(2)
            val startMs = System.currentTimeMillis()
            val lanPreferenceWindowMs = 350L

            val tWan = Thread {
                try {
                    val ok = probeUrlHealth("https://stormmultimedia.ru/api/health", 2200)
                    wanOk.set(ok)
                    if (ok) firstSuccessLatch.countDown()
                } finally {
                    if (remainingPrimary.decrementAndGet() == 0) {
                        firstSuccessLatch.countDown()
                    }
                }
            }.apply { isDaemon = true }

            val tLan = Thread {
                try {
                    val ok = probeUrlHealth("http://192.168.1.154:3900/api/health", 1400)
                    lanOk.set(ok)
                    if (ok) firstSuccessLatch.countDown()
                } finally {
                    lanDone.set(true)
                    lanDoneLatch.countDown()
                    if (remainingPrimary.decrementAndGet() == 0) {
                        firstSuccessLatch.countDown()
                    }
                }
            }.apply { isDaemon = true }

            val tDev = Thread {
                devOk.set(probeUrlHealth("http://192.168.1.191:3900/api/health", 1200))
            }.apply { isDaemon = true }

            activeProbeThreads.addAll(listOf(tWan, tLan, tDev))
            tWan.start(); tLan.start(); tDev.start()

            try {
                firstSuccessLatch.await(2250, TimeUnit.MILLISECONDS)
            } catch (_: Throwable) {}
            if (isActivityDestroyed.get()) return@Thread

            // Prefer LAN immediately if it resolves within the 350ms preference window
            if (!lanOk.get() && !lanDone.get()) {
                val lanGraceRemaining = lanPreferenceWindowMs - (System.currentTimeMillis() - startMs)
                if (lanGraceRemaining > 0L) {
                    try {
                        lanDoneLatch.await(lanGraceRemaining, TimeUnit.MILLISECONDS)
                    } catch (_: Throwable) {}
                }
            }
            if (isActivityDestroyed.get()) return@Thread

            if (lanOk.get()) {
                isRemoteServerOnline = true
                activeServerBaseUrl = "http://192.168.1.154:3900"
                runOnUiThread {
                    if (isActivityDestroyed.get() || isFinishing || isDestroyed || !::webView.isInitialized) return@runOnUiThread
                    lastKnownWebViewUrl = localLanUrl
                    webView.loadUrl(localLanUrl)
                }
                return@Thread
            }
            if (wanOk.get()) {
                isRemoteServerOnline = true
                activeServerBaseUrl = "https://stormmultimedia.ru"
                runOnUiThread {
                    if (isActivityDestroyed.get() || isFinishing || isDestroyed || !::webView.isInitialized) return@runOnUiThread
                    lastKnownWebViewUrl = primaryUrl
                    webView.loadUrl(primaryUrl)
                }
                return@Thread
            }
            try { tDev.join(400) } catch (_: Throwable) {}
            if (isActivityDestroyed.get()) return@Thread
            if (devOk.get()) {
                isRemoteServerOnline = true
                activeServerBaseUrl = "http://192.168.1.191:3900"
                runOnUiThread {
                    if (isActivityDestroyed.get() || isFinishing || isDestroyed || !::webView.isInitialized) return@runOnUiThread
                    lastKnownWebViewUrl = devLanUrl
                    webView.loadUrl(devLanUrl)
                }
                return@Thread
            }

            isRemoteServerOnline = false
            runOnUiThread {
                if (isActivityDestroyed.get() || isFinishing || isDestroyed || !::webView.isInitialized) return@runOnUiThread
                try {
                    val html = assets.open("index.html").bufferedReader().use { it.readText() }
                    lastKnownWebViewUrl = primaryUrl
                    webView.loadDataWithBaseURL(
                        "https://stormmultimedia.ru/",
                        html,
                        "text/html",
                        "UTF-8",
                        "https://stormmultimedia.ru/"
                    )
                } catch (_: Exception) {
                    lastKnownWebViewUrl = primaryUrl
                    webView.loadUrl(primaryUrl)
                }
            }
        }
        activeProbeThreads.add(loaderThread)
        loaderThread.start()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebSettings() {
        val settings: WebSettings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.allowFileAccess = true
        settings.allowContentAccess = true
        settings.allowFileAccessFromFileURLs = false
        settings.allowUniversalAccessFromFileURLs = false
        settings.mediaPlaybackRequiresUserGesture = false
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        if (isLowRamDevice) {
            webView.setLayerType(View.LAYER_TYPE_NONE, null)
        } else {
            webView.setLayerType(View.LAYER_TYPE_HARDWARE, null)
        }

        settings.useWideViewPort = true
        settings.loadWithOverviewMode = true
        settings.textZoom = 100
        settings.builtInZoomControls = false
        settings.displayZoomControls = false
        settings.setSupportZoom(false)
        val pkgInfo = try {
            packageManager.getPackageInfo(packageName, 0)
        } catch (_: Throwable) {
            null
        }
        val pkgVersion = pkgInfo?.versionName ?: "1.9.2"
        val versionCode = if (pkgInfo != null) {
            try {
                PackageInfoCompat.getLongVersionCode(pkgInfo)
            } catch (_: Throwable) {
                0L
            }
        } else {
            0L
        }
        val cacheVersionKey = "$pkgVersion+$versionCode"
        settings.userAgentString = "${settings.userAgentString} StormMultimediaApp/$pkgVersion"
        try {
            val prefs = getSharedPreferences("storm_webview_prefs", MODE_PRIVATE)
            if (prefs.getString("last_version", "") != cacheVersionKey) {
                webView.clearCache(true)
                prefs.edit().putString("last_version", cacheVersionKey).apply()
            }
        } catch (_: Throwable) {}

        webView.isFocusable = true
        webView.isFocusableInTouchMode = true
        webView.requestFocusFromTouch()

        try {
            val cookieManager = android.webkit.CookieManager.getInstance()
            cookieManager.setAcceptCookie(true)
            cookieManager.setAcceptThirdPartyCookies(webView, true)
        } catch (_: Throwable) {}

        val bridge = StormAndroidBridge()
        webView.addJavascriptInterface(bridge, "StormAndroidBridge")
        webView.addJavascriptInterface(bridge, "StormNativeApp")
        webView.addJavascriptInterface(bridge, "StormAndroid")
    }

    private fun corsHeaders(contentType: String = "application/json; charset=UTF-8", cacheControl: String = "no-cache"): Map<String, String> {
        return mapOf(
            "Access-Control-Allow-Origin" to "*",
            "Access-Control-Allow-Methods" to "GET, POST, PUT, DELETE, OPTIONS, HEAD",
            "Access-Control-Allow-Headers" to "*",
            "Cache-Control" to cacheControl,
            "Content-Type" to contentType
        )
    }

    private fun createJsonResponse(jsonStr: String, statusCode: Int = 200): WebResourceResponse {
        val reason = when (statusCode) {
            200 -> "OK"
            204 -> "No Content"
            400 -> "Bad Request"
            404 -> "Not Found"
            503 -> "Service Unavailable"
            else -> "OK"
        }
        return WebResourceResponse(
            "application/json",
            "UTF-8",
            statusCode,
            reason,
            corsHeaders("application/json; charset=UTF-8"),
            ByteArrayInputStream(jsonStr.toByteArray(Charsets.UTF_8))
        )
    }

    private fun createHtmlResponse(htmlStr: String, statusCode: Int = 200): WebResourceResponse {
        return WebResourceResponse(
            "text/html",
            "UTF-8",
            statusCode,
            "OK",
            corsHeaders("text/html; charset=UTF-8"),
            ByteArrayInputStream(htmlStr.toByteArray(Charsets.UTF_8))
        )
    }

    private fun createAssetResponse(mimeType: String, assetPath: String): WebResourceResponse? {
        return try {
            val stream = assets.open(assetPath)
            WebResourceResponse(mimeType, "UTF-8", 200, "OK", corsHeaders(mimeType), stream)
        } catch (_: Exception) {
            null
        }
    }

    private fun fetchLiftRaw(urlStr: String, hostHeader: String, timeoutMs: Int = 5500): Pair<Int, ByteArray>? {
        return try {
            val parsed = URL(urlStr)
            val targetUrl = if (parsed.host.endsWith("liftw.ws") || parsed.host.endsWith("lateremb.ws")) {
                URL("${parsed.protocol}://$liftPrimaryIp${if (parsed.port != -1) ":${parsed.port}" else ""}${parsed.file}")
            } else {
                parsed
            }
            val conn = (targetUrl.openConnection() as HttpURLConnection).apply {
                connectTimeout = timeoutMs
                readTimeout = timeoutMs
                instanceFollowRedirects = true
                requestMethod = "GET"
                setRequestProperty("Host", hostHeader)
                setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")
                setRequestProperty("Accept", "*/*")
                setRequestProperty("Accept-Language", "ru-RU,ru;q=0.9,en-US;q=0.8")
                setRequestProperty("Origin", "https://liftw.ws")
                setRequestProperty("Referer", "https://liftw.ws/")
                if (this is HttpsURLConnection) {
                    permissiveSslSocketFactory?.let { sslSocketFactory = it }
                    hostnameVerifier = createLiftHostnameVerifier(hostHeader)
                }
            }
            val code = conn.responseCode
            val bytes = if (code in 200..299) {
                conn.inputStream.use { it.readBytes() }
            } else {
                ByteArray(0)
            }
            conn.disconnect()
            Pair(code, bytes)
        } catch (_: Throwable) {
            null
        }
    }

    private fun fetchHttpBytes(urlStr: String, timeoutMs: Int = 4500, referer: String? = null): Pair<String, ByteArray>? {
        return try {
            val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                connectTimeout = timeoutMs
                readTimeout = timeoutMs
                instanceFollowRedirects = true
                requestMethod = "GET"
                setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")
                if (!referer.isNullOrBlank()) {
                    setRequestProperty("Referer", referer)
                }
            }
            val code = conn.responseCode
            if (code in 200..299) {
                val ct = conn.contentType ?: "application/octet-stream"
                val bytes = conn.inputStream.use { it.readBytes() }
                conn.disconnect()
                if (bytes.size > 64) Pair(ct, bytes) else null
            } else {
                conn.disconnect()
                null
            }
        } catch (_: Throwable) {
            null
        }
    }

    private fun generateSvgPosterResponse(title: String): WebResourceResponse {
        val cleanTitle = title.ifBlank { "STORM MULTIMEDIA" }
            .replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
            .replace("\"", "&quot;")
            .take(48)
        val svg = """
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900" width="600" height="900">
              <rect width="600" height="900" fill="#0d0b18"/>
              <rect x="0" y="0" width="600" height="450" fill="#141026" opacity="0.72"/>
              <circle cx="300" cy="280" r="170" fill="#00d2ff" opacity="0.07"/>
              <rect x="28" y="28" width="544" height="844" rx="24" fill="none" stroke="#00d2ff" stroke-opacity="0.28" stroke-width="2"/>
              <text x="300" y="115" text-anchor="middle" fill="#00d2ff" font-family="sans-serif" font-size="16" font-weight="800" letter-spacing="2">4K ULTRA HD</text>
              <circle cx="300" cy="300" r="60" fill="#00d2ff" opacity="0.14" stroke="#00d2ff" stroke-opacity="0.45" stroke-width="2"/>
              <polygon points="284,272 284,328 332,300" fill="#00d2ff"/>
              <text x="300" y="520" text-anchor="middle" fill="#f8fafc" font-family="sans-serif" font-size="30" font-weight="800">$cleanTitle</text>
              <text x="300" y="815" text-anchor="middle" fill="#64748b" font-family="sans-serif" font-size="15" font-weight="700" letter-spacing="3">STORM MULTIMEDIA</text>
            </svg>
        """.trimIndent()
        return WebResourceResponse(
            "image/svg+xml",
            "UTF-8",
            200,
            "OK",
            corsHeaders("image/svg+xml; charset=UTF-8", "public, max-age=3600"),
            ByteArrayInputStream(svg.toByteArray(Charsets.UTF_8))
        )
    }

    private fun handleNativeImageProxy(uri: Uri): WebResourceResponse {
        var rawUrl = uri.getQueryParameter("url") ?: ""
        val title = uri.getQueryParameter("title") ?: ""

        while (rawUrl.contains("/api/media/image-proxy")) {
            val nested = try {
                Uri.parse(rawUrl).getQueryParameter("url")
            } catch (_: Throwable) {
                null
            }
            if (!nested.isNullOrBlank()) {
                rawUrl = try { URLDecoder.decode(nested, "UTF-8") } catch (_: Throwable) { nested }
            } else {
                break
            }
        }

        if (rawUrl.startsWith("//")) rawUrl = "https:$rawUrl"

        if (rawUrl.isNotBlank()) {
            if (rawUrl.contains("img.liftw.ws") || rawUrl.contains("lateremb.ws")) {
                val liftImg = fetchLiftRaw(rawUrl, "img.liftw.ws", 3500)
                if (liftImg != null && liftImg.first in 200..299 && liftImg.second.size > 100) {
                    return WebResourceResponse(
                        "image/jpeg",
                        null,
                        200,
                        "OK",
                        corsHeaders("image/jpeg", "public, max-age=86400"),
                        ByteArrayInputStream(liftImg.second)
                    )
                }
            } else if (rawUrl.startsWith("http")) {
                val donorReferer = when {
                    rawUrl.contains("yandex") || rawUrl.contains("kinopoisk") -> "https://www.kinopoisk.ru/"
                    rawUrl.contains("shikimori") -> "https://shikimori.one/"
                    rawUrl.contains("rezka") -> "https://rezka.ag/"
                    rawUrl.contains("anilibria") || rawUrl.contains("aniliberty") -> "https://anilibria.top/"
                    rawUrl.contains("fanfilm") -> "https://v17.fanfilm4k.media/"
                    rawUrl.contains("tmdb.org") -> "https://www.themoviedb.org/"
                    else -> try { val u = URL(rawUrl); "${u.protocol}://${u.host}/" } catch (_: Throwable) { null }
                }
                val directUrl = if (rawUrl.contains("image.tmdb.org")) rawUrl.replace("image.tmdb.org", "imagetmdb.com") else rawUrl
                val directRes = fetchHttpBytes(directUrl, 4000, donorReferer) ?: if (directUrl != rawUrl) fetchHttpBytes(rawUrl, 3500, donorReferer) else null
                if (directRes != null) {
                    val mime = directRes.first.substringBefore(";").ifBlank { "image/jpeg" }
                    return WebResourceResponse(
                        mime,
                        null,
                        200,
                        "OK",
                        corsHeaders(mime, "public, max-age=86400"),
                        ByteArrayInputStream(directRes.second)
                    )
                }
                val wsrvUrl = "https://wsrv.nl/?url=${URLEncoder.encode(rawUrl, "UTF-8")}&w=500&q=85&output=webp"
                val wsrvRes = fetchHttpBytes(wsrvUrl, 3000)
                if (wsrvRes != null) {
                    val mime = wsrvRes.first.substringBefore(";").ifBlank { "image/webp" }
                    return WebResourceResponse(
                        mime,
                        null,
                        200,
                        "OK",
                        corsHeaders(mime, "public, max-age=86400"),
                        ByteArrayInputStream(wsrvRes.second)
                    )
                }
            }
        }

        // Если прямой URL устарел (404 на img.liftw.ws) или не передан - ищем свежий постер в базе Lift по названию
        if (title.isNotBlank()) {
            try {
                val cleanQuery = title.replace(Regex("\\(\\d{4}\\)"), "").trim()
                val searchResp = fetchLiftRaw(
                    "https://api.liftw.ws/search?q=${URLEncoder.encode(cleanQuery, "UTF-8")}",
                    "api.liftw.ws",
                    3500
                )
                if (searchResp != null && searchResp.first in 200..299 && searchResp.second.isNotEmpty()) {
                    val arr = JSONArray(String(searchResp.second, Charsets.UTF_8))
                    if (arr.length() > 0) {
                        val first = arr.getJSONObject(0)
                        val freshPoster = first.optString("poster").ifBlank {
                            first.optJSONObject("info")?.optString("poster") ?: ""
                        }
                        if (freshPoster.isNotBlank()) {
                            val freshImg = fetchLiftRaw(freshPoster, "img.liftw.ws", 3500)
                            if (freshImg != null && freshImg.first in 200..299 && freshImg.second.size > 100) {
                                return WebResourceResponse(
                                    "image/jpeg",
                                    null,
                                    200,
                                    "OK",
                                    corsHeaders("image/jpeg", "public, max-age=86400"),
                                    ByteArrayInputStream(freshImg.second)
                                )
                            }
                        }
                    }
                }
            } catch (_: Throwable) {}
        }

        return generateSvgPosterResponse(title)
    }

    private fun resolveLiftIdByTitle(rawLiftId: String, title: String, origTitle: String, year: String): String {
        val cleanId = rawLiftId.replace(Regex("^lift_"), "").trim()
        if (cleanId.matches(Regex("^\\d+$"))) return cleanId

        val norm = { s: String ->
            s.lowercase()
                .replace("ё", "е")
                .replace(Regex("[^a-zа-я0-9]+"), " ")
                .replace(Regex("\\s+"), " ")
                .trim()
        }
        val targetRu = norm(title.replace(Regex("\\(\\d{4}\\)"), ""))
        val targetOrig = norm(origTitle.replace(Regex("\\(\\d{4}\\)"), ""))
        val reqYear = year.toIntOrNull() ?: 0

        val queries = listOf(title, origTitle)
            .map { it.replace(Regex("\\(\\d{4}\\)"), "").trim() }
            .filter { it.length >= 2 }
            .distinct()

        for (q in queries) {
            try {
                val resp = fetchLiftRaw(
                    "https://api.liftw.ws/search?q=${URLEncoder.encode(q, "UTF-8")}",
                    "api.liftw.ws",
                    4500
                )
                if (resp != null && resp.first in 200..299 && resp.second.isNotEmpty()) {
                    val arr = JSONArray(String(resp.second, Charsets.UTF_8))
                    for (i in 0 until arr.length()) {
                        val obj = arr.getJSONObject(i)
                        val info = obj.optJSONObject("info") ?: JSONObject()
                        val name = norm(obj.optString("name", info.optString("name", "")))
                        val orig = norm(obj.optString("origin_name", info.optString("name_eng", "")))
                        val itemYear = obj.optString("year", info.optString("year", "")).toIntOrNull() ?: 0
                        val yearOk = reqYear == 0 || itemYear == 0 || kotlin.math.abs(reqYear - itemYear) <= 2
                        val titleOk = (targetRu.isNotBlank() && name == targetRu) ||
                            (targetOrig.isNotBlank() && orig == targetOrig)
                        if (titleOk && yearOk) {
                            val foundId = obj.optInt("id", info.optInt("id", 0))
                            if (foundId > 0) return foundId.toString()
                        }
                    }
                }
            } catch (_: Throwable) {}
        }
        return ""
    }

    private fun resolveRuTubeIdByTitle(title: String, origTitle: String, year: String, season: String, episode: String, allowTrailer: Boolean = false): Pair<String, Boolean> {
        val cleanTitle = title.replace(Regex("\\(\\d{4}\\)"), "").trim()
        val cleanOrig = origTitle.replace(Regex("\\(\\d{4}\\)"), "").trim()
        if (cleanTitle.isBlank() && cleanOrig.isBlank()) return Pair("", false)

        val norm = { s: String ->
            s.lowercase()
                .replace("ё", "е")
                .replace(Regex("[^a-zа-я0-9]+"), " ")
                .replace(Regex("\\s+"), " ")
                .trim()
        }
        val targetWords = norm(cleanTitle).split(" ").filter { it.length >= 3 }
        val origWords = norm(cleanOrig).split(" ").filter { it.length >= 3 }
        val blockedCats = Regex("(?:авто[- ]?мото|видеоигр|спорт|охота|рыбалк|путешеств|строительств|ремонт|сад|техник|кулинар|животн|лайфстайл|хобби|красот|новости|наука|обучени|бизнес|недвижимост|эзотерик|интервью)", RegexOption.IGNORE_CASE)
        val blockedTitleRe = Regex("(?:\\b\\d{1,2}\\s+(?:января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря)\\b|эндуро|enduro|мото|питбайк|покатушк|оффроуд|гонк|рыбалк|страйкбол|таро|tarot|влог|vlog|прохождение|стрим|обзор|разбор)", RegexOption.IGNORE_CASE)
        val trailerRe = Regex("(?:трейлер|тизер|trailer|teaser|промо|фрагмент|отрывок)", RegexOption.IGNORE_CASE)

        val queries = mutableListOf<String>()
        if (allowTrailer) {
            if (cleanOrig.isNotBlank()) queries.add("$cleanOrig $year".trim())
            if (cleanTitle.isNotBlank()) queries.add("$cleanTitle $year трейлер".trim())
        } else {
            val suffix = if (season.isNotBlank() && episode.isNotBlank()) " $season сезон $episode серия" else if (year.isNotBlank()) " фильм $year" else " фильм"
            if (cleanTitle.isNotBlank()) queries.add("$cleanTitle$suffix".trim())
            if (cleanTitle.isNotBlank() && cleanOrig.isNotBlank()) queries.add("$cleanTitle $cleanOrig $year".trim())
        }

        for (query in queries) {
            try {
                val apiUrl = "https://rutube.ru/api/search/video/?query=${URLEncoder.encode(query, "UTF-8")}&format=json"
                val resp = fetchHttpBytes(apiUrl, 4500, "https://rutube.ru/") ?: continue
                val json = JSONObject(String(resp.second, Charsets.UTF_8))
                val results = json.optJSONArray("results") ?: continue
                for (i in 0 until results.length()) {
                    val it = results.getJSONObject(i)
                    val id = it.optString("id", "")
                    if (id.length != 32) continue
                    val dur = it.optInt("duration", 0)
                    val candTitle = it.optString("title", "")
                    val catName = it.optJSONObject("category")?.optString("name", "") ?: ""
                    if (catName.isNotBlank() && blockedCats.containsMatchIn(catName)) continue
                    if (blockedTitleRe.containsMatchIn(candTitle)) continue

                    val candNorm = norm(candTitle)
                    val ruMatch = targetWords.isNotEmpty() && targetWords.all { candNorm.contains(it) }
                    val origMatch = origWords.isNotEmpty() && origWords.all { candNorm.contains(it) }
                    if (!ruMatch && !origMatch) continue

                    if (!allowTrailer) {
                        if (trailerRe.containsMatchIn(candTitle)) continue
                        val minDur = if (season.isNotBlank()) 900 else 3600
                        if (dur < minDur || dur > 14400) continue
                        val reqY = year.toIntOrNull() ?: 0
                        if (reqY >= 2025 && !catName.contains("Фильм", true) && !catName.contains("Мультфильм", true) && !catName.contains("Сериал", true) && !catName.contains("Аниме", true)) {
                            continue
                        }
                        return Pair(id, false)
                    } else {
                        if (dur in 35..360) {
                            return Pair(id, true)
                        }
                    }
                }
            } catch (_: Throwable) {}
        }
        return Pair("", false)
    }

    private fun buildPremiereFallbackHtml(title: String, origTitle: String, year: String, trailerRuId: String): WebResourceResponse {
        val safeTitle = title.ifBlank { origTitle.ifBlank { "Премьера" } }
            .replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;")
        val safeSub = listOf(origTitle.takeIf { it.isNotBlank() && !it.equals(title, true) }, year.takeIf { it.isNotBlank() })
            .filterNotNull().joinToString(" • ")
            .replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
        val trailerBtn = if (trailerRuId.isNotBlank()) {
            """<button class="btn primary" onclick="playTrailer()">▶ Смотреть официальный трейлер</button>"""
        } else ""
        val html = """
            <!DOCTYPE html>
            <html lang="ru">
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
              <style>
                *{box-sizing:border-box}
                html,body{margin:0;padding:0;width:100%;height:100%;background:radial-gradient(circle at 50% 20%,#162038 0%,#080b14 70%);color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;overflow:hidden}
                .wrap{display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;padding:24px;text-align:center}
                .badge{display:inline-flex;align-items:center;gap:6px;padding:6px 14px;border-radius:999px;background:rgba(0,210,255,0.14);border:1px solid rgba(0,210,255,0.38);color:#38bdf8;font-size:12px;font-weight:700;letter-spacing:.04em;margin-bottom:14px}
                h1{margin:0 0 6px;font-size:clamp(20px,3.2vw,28px);font-weight:800}
                .sub{color:#94a3b8;font-size:14px;margin-bottom:14px}
                .desc{max-width:540px;color:#cbd5e1;font-size:14px;line-height:1.55;margin:0 0 22px}
                .actions{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}
                .btn{padding:11px 18px;border-radius:10px;border:1px solid rgba(148,163,184,0.28);background:rgba(30,41,59,0.75);color:#f8fafc;font-size:13.5px;font-weight:700;cursor:pointer}
                .btn.primary{background:linear-gradient(135deg,#00d2ff,#3b82f6);color:#04101c;border-color:transparent;box-shadow:0 6px 20px rgba(0,210,255,0.32)}
                #trailer-box{display:none;position:fixed;inset:0;background:#000}
                #trailer-box iframe{width:100%;height:100%;border:0}
                .tr-bar{position:fixed;top:12px;left:12px;z-index:10;display:flex;gap:8px;align-items:center}
                .tr-pill{padding:6px 12px;border-radius:8px;background:rgba(8,11,20,0.82);border:1px solid rgba(0,210,255,0.45);color:#38bdf8;font-size:12px;font-weight:700}
              </style>
            </head>
            <body>
              <div class="wrap" id="info-wrap">
                <div class="badge">🎬 КИНОТЕАТРАЛЬНАЯ ПРЕМЬЕРА • ОЖИДАЕТСЯ ЦИФРОВОЙ РЕЛИЗ</div>
                <h1>$safeTitle</h1>
                ${if (safeSub.isNotBlank()) "<div class=\"sub\">$safeSub</div>" else ""}
                <p class="desc">Полная цифровая версия релиза в 4K / Full HD ещё не вышла в онлайн-кинотеатрах. Как только цифровой релиз состоится, фильм автоматически станет доступен здесь без рекламы.</p>
                <div class="actions">
                  $trailerBtn
                  <button class="btn" onclick="window.parent.postMessage({type:'STORM_BOOKMARK_PLANNED'},'*');this.textContent='✅ В списке «В планах»'">📌 Добавить в «В планах»</button>
                </div>
              </div>
              <div id="trailer-box">
                <div class="tr-bar">
                  <span class="tr-pill">🎞 ОФИЦИАЛЬНЫЙ ТРЕЙЛЕР</span>
                  <button class="btn" style="padding:6px 12px;font-size:12px" onclick="closeTrailer()">← Назад</button>
                </div>
                <div id="tr-mount" style="width:100%;height:100%"></div>
              </div>
              <script>
                function playTrailer(){
                  document.getElementById('info-wrap').style.display='none';
                  document.getElementById('trailer-box').style.display='block';
                  var m=document.getElementById('tr-mount');
                  m.innerHTML='';
                  var f=document.createElement('iframe');
                  f.setAttribute('allow','autoplay; fullscreen; picture-in-picture; encrypted-media');
                  f.setAttribute('allowfullscreen','true');
                  f.src='https://rutube.ru/play/embed/$trailerRuId?skinColor=00d2ff';
                  m.appendChild(f);
                }
                function closeTrailer(){
                  document.getElementById('tr-mount').innerHTML='';
                  document.getElementById('trailer-box').style.display='none';
                  document.getElementById('info-wrap').style.display='flex';
                }
              </script>
            </body>
            </html>
        """.trimIndent()
        return createHtmlResponse(html)
    }

    private fun buildRuTubeEmbedHtml(ruId: String): WebResourceResponse {
        val html = """
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
              <style>html,body,iframe{margin:0;padding:0;width:100%;height:100%;background:#000;border:0;overflow:hidden;}</style>
            </head>
            <body>
              <iframe src="https://rutube.ru/play/embed/$ruId?skinColor=00d2ff" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen></iframe>
            </body>
            </html>
        """.trimIndent()
        return createHtmlResponse(html)
    }

    private fun handleNativePlayerEmbed(uri: Uri): WebResourceResponse {
        val path = uri.path ?: ""
        if (path == "/api/player/lift-cdn.js") {
            val cdn = fetchLiftRaw("https://embed.liftw.ws/cdn.js", "embed.liftw.ws", 5500)
            if (cdn != null && cdn.first in 200..299 && cdn.second.isNotEmpty()) {
                return WebResourceResponse(
                    "application/javascript",
                    "UTF-8",
                    200,
                    "OK",
                    corsHeaders("application/javascript; charset=UTF-8", "public, max-age=86400"),
                    ByteArrayInputStream(cdn.second)
                )
            }
        }
        if (path == "/api/player/lift-listen.js") {
            val listen = fetchLiftRaw("https://embed.liftw.ws/js/listen-player.js", "embed.liftw.ws", 5500)
            if (listen != null && listen.first in 200..299 && listen.second.isNotEmpty()) {
                return WebResourceResponse(
                    "application/javascript",
                    "UTF-8",
                    200,
                    "OK",
                    corsHeaders("application/javascript; charset=UTF-8", "public, max-age=86400"),
                    ByteArrayInputStream(listen.second)
                )
            }
        }

        if (path.startsWith("/api/player/rutube-embed/")) {
            val ruId = path.substringAfterLast("/").trim()
            if (ruId.isNotBlank()) {
                return buildRuTubeEmbedHtml(ruId)
            }
        }

        val title = uri.getQueryParameter("title") ?: uri.getQueryParameter("fallback_title") ?: ""
        val origTitle = uri.getQueryParameter("original_title") ?: ""
        val year = uri.getQueryParameter("year") ?: uri.getQueryParameter("fallback_year") ?: ""
        val liftIdParam = uri.getQueryParameter("lift_id") ?: ""
        val season = uri.getQueryParameter("season") ?: "1"
        val episode = uri.getQueryParameter("episode") ?: "1"
        val balancer = (uri.getQueryParameter("balancer") ?: "").lowercase()
        val directUrl = uri.getQueryParameter("url") ?: ""

        // Если это прямой запрос RuTube поиска
        if (path == "/api/player/rutube-search-embed" || balancer == "rutube" || balancer == "bazon") {
            val ruPair = resolveRuTubeIdByTitle(title, origTitle, year, if (season != "1" || episode != "1") season else "", episode, false)
            if (ruPair.first.isNotBlank()) {
                return buildRuTubeEmbedHtml(ruPair.first)
            }
        }

        // Если передан внешний iframe URL (например, vk.com, vidsrc, kodik) в adblock-proxy / kodik-embed
        if (directUrl.startsWith("http") && !directUrl.contains("fanfilm4k")) {
            val html = """
                <!DOCTYPE html>
                <html>
                <head>
                  <meta charset="utf-8">
                  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
                  <style>html,body,iframe{margin:0;padding:0;width:100%;height:100%;background:#000;border:0;overflow:hidden;}</style>
                </head>
                <body>
                  <iframe src="$directUrl" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen></iframe>
                </body>
                </html>
            """.trimIndent()
            return createHtmlResponse(html)
        }

        // Основной 4K/FHD плеер Lift без рекламы (для lift-embed, kinobox-embed, fanfilm-embed и всех балансеров)
        val matchedLiftId = resolveLiftIdByTitle(liftIdParam, title, origTitle, year)
        if (matchedLiftId.isNotBlank()) {
            val embedResp = fetchLiftRaw(
                "https://embed.liftw.ws/embed/movie/$matchedLiftId?host=liftw.ws",
                "embed.liftw.ws",
                6500
            )
            if (embedResp != null && embedResp.first in 200..299 && embedResp.second.isNotEmpty()) {
                var html = String(embedResp.second, Charsets.UTF_8)
                if (html.contains("makePlayer")) {
                    html = html.replace(
                        Regex("<script\\s+data-name=[\"']ad[\"']>[\\s\\S]*?</script>", RegexOption.IGNORE_CASE),
                        "<script data-name=\"ad\">var middleCount = 0, adTimeouts = {}, adsConfig = undefined;</script>"
                    )
                    html = html.replace(Regex("ads:\\s*adsConfig\\s*,"), "ads: undefined,")
                    html = html.replace(Regex("<script\\s+data-name=[\"']ss[\"']>[\\s\\S]*?</script>", RegexOption.IGNORE_CASE), "")
                    html = html.replace(Regex("<script\\s+data-name=[\"']ping[\"']>[\\s\\S]*?</script>", RegexOption.IGNORE_CASE), "")
                    html = html.replace(Regex("stats:\\s*\\[[^\\]]*\\]\\s*,"), "stats: [],")
                    html = html.replace(Regex("src=[\"']//embed\\.liftw\\.ws/cdn\\.js[\"']", RegexOption.IGNORE_CASE), "src=\"/api/player/lift-cdn.js\"")
                    html = html.replace(Regex("src=[\"']//embed\\.liftw\\.ws/js/listen-player\\.js[\"']", RegexOption.IGNORE_CASE), "src=\"/api/player/lift-listen.js\"")
                    html = html.replace(Regex("(?:https?:)?//js\\.fprxnet\\.ws/npm/player-venom@([^/\"']+)/dist/player\\.js", RegexOption.IGNORE_CASE)) { m -> "https://js-jd.utilit.info/npm/player-venom@${m.groupValues[1]}/dist/player.js" }
                    val sNum = season.toIntOrNull() ?: 1
                    val eStr = (episode.toIntOrNull() ?: 1).toString()
                    if (sNum > 1 || eStr != "1") {
                        html = html.replace(
                            Regex("current:\\s*\\{\\s*season:\\s*\\d+\\s*,\\s*episode:\\s*[\"'][^\"']+[\"']\\s*\\}"),
                            "current: { season: $sNum, episode: \"$eStr\" }"
                        )
                    }
                    val reqVoiceJson = JSONObject.quote((uri.getQueryParameter("voice") ?: "").trim())
                    val nativeBridge = """
<script>
(function() {
  var LIFT_ID = ${JSONObject.quote(matchedLiftId)};
  var REQ_VOICE = $reqVoiceJson;
  var pendingAudioRequest = null;
  var userChangedAudio = false;
  function resolveMatchingSound(availSounds, reqName, reqIdx) {
    if (!Array.isArray(availSounds) || availSounds.length === 0) return reqName || '';
    var vLow = String(reqName || '').trim().toLowerCase();
    if (!vLow) return (typeof reqIdx === 'number' && availSounds[reqIdx]) ? availSounds[reqIdx] : '';
    var exact = availSounds.find(function(n) { return String(n).trim().toLowerCase() === vLow; });
    if (exact) return exact;
    var alias = availSounds.find(function(n) {
      var sLow = String(n).toLowerCase();
      if (vLow === 'rhs' || vLow.indexOf('red head') !== -1) return sLow.indexOf('red head') !== -1 || sLow.indexOf('rhs') !== -1 || sLow.indexOf('lostfilm') !== -1;
      if (vLow.indexOf('hdrezka') !== -1 || vLow.indexOf('резка') !== -1) return sLow.indexOf('hdrezka') !== -1 || sLow.indexOf('резка') !== -1 || sLow.indexOf('tvshows') !== -1;
      if (vLow === 'original' || vLow === 'sub' || vLow.indexOf('субтитр') !== -1) return sLow.indexOf('оригинал') !== -1 || sLow.indexOf('original') !== -1 || sLow.indexOf('eng') !== -1;
      return false;
    });
    if (alias) return alias;
    var partial = availSounds.find(function(n) {
      var sLow = String(n).trim().toLowerCase();
      return sLow && (sLow.indexOf(vLow) !== -1 || vLow.indexOf(sLow) !== -1);
    });
    if (partial) return partial;
    if (typeof reqIdx === 'number' && reqIdx >= 0 && availSounds[reqIdx]) return availSounds[reqIdx];
    return '';
  }
  function applyTargetAudio(reqName, reqIdx) {
    try {
      REQ_VOICE = '';
      pendingAudioRequest = { name: reqName, index: reqIdx };
      if (!window.app || !app._settings || !app._settings.ctrl || !app._settings.ctrl.sound) return false;
      var ctrl = app._settings.ctrl;
      var avail = (ctrl.ls && ctrl.ls.sound && Array.isArray(ctrl.ls.sound.value)) ? ctrl.ls.sound.value : [];
      var target = resolveMatchingSound(avail, reqName, reqIdx) || reqName;
      if (target) {
        ctrl.sound.value = target;
        try {
          localStorage.setItem('storm_lift_audio_' + LIFT_ID, target);
          localStorage.setItem('storm_lift_default_audio', target);
        } catch (_) {}
        pendingAudioRequest = null;
        return true;
      }
    } catch (_) {}
    return false;
  }
  function applySavedPrefs() {
    try {
      if (!window.app || !app._settings || !app._settings.ctrl) return;
      var ctrl = app._settings.ctrl;
      var savedAudio = '';
      try { savedAudio = localStorage.getItem('storm_lift_audio_' + LIFT_ID) || localStorage.getItem('storm_lift_default_audio') || ''; } catch (_) {}
      if (ctrl.sound && ctrl.ls && ctrl.ls.sound && Array.isArray(ctrl.ls.sound.value)) {
        var avail = ctrl.ls.sound.value;
        var chosen = '';
        if (pendingAudioRequest) {
          chosen = resolveMatchingSound(avail, pendingAudioRequest.name, pendingAudioRequest.index);
          pendingAudioRequest = null;
        }
        if (!chosen && userChangedAudio && savedAudio) chosen = resolveMatchingSound(avail, savedAudio, -1);
        if (!chosen && REQ_VOICE) chosen = resolveMatchingSound(avail, REQ_VOICE, -1);
        if (!chosen && savedAudio) chosen = resolveMatchingSound(avail, savedAudio, -1);
        if (chosen) ctrl.sound.value = chosen;
      }
    } catch (_) {}
  }
  window.addEventListener('message', function(e) {
    var d = e.data || {};
    if (typeof d === 'string') { try { d = JSON.parse(d); } catch (_) { d = {}; } }
    var vidEl = document.querySelector('video');
    if ((d.type === 'STORM_SEEK_DELTA' || d.action === 'seek') && vidEl) {
      var ds = Number(d.delta !== undefined ? d.delta : d.val) || 0;
      if (ds) vidEl.currentTime = Math.max(0, Math.min(vidEl.duration || Infinity, (vidEl.currentTime || 0) + ds));
    }
    if (d.type === 'STORM_SEEK_TO' && vidEl && d.time !== undefined) {
      vidEl.currentTime = Math.max(0, Number(d.time) || 0);
    }
    if ((d.type === 'STORM_SET_SPEED' || d.action === 'speed') && vidEl && d.speed) {
      vidEl.playbackRate = Number(d.speed) || 1;
    }
    if (d.type === 'STORM_PLAY_PAUSE' && vidEl) {
      if (d.action === 'pause') vidEl.pause();
      else if (d.action === 'play') vidEl.play().catch(function(){});
      else if (vidEl.paused) vidEl.play().catch(function(){});
      else vidEl.pause();
    }
    if (d.type === 'STORM_SET_AUDIO' && (d.name || typeof d.index === 'number')) {
      userChangedAudio = true;
      applyTargetAudio(d.name || '', typeof d.index === 'number' ? d.index : -1);
    }
    if (d.req === 'setting set' && d.key === 'sound' && d.value) {
      userChangedAudio = true;
      REQ_VOICE = '';
      try {
        localStorage.setItem('storm_lift_audio_' + LIFT_ID, d.value);
        localStorage.setItem('storm_lift_default_audio', d.value);
      } catch (_) {}
    }
  });
  var tmr = setInterval(function() {
    if (!window.app || !app._settings || !app._settings.ctrl) return;
    clearInterval(tmr);
    setTimeout(applySavedPrefs, 450);
    var ctrl = app._settings.ctrl;
    try {
      if (ctrl.ls && ctrl.ls.sound && Array.isArray(ctrl.ls.sound.value) && ctrl.ls.sound.value.length > 0) {
        window.parent.postMessage({
          type: 'STORM_LIFT_AUDIO_TRACKS',
          liftId: LIFT_ID,
          tracks: ctrl.ls.sound.value,
          active: ctrl.sound ? ctrl.sound.value : ''
        }, '*');
      }
    } catch (_) {}
    if (ctrl.sound && typeof ctrl.sound.watch === 'function') {
      ctrl.sound.watch(function(v) {
        if (v) {
          try {
            localStorage.setItem('storm_lift_audio_' + LIFT_ID, v);
            localStorage.setItem('storm_lift_default_audio', v);
          } catch (_) {}
          window.parent.postMessage({ type: 'STORM_LIFT_PREF_CHANGED', liftId: LIFT_ID, audioTitle: v }, '*');
        }
      });
    }
  }, 300);
})();
</script>
""".trimIndent()
                    html = if (html.contains("</body>", ignoreCase = true)) {
                        html.replaceFirst(Regex("</body>", RegexOption.IGNORE_CASE), "$nativeBridge\n</body>")
                    } else {
                        "$html\n$nativeBridge"
                    }
                    return createHtmlResponse(html)
                }
            }
        }

        // Гарантированный резерв через проверенный кино-каталог RuTube
        val fallbackRuPair = resolveRuTubeIdByTitle(title, origTitle, year, "", "", false)
        if (fallbackRuPair.first.isNotBlank()) {
            return buildRuTubeEmbedHtml(fallbackRuPair.first)
        }

        // Если цифровая премьера ещё не вышла - ищем официальный трейлер и показываем честный экран премьеры
        val trailerPair = resolveRuTubeIdByTitle(title, origTitle, year, "", "", true)
        return buildPremiereFallbackHtml(title, origTitle, year, trailerPair.first)
    }

    private fun normalizeLiftJsonArrayToStormItems(arr: JSONArray): JSONArray {
        val out = JSONArray()
        for (i in 0 until arr.length()) {
            val raw = arr.optJSONObject(i) ?: continue
            val info = raw.optJSONObject("info") ?: JSONObject()
            val liftId = raw.optString("id").ifBlank { info.optString("id") }
            if (liftId.isBlank()) continue
            val title = raw.optString("name").ifBlank { info.optString("name", "Без названия") }
            val origTitle = raw.optString("origin_name").ifBlank { info.optString("name_eng", "") }
            val year = raw.optString("year").ifBlank { info.optString("year", "2026") }
            val kp = raw.optDouble("kp_rating", info.optDouble("kp_rating", 0.0))
            val imdb = raw.optDouble("imdb_rating", info.optDouble("imdb_rating", 0.0))
            val rating = if (kp > 0) kp else imdb
            val rawQual = raw.optString("quality", "FHD").uppercase()
            val is4k = rawQual.contains("4K") || rawQual.contains("UHD")
            val rawPoster = info.optString("poster_big").ifBlank { info.optString("poster").ifBlank { raw.optString("poster") } }
            val poster = if (rawPoster.isNotBlank()) {
                "/api/media/image-proxy?url=${URLEncoder.encode(rawPoster, "UTF-8")}&title=${URLEncoder.encode(title, "UTF-8")}"
            } else {
                "/api/media/image-proxy?title=${URLEncoder.encode(title, "UTF-8")}"
            }
            val tNum = raw.optInt("type", 1)
            val mediaType = when (tNum) {
                2 -> "cartoons"
                3, 4 -> "series"
                5 -> "cartoon-series"
                6 -> "anime-movies"
                7 -> "anime-series"
                else -> "movies"
            }
            val itemObj = JSONObject().apply {
                put("id", "lift_$liftId")
                put("lift_id", liftId)
                put("source", "lift")
                put("title", title)
                put("original_title", origTitle)
                put("year", year)
                put("poster", poster)
                put("backdrop", poster)
                put("rating", if (rating > 0) Math.round(rating * 10.0) / 10.0 else 7.8)
                put("quality", if (is4k) "4K UHD" else "1080p FHD")
                put("is_4k", is4k)
                put("is4K", is4k)
                put("media_type", mediaType)
                put("is_series", mediaType.contains("series"))
                put("description", info.optString("description", raw.optString("description", "")))
            }
            out.put(itemObj)
        }
        return out
    }

    private fun handleNativeSeriesOptions(uri: Uri): WebResourceResponse {
        try {
            val targetUrl = uri.getQueryParameter("url") ?: ""
            val targetUri = if (targetUrl.isNotBlank()) Uri.parse("http://localhost$targetUrl") else uri
            val liftIdParam = targetUri.getQueryParameter("lift_id")
                ?: uri.getQueryParameter("mediaId")?.removePrefix("lift_") ?: ""
            val title = uri.getQueryParameter("title") ?: targetUri.getQueryParameter("title") ?: ""
            val origTitle = targetUri.getQueryParameter("original_title") ?: ""
            val year = targetUri.getQueryParameter("year") ?: ""
            val matchedLiftId = resolveLiftIdByTitle(liftIdParam, title, origTitle, year)
            if (matchedLiftId.isNotBlank()) {
                val embedResp = fetchLiftRaw("https://embed.liftw.ws/embed/movie/$matchedLiftId?host=liftw.ws", "embed.liftw.ws", 5500)
                if (embedResp != null && embedResp.first in 200..299 && embedResp.second.isNotEmpty()) {
                    val html = String(embedResp.second, Charsets.UTF_8)
                    val sIdx = html.indexOf("seasons:")
                    if (sIdx != -1) {
                        val bStart = html.indexOf('[', sIdx)
                        if (bStart != -1) {
                            var depth = 0
                            var bEnd = -1
                            for (i in bStart until html.length) {
                                val ch = html[i]
                                if (ch == '[') depth++
                                else if (ch == ']') {
                                    depth--
                                    if (depth == 0) { bEnd = i + 1; break }
                                }
                            }
                            if (bEnd > bStart) {
                                val rawSeasons = JSONArray(html.substring(bStart, bEnd))
                                val formattedSeasons = JSONArray()
                                for (si in 0 until rawSeasons.length()) {
                                    val sObj = rawSeasons.optJSONObject(si) ?: continue
                                    val sNum = sObj.optInt("season", si + 1)
                                    val rawEps = sObj.optJSONArray("episodes") ?: JSONArray()
                                    val formattedEps = JSONArray()
                                    for (ei in 0 until rawEps.length()) {
                                        val eObj = rawEps.optJSONObject(ei) ?: continue
                                        val epNum = eObj.optString("episode", (ei + 1).toString()).toIntOrNull() ?: (ei + 1)
                                        val audioNames = eObj.optJSONObject("audio")?.optJSONArray("names") ?: JSONArray()
                                        val transArr = JSONArray()
                                        for (ai in 0 until audioNames.length()) {
                                            val voName = audioNames.optString(ai, "").trim()
                                            if (voName.isNotBlank()) {
                                                transArr.put(JSONObject().apply {
                                                    put("id", "lift_vo_$ai")
                                                    put("name", voName)
                                                    put("quality", "1080p / 4K")
                                                    put("is_uhd", true)
                                                })
                                            }
                                        }
                                        formattedEps.put(JSONObject().apply {
                                            put("episode", epNum)
                                            put("id", eObj.optInt("id", epNum))
                                            put("name", eObj.optString("title", "").ifBlank { "$epNum серия" })
                                            put("translations", transArr)
                                        })
                                    }
                                    formattedSeasons.put(JSONObject().apply {
                                        put("season", sNum)
                                        put("name", "Сезон $sNum")
                                        put("episodes_count", formattedEps.length())
                                        put("episodes", formattedEps)
                                    })
                                }
                                if (formattedSeasons.length() > 0) {
                                    val firstTrans = formattedSeasons.optJSONObject(0)
                                        ?.optJSONArray("episodes")?.optJSONObject(0)
                                        ?.optJSONArray("translations")?.optJSONObject(0)
                                    val out = JSONObject().apply {
                                        put("success", true)
                                        put("type", "series")
                                        put("source", "lift")
                                        put("lift_id", matchedLiftId)
                                        put("active", JSONObject().apply {
                                            put("season", formattedSeasons.optJSONObject(0)?.optInt("season", 1) ?: 1)
                                            put("episode", formattedSeasons.optJSONObject(0)?.optJSONArray("episodes")?.optJSONObject(0)?.optInt("episode", 1) ?: 1)
                                            put("translation", firstTrans?.optString("name", "Дубляж") ?: "Дубляж")
                                            put("id_translation", firstTrans?.optString("id", "lift_vo_0") ?: "lift_vo_0")
                                            put("is_uhd", true)
                                        })
                                        put("seasons", formattedSeasons)
                                    }
                                    return createJsonResponse(out.toString())
                                }
                            }
                        }
                    }
                    // Фильм без seasons[]: извлекаем первый блок "audio":{"names":[...]}
                    val aIdx = html.indexOf("\"audio\":{")
                    if (aIdx != -1) {
                        val bStart = html.indexOf('{', aIdx + 7)
                        val bEnd = html.indexOf('}', bStart)
                        if (bStart != -1 && bEnd > bStart) {
                            val audioNames = JSONObject(html.substring(bStart, bEnd + 1)).optJSONArray("names")
                            if (audioNames != null && audioNames.length() > 0) {
                                val transArr = JSONArray()
                                for (ai in 0 until audioNames.length()) {
                                    val voName = audioNames.optString(ai, "").trim()
                                    if (voName.isNotBlank()) {
                                        transArr.put(JSONObject().apply {
                                            put("id", "lift_vo_$ai")
                                            put("name", voName)
                                            put("quality", "4K UHD")
                                            put("is_uhd", true)
                                        })
                                    }
                                }
                                val epObj = JSONObject().apply {
                                    put("episode", 1)
                                    put("name", "Фильм")
                                    put("translations", transArr)
                                }
                                val seasonObj = JSONObject().apply {
                                    put("season", 1)
                                    put("name", "Фильм")
                                    put("episodes_count", 1)
                                    put("episodes", JSONArray().put(epObj))
                                }
                                val firstTrans = transArr.optJSONObject(0)
                                val out = JSONObject().apply {
                                    put("success", true)
                                    put("type", "movie")
                                    put("source", "lift")
                                    put("lift_id", matchedLiftId)
                                    put("active", JSONObject().apply {
                                        put("season", 1)
                                        put("episode", 1)
                                        put("translation", firstTrans?.optString("name", "Дубляж") ?: "Дубляж")
                                        put("id_translation", firstTrans?.optString("id", "lift_vo_0") ?: "lift_vo_0")
                                        put("is_uhd", true)
                                    })
                                    put("seasons", JSONArray().put(seasonObj))
                                }
                                return createJsonResponse(out.toString())
                            }
                        }
                    }
                }
            }
        } catch (_: Throwable) {}
        return createJsonResponse("""{"success":false,"seasons":[]}""")
    }

    private fun handleStormApiIntercept(uri: Uri): WebResourceResponse {
        val path = uri.path ?: "/api/"

        if (path == "/api/health" || path == "/api/player/health") {
            return createJsonResponse("""{"status":"ok","native_android":true,"version":"1.9.2"}""")
        }

        if (path == "/api/media/image-proxy") {
            return handleNativeImageProxy(uri)
        }

        if (path.startsWith("/api/player/")) {
            if (path == "/api/player/series-options") {
                return handleNativeSeriesOptions(uri)
            }
            if (path == "/api/player/check-stream") {
                return createJsonResponse("""{"alive":true}""")
            }
            return handleNativePlayerEmbed(uri)
        }

        if (path.startsWith("/api/auth/")) {
            val prefs = getSharedPreferences("storm_auth_prefs", MODE_PRIVATE)
            if (path == "/api/auth/logout") {
                prefs.edit().clear().apply()
                return createJsonResponse("""{"success":true}""")
            }
            val savedUser = prefs.getString("username", null)
            val savedEmail = prefs.getString("email", null)
            if (savedUser.isNullOrBlank()) {
                return createJsonResponse("""{"user":null,"authenticated":false}""")
            }
            val userJson = JSONObject().apply {
                put("id", prefs.getInt("user_id", 0))
                put("username", savedUser)
                put("email", savedEmail ?: "")
                put("role", prefs.getString("role", "user") ?: "user")
                put("avatar", "assets/avatar_default.svg")
            }
            val respJson = JSONObject().apply {
                put("success", true)
                put("token", prefs.getString("token", "offline_android_token") ?: "offline_android_token")
                put("user", userJson)
                put("stats", JSONObject().put("bookmarks_count", 0).put("history_count", 0))
            }
            return createJsonResponse(respJson.toString())
        }

        if (path == "/api/media/search") {
            val q = uri.getQueryParameter("q") ?: uri.getQueryParameter("query") ?: ""
            if (q.isNotBlank()) {
                val liftResp = fetchLiftRaw(
                    "https://api.liftw.ws/search?q=${URLEncoder.encode(q, "UTF-8")}",
                    "api.liftw.ws",
                    4500
                )
                if (liftResp != null && liftResp.first in 200..299 && liftResp.second.isNotEmpty()) {
                    return try {
                        val arr = JSONArray(String(liftResp.second, Charsets.UTF_8))
                        val items = normalizeLiftJsonArrayToStormItems(arr)
                        createJsonResponse(JSONObject().put("items", items).put("total_items", items.length()).toString())
                    } catch (_: Throwable) {
                        createJsonResponse("""{"items":[]}""")
                    }
                }
            }
            return createJsonResponse("""{"items":[]}""")
        }

        if (path == "/api/media/catalog") {
            val cat = (uri.getQueryParameter("category") ?: "popular").lowercase()
            val page = (uri.getQueryParameter("page") ?: "1").toIntOrNull() ?: 1
            val offset = (page - 1) * 24
            val liftCat = when (cat) {
                "movies" -> "films"
                "series" -> "series"
                "cartoons" -> "cartoons"
                "cartoon-series" -> "cartoon_series"
                "anime", "anime-series" -> "anime_series"
                "anime-movies" -> "anime_films"
                else -> "all"
            }
            val apiUrl = if (liftCat == "all") {
                "https://api.liftw.ws/list?type=film&last=true&limit=24&offset=$offset"
            } else {
                "https://api.liftw.ws/list/categories?category=$liftCat&sort=views&limit=24&offset=$offset"
            }
            val liftResp = fetchLiftRaw(apiUrl, "api.liftw.ws", 4500)
            if (liftResp != null && liftResp.first in 200..299 && liftResp.second.isNotEmpty()) {
                return try {
                    val rawStr = String(liftResp.second, Charsets.UTF_8).trim()
                    val arr = if (rawStr.startsWith("[")) JSONArray(rawStr) else JSONObject(rawStr).optJSONArray("items") ?: JSONArray()
                    val items = normalizeLiftJsonArrayToStormItems(arr)
                    val out = JSONObject().apply {
                        put("items", items)
                        put("total_pages", 100)
                        put("total_items", 2400)
                    }
                    createJsonResponse(out.toString())
                } catch (_: Throwable) {
                    createJsonResponse("""{"items":[],"total_pages":1,"total_items":0}""")
                }
            }
            return createJsonResponse("""{"items":[],"total_pages":1,"total_items":0}""")
        }

        if (path == "/api/bookmarks" || path == "/api/media/continue-watching" || path == "/api/lists" || path == "/api/achievements") {
            return createJsonResponse("[]")
        }

        return createJsonResponse("""{"success":true,"offline_bridge":true}""")
    }

    private fun setupClients() {
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val url = request?.url?.toString() ?: return false
                val urlLower = url.lowercase()
                if (url.endsWith(".apk") || url.contains("/releases/download/")) {
                    try {
                        val intent = android.content.Intent(android.content.Intent.ACTION_VIEW, request.url)
                        startActivity(intent)
                        return true
                    } catch (_: Exception) {}
                }
                if (urlLower.contains("rutube.ru/video/") ||
                    urlLower.contains("rutube.ru/channel/") ||
                    urlLower.contains("rutube.ru/?") ||
                    urlLower == "https://rutube.ru/" ||
                    urlLower == "https://rutube.ru" ||
                    urlLower.contains("1xbet") ||
                    urlLower.contains("melbet") ||
                    urlLower.contains("winline") ||
                    urlLower.contains("fonbet") ||
                    urlLower.contains("vavada")) {
                    return true
                }
                return false
            }

            override fun onReceivedError(
                view: WebView?,
                request: WebResourceRequest?,
                error: WebResourceError?
            ) {
                super.onReceivedError(view, request, error)
                if (isActivityDestroyed.get() || isFinishing || isDestroyed) return
                if (request?.isForMainFrame == true) {
                    isRemoteServerOnline = false
                    try {
                        val html = assets.open("index.html").bufferedReader().use { it.readText() }
                        lastKnownWebViewUrl = "https://stormmultimedia.ru/"
                        view?.loadDataWithBaseURL(
                            "https://stormmultimedia.ru/",
                            html,
                            "text/html",
                            "UTF-8",
                            "https://stormmultimedia.ru/"
                        )
                    } catch (_: Throwable) {
                        loadAppContent()
                    }
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                if (isActivityDestroyed.get() || isFinishing || isDestroyed) return
                lastKnownWebViewUrl = url ?: lastKnownWebViewUrl
                val density = resources.displayMetrics.density
                val rootInsets = ViewCompat.getRootWindowInsets(rootLayout)
                val bars = rootInsets?.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
                val topCssPx = if (bars != null) (bars.top / density).toInt() else 0
                val bottomCssPx = if (bars != null) (bars.bottom / density).toInt() else 0
                val js = "document.documentElement.style.setProperty('--storm-safe-top', '${topCssPx}px'); document.documentElement.style.setProperty('--storm-safe-bottom', '${bottomCssPx}px');"
                view?.evaluateJavascript(js, null)
                try { android.webkit.CookieManager.getInstance().flush() } catch (_: Throwable) {}
            }

            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest?
            ): WebResourceResponse? {
                val url = request?.url ?: return super.shouldInterceptRequest(view, request)
                val method = request.method ?: "GET"
                val host = url.host?.lowercase()
                val reqPath = url.path ?: "/"
                if (!method.equals("GET", ignoreCase = true)) {
                    if (!isRemoteServerOnline &&
                        (host == "stormmultimedia.ru" || host == "www.stormmultimedia.ru" || isLanOrLoopbackHost(host)) &&
                        reqPath.startsWith("/api/")
                    ) {
                        if (method.equals("OPTIONS", ignoreCase = true)) {
                            return WebResourceResponse(
                                "text/plain",
                                "UTF-8",
                                204,
                                "No Content",
                                corsHeaders("text/plain; charset=UTF-8"),
                                ByteArrayInputStream(ByteArray(0))
                            )
                        }
                        return createJsonResponse("""{"ok":false,"offline":true}""", 503)
                    }
                    return super.shouldInterceptRequest(view, request)
                }

                if (!isRemoteServerOnline && (host == "stormmultimedia.ru" || host == "www.stormmultimedia.ru")) {
                    val path = url.path ?: "/"
                    if (path == "/" || path == "/index.html") {
                        return createAssetResponse("text/html", "index.html") ?: super.shouldInterceptRequest(view, request)
                    }
                    if (path == "/remote.html") {
                        return createAssetResponse("text/html", "remote.html") ?: super.shouldInterceptRequest(view, request)
                    }

                    if (path.startsWith("/api/")) {
                        return handleStormApiIntercept(url)
                    }

                    if (path.startsWith("/styles/") || path.startsWith("/js/") || path.startsWith("/assets/") || path.startsWith("/vendor/") || path == "/manifest.json") {
                        val assetPath = path.removePrefix("/")
                        val cleanPath = assetPath.substringBefore("?")
                        val mimeType = when {
                            cleanPath.endsWith(".css") -> "text/css"
                            cleanPath.endsWith(".js") -> "application/javascript"
                            cleanPath.endsWith(".svg") -> "image/svg+xml"
                            cleanPath.endsWith(".png") -> "image/png"
                            cleanPath.endsWith(".jpg") || cleanPath.endsWith(".jpeg") -> "image/jpeg"
                            cleanPath.endsWith(".webp") -> "image/webp"
                            cleanPath.endsWith(".ico") -> "image/x-icon"
                            cleanPath.endsWith(".woff2") -> "font/woff2"
                            cleanPath.endsWith(".woff") -> "font/woff"
                            cleanPath.endsWith(".ttf") -> "font/ttf"
                            cleanPath.endsWith(".json") -> "application/json"
                            else -> "application/octet-stream"
                        }
                        return createAssetResponse(mimeType, cleanPath) ?: super.shouldInterceptRequest(view, request)
                    }
                }

                // Прозрачный DNS-обход для прямых запросов к *.liftw.ws внутри плеерных iframe на Android
                if (host != null && (host.endsWith("liftw.ws") || host.endsWith("lateremb.ws"))) {
                    val liftResp = fetchLiftRaw(url.toString(), host, 5500)
                    if (liftResp != null && liftResp.first in 200..299 && liftResp.second.isNotEmpty()) {
                        val path = url.path ?: ""
                        val mime = when {
                            path.endsWith(".js") -> "application/javascript"
                            path.endsWith(".css") -> "text/css"
                            host.startsWith("img.") || path.endsWith(".jpg") || path.endsWith(".webp") -> "image/jpeg"
                            else -> "application/json"
                        }
                        return WebResourceResponse(
                            mime,
                            "UTF-8",
                            200,
                            "OK",
                            corsHeaders(mime),
                            ByteArrayInputStream(liftResp.second)
                        )
                    }
                }

                if (host != null) {
                    val urlStr = url.toString().lowercase()
                    val isRutubeAd = host.startsWith("a.rutube.ru") ||
                                     host.startsWith("yast.rutube.ru") ||
                                     host.startsWith("ssp.rutube.ru") ||
                                     host.startsWith("goya.rutube.ru") ||
                                     (host.contains("rutube.ru") && (
                                         urlStr.contains("/api/v1/ad") ||
                                         urlStr.contains("/gowast/") ||
                                         urlStr.contains("/adonline/") ||
                                         urlStr.contains("/banner/") ||
                                         urlStr.contains("/ssp/")
                                     ))

                    if (isRutubeAd) {
                        val emptyVast = "<?xml version=\"1.0\" encoding=\"UTF-8\"?><VAST version=\"2.0\"></VAST>"
                        return WebResourceResponse(
                            "application/xml",
                            "UTF-8",
                            200,
                            "OK",
                            corsHeaders("application/xml; charset=UTF-8"),
                            ByteArrayInputStream(emptyVast.toByteArray())
                        )
                    }

                    val adHosts = arrayOf(
                        "adsystem", "adriver", "doubleclick", "yandex.ru/ads", "an.yandex",
                        "adservice", "googlesyndication", "adnxs", "adfox", "adkernel",
                        "redclick", "marketgid", "begun", "target.my.com", "moevideo",
                        "traff", "clicker", "bidding", "banner", "1xbet", "melbet",
                        "betboom", "winline", "fonbet", "parimatch", "vulkan", "pin-up",
                        "vavada", "mostbet", "propellerads", "clickadu", "popcash",
                        "adsterra", "exoclick", "trafficjunky", "hilltopads", "evadav"
                    )
                    val isAd = adHosts.any { host.contains(it) } ||
                               urlStr.contains("/vast/") ||
                               urlStr.contains("/vpaid/") ||
                               urlStr.contains("preroll") ||
                               urlStr.contains("midroll")

                    val isWhitelisted = host.contains("stormmultimedia.ru") ||
                                        host.contains("192.168.1.154") ||
                                       host.contains("tmdb.org") ||
                                       host.contains("themoviedb.org") ||
                                       host.contains("wsrv.nl") ||
                                       host.contains("weserv.nl") ||
                                       host.contains("liftw.ws") ||
                                       host.contains("anilibria") ||
                                       (host == "rutube.ru" || host == "www.rutube.ru" || host == "bl.rutube.ru") ||
                                       host.contains("vkvideo.ru") ||
                                       host.contains("vk.com")

                    if (isAd && !isWhitelisted) {
                        return WebResourceResponse(
                            "text/plain",
                            "UTF-8",
                            200,
                            "OK",
                            emptyMap(),
                            ByteArrayInputStream(ByteArray(0))
                        )
                    }
                }

                return super.shouldInterceptRequest(view, request)
            }

            @SuppressLint("WebViewClientOnReceivedSslError")
            override fun onReceivedSslError(
                view: WebView?,
                handler: SslErrorHandler?,
                error: SslError?
            ) {
                val host = try {
                    error?.url?.let { Uri.parse(it).host }
                } catch (_: Throwable) {
                    null
                }
                if (isLanOrLoopbackHost(host)) {
                    handler?.proceed()
                } else {
                    handler?.cancel()
                }
            }
        }

        webView.setDownloadListener { url, userAgent, contentDisposition, mimetype, _ ->
            try {
                if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.TIRAMISU) {
                    val prefs = getSharedPreferences("storm_webview_prefs", MODE_PRIVATE)
                    val notifGranted = ContextCompat.checkSelfPermission(
                        this@MainActivity,
                        android.Manifest.permission.POST_NOTIFICATIONS
                    ) == PackageManager.PERMISSION_GRANTED
                    if (!notifGranted && !prefs.getBoolean("notif_permission_asked", false)) {
                        prefs.edit().putBoolean("notif_permission_asked", true).apply()
                        androidx.core.app.ActivityCompat.requestPermissions(
                            this@MainActivity,
                            arrayOf(android.Manifest.permission.POST_NOTIFICATIONS),
                            1002
                        )
                    }
                }
                val request = DownloadManager.Request(Uri.parse(url))
                val fileName = URLUtil.guessFileName(url, contentDisposition, mimetype)
                request.setMimeType(mimetype)
                val cookies = CookieManager.getInstance().getCookie(url)
                if (!cookies.isNullOrEmpty()) request.addRequestHeader("cookie", cookies)
                request.addRequestHeader("User-Agent", userAgent)
                request.setTitle(fileName)
                request.setDescription("Загрузка файла из STORM MULTIMEDIA")
                request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                try {
                    request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
                } catch (_: Exception) {
                    request.setDestinationInExternalFilesDir(this@MainActivity, Environment.DIRECTORY_DOWNLOADS, fileName)
                }
                val dm = getSystemService(DOWNLOAD_SERVICE) as DownloadManager
                dm.enqueue(request)
                runOnUiThread {
                    Toast.makeText(this@MainActivity, "Загрузка: $fileName", Toast.LENGTH_SHORT).show()
                }
            } catch (_: Exception) {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                } catch (_: Exception) {}
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                fileUploadCallback?.onReceiveValue(null)
                fileUploadCallback = filePathCallback
                return try {
                    val intent = fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                    }
                    fileChooserLauncher.launch(intent)
                    true
                } catch (_: Exception) {
                    fileUploadCallback = null
                    false
                }
            }

            override fun onPermissionRequest(request: PermissionRequest?) {
                if (request == null) return
                val resources = request.resources ?: emptyArray()
                val needsAudio = resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE)
                if (needsAudio) {
                    val hasMic = ContextCompat.checkSelfPermission(
                        this@MainActivity,
                        android.Manifest.permission.RECORD_AUDIO
                    ) == PackageManager.PERMISSION_GRANTED
                    if (hasMic) {
                        runOnUiThread { request.grant(resources) }
                    } else {
                        pendingAudioPermissionRequest = request
                        runOnUiThread {
                            micPermissionLauncher.launch(android.Manifest.permission.RECORD_AUDIO)
                        }
                    }
                } else {
                    runOnUiThread { request.grant(resources) }
                }
            }

            override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                if (customView != null) {
                    onHideCustomView()
                    return
                }

                customView = view
                customViewCallback = callback

                webView.visibility = View.GONE
                customViewContainer.visibility = View.VISIBLE
                customViewContainer.addView(view)

                WindowCompat.setDecorFitsSystemWindows(window, false)
                rootLayout.setPadding(0, 0, 0, 0)
                hideSystemUI()

                requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR
            }

            override fun onHideCustomView() {
                if (customView == null) return

                customViewContainer.removeView(customView)
                customView = null
                customViewCallback?.onCustomViewHidden()
                customViewCallback = null

                customViewContainer.visibility = View.GONE
                webView.visibility = View.VISIBLE

                WindowCompat.setDecorFitsSystemWindows(window, false)
                rootLayout.setPadding(0, 0, 0, 0)
                hideSystemUI()

                requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR
            }

            override fun onJsPrompt(
                view: WebView?,
                url: String?,
                message: String?,
                defaultValue: String?,
                result: android.webkit.JsPromptResult?
            ): Boolean {
                if (isFinishing || isDestroyed) {
                    result?.cancel()
                    return true
                }
                val input = android.widget.EditText(this@MainActivity).apply {
                    setText(defaultValue ?: "")
                    setTextColor(Color.WHITE)
                    setHintTextColor(Color.GRAY)
                    setPadding(48, 32, 48, 32)
                }
                android.app.AlertDialog.Builder(this@MainActivity, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                    .setTitle("STORM MULTIMEDIA")
                    .setMessage(message ?: "")
                    .setView(input)
                    .setPositiveButton("OK") { _, _ -> result?.confirm(input.text?.toString() ?: "") }
                    .setNegativeButton("Отмена") { _, _ -> result?.cancel() }
                    .setOnCancelListener { result?.cancel() }
                    .show()
                return true
            }

            override fun onJsConfirm(
                view: WebView?,
                url: String?,
                message: String?,
                result: android.webkit.JsResult?
            ): Boolean {
                if (isFinishing || isDestroyed) {
                    result?.cancel()
                    return true
                }
                android.app.AlertDialog.Builder(this@MainActivity, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                    .setTitle("STORM MULTIMEDIA")
                    .setMessage(message ?: "")
                    .setPositiveButton("Да") { _, _ -> result?.confirm() }
                    .setNegativeButton("Отмена") { _, _ -> result?.cancel() }
                    .setOnCancelListener { result?.cancel() }
                    .show()
                return true
            }
        }
    }

    private fun setupBackNavigation() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (customView != null) {
                    webView.webChromeClient?.onHideCustomView()
                    return
                }

                val checkJs = """
                    (function() {
                        if (typeof window.handleStormBackNavigation === 'function') {
                            return window.handleStormBackNavigation();
                        }
                        var cinema = document.getElementById('cinema-modal');
                        if (cinema && (cinema.classList.contains('is-open') || cinema.classList.contains('active') || document.body.classList.contains('cinema-open'))) {
                            if (typeof window.closePlayerModal === 'function') window.closePlayerModal();
                            else if (cinema.classList.contains('is-open')) cinema.classList.remove('is-open');
                            return true;
                        }
                        var openModal = document.querySelector('.storm-modal-backdrop.is-open, .modal-backdrop.is-open');
                        if (openModal) {
                            openModal.classList.remove('is-open');
                            return true;
                        }
                        return false;
                    })();
                """.trimIndent()

                webView.evaluateJavascript(checkJs) { result ->
                    if (isFinishing || isDestroyed || isActivityDestroyed.get()) return@evaluateJavascript
                    val handled = result?.equals("true", ignoreCase = true) == true
                    if (!handled) {
                        if (::webView.isInitialized && webView.canGoBack()) {
                            webView.goBack()
                        } else {
                            finish()
                        }
                    }
                }
            }
        })
    }

    override fun onPictureInPictureModeChanged(
        isInPictureInPictureMode: Boolean,
        newConfig: Configuration
    ) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        try {
            if (::webView.isInitialized) {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('storm:android-pip',{detail:{active:$isInPictureInPictureMode}}))",
                    null
                )
            }
        } catch (_: Exception) {}
    }

    private fun isTrustedOrigin(urlStr: String?): Boolean {
        if (urlStr.isNullOrBlank()) return false
        val uri = try { Uri.parse(urlStr) } catch (_: Throwable) { return false }
        val scheme = uri.scheme?.lowercase() ?: return false
        if (scheme == "file") {
            return urlStr.startsWith("file:///android_asset/")
        }
        if (scheme != "http" && scheme != "https") return false
        val host = uri.host?.lowercase() ?: return false
        return host == "stormmultimedia.ru" ||
            host == "www.stormmultimedia.ru" ||
            isLanOrLoopbackHost(host)
    }

    private inline fun runOnUiIfTrustedOrigin(crossinline action: () -> Unit) {
        if (isActivityDestroyed.get() || isFinishing || isDestroyed) return
        runOnUiThread {
            if (isActivityDestroyed.get() || isFinishing || isDestroyed || !::webView.isInitialized) {
                return@runOnUiThread
            }
            if (!isTrustedOrigin(webView.url ?: lastKnownWebViewUrl)) return@runOnUiThread
            action()
        }
    }

    inner class StormAndroidBridge {
        @android.webkit.JavascriptInterface
        fun enterPiP(): Boolean {
            if (android.os.Build.VERSION.SDK_INT < android.os.Build.VERSION_CODES.O) return false
            if (!isTrustedOrigin(lastKnownWebViewUrl) || isActivityDestroyed.get()) return false
            return try {
                runOnUiIfTrustedOrigin {
                    val params = PictureInPictureParams.Builder()
                        .setAspectRatio(Rational(16, 9))
                        .build()
                    enterPictureInPictureMode(params)
                }
                true
            } catch (_: Exception) {
                false
            }
        }

        @android.webkit.JavascriptInterface
        fun shareLink(title: String, url: String) {
            val trimmedUrl = url.trim()
            if (trimmedUrl.isNotBlank()) {
                val scheme = try { Uri.parse(trimmedUrl).scheme?.lowercase() } catch (_: Throwable) { null }
                if (scheme !in setOf("http", "https")) return
            }
            runOnUiIfTrustedOrigin {
                try {
                    val sendIntent = Intent(Intent.ACTION_SEND).apply {
                        type = "text/plain"
                        putExtra(Intent.EXTRA_SUBJECT, title)
                        putExtra(Intent.EXTRA_TEXT, if (title.isNotBlank()) "$title\n$trimmedUrl" else trimmedUrl)
                    }
                    startActivity(Intent.createChooser(sendIntent, "Поделиться"))
                } catch (_: Exception) {}
            }
        }

        @android.webkit.JavascriptInterface
        fun openExternalUrl(url: String) {
            val parsed = try { Uri.parse(url.trim()) } catch (_: Throwable) { return }
            val scheme = parsed.scheme?.lowercase()
            if (scheme !in setOf("http", "https")) return
            runOnUiIfTrustedOrigin {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, parsed))
                } catch (_: Exception) {}
            }
        }

        @android.webkit.JavascriptInterface
        fun getAppVersion(): String {
            return try {
                packageManager.getPackageInfo(packageName, 0).versionName ?: "1.9.2"
            } catch (_: Throwable) {
                "1.9.2"
            }
        }

        @android.webkit.JavascriptInterface
        fun exitApp() {
            runOnUiIfTrustedOrigin {
                finish()
            }
        }

        @android.webkit.JavascriptInterface
        fun hapticFeedback() {
            runOnUiIfTrustedOrigin {
                runCatching {
                    rootLayout.performHapticFeedback(android.view.HapticFeedbackConstants.VIRTUAL_KEY)
                }
            }
        }

        @android.webkit.JavascriptInterface
        fun setSystemBarTheme(isLight: Boolean, bgHex: String) {
            val cleanHex = bgHex.trim()
            val validHex = if (Regex("^#[0-9A-Fa-f]{6}([0-9A-Fa-f]{2})?$").matches(cleanHex)) {
                cleanHex
            } else {
                if (isLight) "#f8fafc" else "#0a0d14"
            }
            val parsedColor = try {
                Color.parseColor(validHex)
            } catch (_: Throwable) {
                Color.parseColor(if (isLight) "#f8fafc" else "#0a0d14")
            }
            runOnUiIfTrustedOrigin {
                window.statusBarColor = parsedColor
                window.navigationBarColor = parsedColor
                if (::rootLayout.isInitialized) {
                    rootLayout.setBackgroundColor(parsedColor)
                }
                if (::webView.isInitialized) {
                    webView.setBackgroundColor(parsedColor)
                }
                WindowInsetsControllerCompat(window, window.decorView).apply {
                    isAppearanceLightStatusBars = isLight
                    isAppearanceLightNavigationBars = isLight
                }
            }
        }
    }

    private fun hideSystemUI() {
        WindowCompat.getInsetsController(window, window.decorView).let { controller ->
            controller.hide(WindowInsetsCompat.Type.systemBars())
            controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            hideSystemUI()
        }
    }

    override fun onResume() {
        super.onResume()
        hideSystemUI()
        webView.onResume()
    }

    override fun onPause() {
        super.onPause()
        webView.onPause()
    }

    override fun onDestroy() {
        isActivityDestroyed.set(true)
        synchronized(activeProbeThreads) {
            activeProbeThreads.forEach { thread ->
                try { thread.interrupt() } catch (_: Throwable) {}
            }
            activeProbeThreads.clear()
        }
        try {
            if (::webView.isInitialized) {
                webView.stopLoading()
                webView.webViewClient = WebViewClient()
                webView.webChromeClient = null
                webView.setDownloadListener(null)
                webView.removeJavascriptInterface("StormAndroidBridge")
                webView.removeJavascriptInterface("StormNativeApp")
                webView.removeJavascriptInterface("StormAndroid")
                if (::rootLayout.isInitialized) {
                    rootLayout.removeView(webView)
                }
                webView.removeAllViews()
                webView.destroy()
            }
        } catch (_: Throwable) {}
        super.onDestroy()
    }
}
