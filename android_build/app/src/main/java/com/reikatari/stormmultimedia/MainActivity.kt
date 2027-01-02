package com.reikatari.stormmultimedia

import android.annotation.SuppressLint
import android.app.ActivityManager
import android.app.DownloadManager
import android.app.PictureInPictureParams
import android.app.UiModeManager
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Typeface
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioFormat
import android.media.AudioManager
import android.media.MediaCodecList
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.net.http.SslError
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.Manifest
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.text.TextUtils
import android.util.LruCache
import android.util.Rational
import android.view.Display
import android.view.Gravity
import android.view.InputDevice
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.Surface
import android.view.SurfaceView
import android.view.View
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.PermissionRequest
import android.webkit.RenderProcessGoneDetail
import android.webkit.SslErrorHandler
import android.webkit.URLUtil
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.content.pm.PackageInfoCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.Inet6Address
import java.net.InetAddress
import java.net.URL
import java.net.URLDecoder
import java.net.URLEncoder
import java.security.MessageDigest
import java.security.SecureRandom
import java.security.cert.X509Certificate
import java.util.Collections
import java.util.Locale
import java.util.concurrent.CountDownLatch
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicInteger
import java.util.concurrent.atomic.AtomicReference
import javax.net.ssl.HostnameVerifier
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLSession
import javax.net.ssl.TrustManager
import javax.net.ssl.X509TrustManager
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.roundToInt

class MainActivity : ComponentActivity() {
    companion object {
        private const val MAX_IMAGE_DOWNLOAD_BYTES = 2_500_000
        private const val POSTER_DISK_CACHE_MAX_BYTES = 64L * 1024L * 1024L
        private const val POSTER_DISK_CACHE_LOW_RAM_MAX_BYTES = 32L * 1024L * 1024L
        private const val POSTER_DISK_BUDGET_CHECK_INTERVAL = 25
        private const val POSTER_DISK_CACHE_DIR = "storm_poster_lru"
        private const val NETWORK_PREFS_NAME = "storm_network_prefs"
        private const val KEY_CUSTOM_LAN_URL = "custom_lan_url"
        private const val LOW_RAM_THRESHOLD_BYTES = 2_650_000_000L
        private const val MICROSD_MIN_FREE_BYTES = 256L * 1024L * 1024L
        private const val LAN_PROBE_FAST_WINDOW_MS = 240L
    }

    private var fileUploadCallback: ValueCallback<Array<Uri>>? = null
    private var pendingAudioPermissionRequest: PermissionRequest? = null
    private var pendingAudioGrantedResources: Array<String>? = null
    @Volatile private var pendingNativeSpeechRecognizer: Boolean = false
    private var inAppSpeechRecognizer: SpeechRecognizer? = null
    @Volatile private var isWebTextInputFocused: Boolean = false
    @Volatile private var lastDpadNavDispatchMs: Long = 0L
    @Volatile private var lastAxisNavDispatchMs: Long = 0L
    @Volatile private var lastBackPressMs: Long = 0L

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
        val startPendingVoice = pendingNativeSpeechRecognizer
        pendingNativeSpeechRecognizer = false
        val req = pendingAudioPermissionRequest
        val allowed = pendingAudioGrantedResources
        pendingAudioPermissionRequest = null
        pendingAudioGrantedResources = null
        if (startPendingVoice && req == null) {
            if (granted) {
                startInAppSpeechRecognizer()
            } else {
                dispatchVoiceResultToWeb("", emptyList(), "mic_permission_denied")
            }
            return@registerForActivityResult
        }
        if (req != null) {
            if (granted) {
                req.grant(allowed ?: req.resources)
            } else {
                val fallbackDrm = allowed?.filter { it == PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID }?.toTypedArray()
                if (!fallbackDrm.isNullOrEmpty()) {
                    req.grant(fallbackDrm)
                } else {
                    req.deny()
                }
            }
        }
    }

    private fun dispatchVoiceResultToWeb(primary: String, results: List<String>, error: String = "") {
        runOnUiThread {
            if (isActivityDestroyed.get() || isFinishing || isDestroyed || !::webView.isInitialized) {
                return@runOnUiThread
            }
            val arr = JSONArray()
            results.forEach { if (it.isNotBlank()) arr.put(it.trim()) }
            val payload = JSONObject().apply {
                put("text", primary)
                put("results", arr)
                if (error.isNotBlank()) put("error", error)
            }.toString()
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('storm:android-voice-result', { detail: $payload }));",
                null
            )
        }
    }

    private fun dispatchVoicePartialToWeb(partialText: String) {
        if (partialText.isBlank()) return
        runOnUiThread {
            if (isActivityDestroyed.get() || isFinishing || isDestroyed || !::webView.isInitialized) {
                return@runOnUiThread
            }
            val q = JSONObject.quote(partialText.trim())
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('storm:android-voice-partial', { detail: { text: $q } }));",
                null
            )
        }
    }

    private fun destroyInAppSpeechRecognizer() {
        try {
            inAppSpeechRecognizer?.stopListening()
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
        try {
            inAppSpeechRecognizer?.cancel()
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
        try {
            inAppSpeechRecognizer?.destroy()
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
        inAppSpeechRecognizer = null
    }

    private fun startInAppSpeechRecognizer(): Boolean {
        if (isActivityDestroyed.get() || isFinishing || isDestroyed) return false
        return runOnUiSync {
            try {
                if (!SpeechRecognizer.isRecognitionAvailable(this@MainActivity)) {
                    return@runOnUiSync false
                }
                if (ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
                    pendingNativeSpeechRecognizer = true
                    micPermissionLauncher.launch(Manifest.permission.RECORD_AUDIO)
                    return@runOnUiSync true
                }
                destroyInAppSpeechRecognizer()
                val sr = SpeechRecognizer.createSpeechRecognizer(this@MainActivity)
                inAppSpeechRecognizer = sr
                sr.setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(params: Bundle?) {}
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(rmsdB: Float) {}
                    override fun onBufferReceived(buffer: ByteArray?) {}
                    override fun onEndOfSpeech() {}
                    override fun onEvent(eventType: Int, params: Bundle?) {}
                    override fun onPartialResults(partialResults: Bundle?) {
                        val list = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val partial = list?.firstOrNull()?.trim().orEmpty()
                        if (partial.isNotEmpty()) dispatchVoicePartialToWeb(partial)
                    }
                    override fun onError(error: Int) {
                        val code = when (error) {
                            SpeechRecognizer.ERROR_NO_MATCH -> "no_match"
                            SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "cancelled"
                            SpeechRecognizer.ERROR_AUDIO -> "audio_error"
                            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "mic_permission_denied"
                            SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "network_error"
                            else -> "cancelled"
                        }
                        destroyInAppSpeechRecognizer()
                        dispatchVoiceResultToWeb("", emptyList(), code)
                    }
                    override fun onResults(results: Bundle?) {
                        val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                            ?.mapNotNull { it?.trim()?.takeIf { s -> s.isNotEmpty() } }
                            .orEmpty()
                        destroyInAppSpeechRecognizer()
                        if (matches.isNotEmpty()) {
                            dispatchVoiceResultToWeb(matches.first(), matches)
                        } else {
                            dispatchVoiceResultToWeb("", emptyList(), "cancelled")
                        }
                    }
                })
                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag())
                    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
                    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                }
                sr.startListening(intent)
                true
            } catch (_: Throwable) {
                destroyInAppSpeechRecognizer()
                false
            }
        }
    }

    private val voiceSearchLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (isActivityDestroyed.get() || isFinishing || isDestroyed) return@registerForActivityResult
        if (result.resultCode == RESULT_OK && result.data != null) {
            val matches = result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
                ?.mapNotNull { it?.trim()?.takeIf { s -> s.isNotEmpty() } }
                .orEmpty()
            if (matches.isNotEmpty()) {
                dispatchVoiceResultToWeb(matches.first(), matches)
            } else {
                dispatchVoiceResultToWeb("", emptyList(), "cancelled")
            }
        } else {
            dispatchVoiceResultToWeb("", emptyList(), "cancelled")
        }
    }

    private lateinit var webView: WebView
    private lateinit var customViewContainer: FrameLayout
    private lateinit var rootLayout: FrameLayout
    private var splashOverlay: FrameLayout? = null
    private val splashDismissed = AtomicBoolean(false)
    private val splashTimeoutRunnable = Runnable { dismissSplashOverlay() }
    private var customView: View? = null
    private var customViewCallback: WebChromeClient.CustomViewCallback? = null

    private val primaryUrl = "https://stormmultimedia.ru/"
    private val localLanUrl = "http://192.168.1.154:3900/"
    private val liftPrimaryIp = "89.42.231.205"
    @Volatile private var isRemoteServerOnline: Boolean = false
    @Volatile private var useBundledFrontend: Boolean = true
    @Volatile private var activeServerBaseUrl: String = "https://stormmultimedia.ru"
    @Volatile private var lastKnownWebViewUrl: String? = null
    private val initialProbeDone = AtomicBoolean(false)
    private val initialProbeLatch = CountDownLatch(1)
    private val isActivityDestroyed = AtomicBoolean(false)
    private val activeProbeThreads = Collections.synchronizedList(mutableListOf<Thread>())
    private val mainHandler = Handler(Looper.getMainLooper())
    private var defaultDisplayModeId: Int = 0
    private var mediaSession: MediaSession? = null
    @Volatile private var activeStorageRootDir: File? = null
    private val posterCacheLock = Any()
    private val posterDiskWriteCount = AtomicInteger(0)
    private val posterBudgetCheckRunning = AtomicBoolean(false)
    @Volatile private var webViewTimersPaused = false
    private var audioDeviceCallback: AudioDeviceCallback? = null
    @Volatile private var cachedAudioCapabilitiesJson: String? = null
    private val audioCapsLock = Any()
    private val bgIoExecutor = Executors.newSingleThreadExecutor { runnable ->
        Thread(runnable, "StormBgIo").apply {
            isDaemon = true
            priority = Thread.MIN_PRIORITY + 1
        }
    }
    private val renderProcessCrashCount = AtomicInteger(0)
    @Volatile private var lastRenderCrashTimeMs: Long = 0L

    private val totalRamBytes: Long by lazy {
        try {
            val am = getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
            val memInfo = ActivityManager.MemoryInfo()
            am?.getMemoryInfo(memInfo)
            memInfo.totalMem
        } catch (_: Throwable) {
            0L
        }
    }

    private val isKickpiOrAmlogicLowRam: Boolean by lazy {
        val socModel = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Build.SOC_MODEL ?: ""
        } else {
            ""
        }
        val hwSignature = listOf(
            Build.MODEL ?: "",
            Build.BOARD ?: "",
            Build.HARDWARE ?: "",
            Build.DEVICE ?: "",
            Build.PRODUCT ?: "",
            socModel
        ).joinToString(" ").lowercase(Locale.ROOT)
        val isExplicitKickpi = hwSignature.contains("kp1") ||
            hwSignature.contains("kickpi") ||
            hwSignature.contains("s905y4")
        val isAmlogicS4Sc2 = hwSignature.contains("amlogic") ||
            Regex("\\bsc2\\b|\\bs4\\b").containsMatchIn(hwSignature)
        isExplicitKickpi || (isAmlogicS4Sc2 && totalRamBytes in 1L..LOW_RAM_THRESHOLD_BYTES)
    }

    private val isLowRamDevice: Boolean by lazy {
        val am = getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
        val memInfo = ActivityManager.MemoryInfo()
        try {
            am?.getMemoryInfo(memInfo)
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
        (am?.isLowRamDevice == true) ||
            (memInfo.totalMem in 1L..LOW_RAM_THRESHOLD_BYTES) ||
            isKickpiOrAmlogicLowRam
    }

    private val is32BitOnly: Boolean by lazy {
        Build.SUPPORTED_64_BIT_ABIS.isEmpty()
    }

    private val is64BitDevice: Boolean by lazy {
        Build.SUPPORTED_64_BIT_ABIS.isNotEmpty()
    }

    private val primaryAbi: String by lazy {
        Build.SUPPORTED_ABIS.firstOrNull().orEmpty()
    }

    private val hasTouchscreen: Boolean by lazy {
        packageManager.hasSystemFeature(PackageManager.FEATURE_TOUCHSCREEN)
    }

    private val hasTelephony: Boolean by lazy {
        packageManager.hasSystemFeature(PackageManager.FEATURE_TELEPHONY)
    }

    private val hasGamepadHardware: Boolean by lazy {
        try {
            packageManager.hasSystemFeature(PackageManager.FEATURE_GAMEPAD) ||
                InputDevice.getDeviceIds().any { id ->
                    val src = InputDevice.getDevice(id)?.sources ?: 0
                    (src and InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD ||
                        (src and InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK
                }
        } catch (_: Throwable) {
            false
        }
    }

    private val hasMicrophoneHardware: Boolean by lazy {
        try {
            packageManager.hasSystemFeature(PackageManager.FEATURE_MICROPHONE)
        } catch (_: Throwable) {
            false
        }
    }

    private val cpuCores: Int by lazy {
        try {
            Runtime.getRuntime().availableProcessors().coerceAtLeast(1)
        } catch (_: Throwable) {
            1
        }
    }

    private val perfTier: String by lazy {
        when {
            is32BitOnly || isLowRamDevice || Build.VERSION.SDK_INT <= Build.VERSION_CODES.P || (totalRamBytes in 1L..3_300_000_000L && cpuCores <= 4) -> "low"
            totalRamBytes in 1L..5_200_000_000L || cpuCores <= 4 -> "mid"
            else -> "high"
        }
    }

    private val effectivePosterDiskCacheMaxBytes: Long
        get() = when {
            is32BitOnly -> 12L * 1024L * 1024L
            isLowRamDevice -> POSTER_DISK_CACHE_LOW_RAM_MAX_BYTES
            else -> POSTER_DISK_CACHE_MAX_BYTES
        }

    private val cachedVideoCapabilitiesJson: String by lazy {
        buildVideoCapabilitiesJson().toString()
    }

    private val posterDiskCacheDir: File by lazy {
        File(cacheDir, POSTER_DISK_CACHE_DIR).apply {
            if (!exists()) mkdirs()
        }
    }

    private val posterMemoryCache: LruCache<String, ByteArray> by lazy {
        val budgetBytes = when {
            is32BitOnly -> 2 * 1024 * 1024
            isLowRamDevice -> 3 * 1024 * 1024
            perfTier == "high" -> 12 * 1024 * 1024
            else -> 8 * 1024 * 1024
        }
        object : LruCache<String, ByteArray>(budgetBytes) {
            override fun sizeOf(key: String, value: ByteArray): Int = value.size
        }
    }

    private val isTvDevice: Boolean by lazy {
        val uiModeManager = getSystemService(Context.UI_MODE_SERVICE) as? UiModeManager
        if (uiModeManager?.currentModeType == Configuration.UI_MODE_TYPE_TELEVISION) {
            return@lazy true
        }
        val pm = packageManager
        if (pm.hasSystemFeature(PackageManager.FEATURE_LEANBACK) ||
            pm.hasSystemFeature("android.hardware.type.television") ||
            !hasTouchscreen
        ) {
            return@lazy true
        }
        if (!hasTelephony) {
            val socModel = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                Build.SOC_MODEL ?: ""
            } else {
                ""
            }
            val sig = listOf(
                Build.MODEL ?: "",
                Build.BOARD ?: "",
                Build.HARDWARE ?: "",
                Build.DEVICE ?: "",
                Build.PRODUCT ?: "",
                socModel
            ).joinToString(" ").lowercase(Locale.ROOT)
            val aospTvBoxRegex = Regex("\\b(x96|h96|tx3|tx6|tx9|tanix|t95|mxq|ugoos|beelink|mecool|homatics|tox|vontar|sberbox|yandex|mibox|kickpi|kp1|s905|s905x|s905w|s905y|s912|s922|rk3229|rk3318|rk3328|rk3528|rk3566|rk3588|h313|h616|h618|amlogic)\\b")
            if (aospTvBoxRegex.containsMatchIn(sig)) {
                return@lazy true
            }
        }
        false
    }

    private fun getInstalledApkVersion(): String {
        return try {
            packageManager.getPackageInfo(packageName, 0).versionName?.takeIf { it.isNotBlank() } ?: "2.0.0"
        } catch (_: Throwable) {
            "2.0.0"
        }
    }

    private fun compareSemver(a: String, b: String): Int {
        fun parseParts(raw: String): List<Int> {
            val cleaned = raw.trim()
                .removePrefix("v")
                .removePrefix("V")
                .substringBefore('-')
                .substringBefore('+')
            if (cleaned.isBlank()) return listOf(0, 0, 0)
            return cleaned.split('.').map { it.trim().toIntOrNull() ?: 0 }
        }
        val pa = parseParts(a)
        val pb = parseParts(b)
        val maxLen = max(max(pa.size, pb.size), 3)
        for (i in 0 until maxLen) {
            val va = pa.getOrElse(i) { 0 }
            val vb = pb.getOrElse(i) { 0 }
            if (va != vb) return va.compareTo(vb)
        }
        return 0
    }

    private fun isStormPrimaryHost(host: String?): Boolean {
        val normalized = host?.trim()?.lowercase(Locale.ROOT) ?: return false
        return normalized == "stormmultimedia.ru" || normalized == "www.stormmultimedia.ru"
    }

    private fun isStormDomainHost(host: String?): Boolean {
        val normalized = host?.trim()?.lowercase(Locale.ROOT) ?: return false
        return normalized == "stormmultimedia.ru" || normalized.endsWith(".stormmultimedia.ru")
    }

    private fun isLoopbackHost(host: String?): Boolean {
        val normalized = host?.trim()?.lowercase(Locale.ROOT)?.trim('[', ']') ?: return false
        return normalized == "localhost" || normalized == "127.0.0.1" || normalized == "::1"
    }

    private fun extractNormalizedHost(rawUrl: String?): String? {
        if (rawUrl.isNullOrBlank()) return null
        return try {
            Uri.parse(rawUrl.trim()).host?.trim()?.lowercase(Locale.ROOT)?.trim('[', ']')?.takeIf { it.isNotBlank() }
        } catch (_: Throwable) {
            null
        }
    }

    private fun isConfiguredLanHost(host: String?): Boolean {
        val normalized = host?.trim()?.lowercase(Locale.ROOT)?.trim('[', ']') ?: return false
        if (normalized.isBlank()) return false
        val allowedHosts = mutableSetOf<String>()
        extractNormalizedHost(localLanUrl)?.let { allowedHosts.add(it) }
        extractNormalizedHost(getSavedCustomLanUrl())?.let { allowedHosts.add(it) }
        extractNormalizedHost(activeServerBaseUrl)?.let { activeHost ->
            if (isLanOrLoopbackHost(activeHost)) {
                allowedHosts.add(activeHost)
            }
        }
        return normalized in allowedHosts
    }

    private fun isPrivateOrRestrictedAddress(addr: InetAddress): Boolean {
        if (addr.isAnyLocalAddress ||
            addr.isLoopbackAddress ||
            addr.isLinkLocalAddress ||
            addr.isSiteLocalAddress ||
            addr.isMulticastAddress
        ) {
            return true
        }
        val bytes = addr.address
        if (addr is Inet4Address && bytes.size == 4) {
            val b0 = bytes[0].toInt() and 0xFF
            val b1 = bytes[1].toInt() and 0xFF
            if (b0 == 0 || b0 == 10 || b0 == 127 || b0 >= 224) return true
            if (b0 == 169 && b1 == 254) return true
            if (b0 == 172 && b1 in 16..31) return true
            if (b0 == 192 && b1 == 168) return true
            if (b0 == 100 && b1 in 64..127) return true
        } else if (addr is Inet6Address && bytes.size == 16) {
            val b0 = bytes[0].toInt() and 0xFF
            val b1 = bytes[1].toInt() and 0xFF
            if ((b0 and 0xFE) == 0xFC) return true
            if (b0 == 0xFE && (b1 and 0xC0) == 0x80) return true
            val isIpv4Mapped = (0 until 10).all { bytes[it].toInt() == 0 } &&
                (bytes[10].toInt() and 0xFF) == 0xFF &&
                (bytes[11].toInt() and 0xFF) == 0xFF
            if (isIpv4Mapped) {
                val v4b0 = bytes[12].toInt() and 0xFF
                val v4b1 = bytes[13].toInt() and 0xFF
                if (v4b0 == 0 || v4b0 == 10 || v4b0 == 127 || v4b0 >= 224) return true
                if (v4b0 == 169 && v4b1 == 254) return true
                if (v4b0 == 172 && v4b1 in 16..31) return true
                if (v4b0 == 192 && v4b1 == 168) return true
                if (v4b0 == 100 && v4b1 in 64..127) return true
            }
        }
        return false
    }

    private fun isSafeExternalHttpUrl(rawUrl: String?, allowConfiguredLan: Boolean = false): Boolean {
        val trimmed = rawUrl?.trim() ?: return false
        if (trimmed.isEmpty() || trimmed.length > 4096) return false
        if (trimmed.any { it.code < 0x20 || it.code == 0x7F }) return false
        val parsed = try { URL(trimmed) } catch (_: Throwable) { return false }
        val protocol = parsed.protocol?.lowercase(Locale.ROOT) ?: return false
        if (protocol != "http" && protocol != "https") return false
        val host = parsed.host?.trim()?.lowercase(Locale.ROOT)?.trim('[', ']') ?: return false
        if (host.isEmpty()) return false

        if (allowConfiguredLan && isConfiguredLanHost(host)) {
            return true
        }

        if (host == "localhost" ||
            host.endsWith(".localhost") ||
            host.endsWith(".local") ||
            host == "ip6-localhost" ||
            host == "ip6-loopback" ||
            host == "metadata" ||
            host == "metadata.google.internal"
        ) {
            return false
        }

        if (host.contains(':')) {
            val ipv6 = host.substringBefore('%')
            if (ipv6 == "::1" || ipv6 == "::" ||
                ipv6.startsWith("fc") || ipv6.startsWith("fd") ||
                ipv6.startsWith("fe8") || ipv6.startsWith("fe9") ||
                ipv6.startsWith("fea") || ipv6.startsWith("feb") ||
                ipv6.startsWith("ff")
            ) {
                return false
            }
            return try {
                val addr = InetAddress.getByName(ipv6)
                !isPrivateOrRestrictedAddress(addr)
            } catch (_: Throwable) {
                false
            }
        }

        val looksNumericIp = host.all { it.isDigit() || it == '.' } ||
            host.startsWith("0x") ||
            host.split('.').all { seg ->
                seg.isNotEmpty() && (
                    seg.all { it.isDigit() } ||
                        (seg.startsWith("0x") && seg.length > 2 && seg.substring(2).all { it.isDigit() || it in 'a'..'f' })
                    )
            }
        if (looksNumericIp) {
            val parts = host.split('.')
            if (parts.size != 4) return false
            val octets = parts.map { seg ->
                if (seg.length > 1 && seg.startsWith("0")) return false
                seg.toIntOrNull() ?: return false
            }
            if (octets.any { it !in 0..255 }) return false
            val b0 = octets[0]
            val b1 = octets[1]
            if (b0 == 0 || b0 == 10 || b0 == 127 || b0 >= 224) return false
            if (b0 == 169 && b1 == 254) return false
            if (b0 == 172 && b1 in 16..31) return false
            if (b0 == 192 && b1 == 168) return false
            if (b0 == 100 && b1 in 64..127) return false
            return true
        }

        return true
    }

    private fun isResolvedHostSafe(host: String, allowConfiguredLan: Boolean): Boolean {
        val normalized = host.trim().lowercase(Locale.ROOT).trim('[', ']')
        if (allowConfiguredLan && isConfiguredLanHost(normalized)) return true
        return try {
            val addrs = InetAddress.getAllByName(normalized)
            addrs.isNotEmpty() && addrs.none { isPrivateOrRestrictedAddress(it) }
        } catch (_: Throwable) {
            false
        }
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
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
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
        isLoopbackHost(hostname) || isConfiguredLanHost(hostname)
    }

    private fun probeServerHealthVersion(targetUrl: String, timeoutMs: Int): Pair<Boolean, String?> {
        if (isActivityDestroyed.get()) return Pair(false, null)
        var conn: HttpURLConnection? = null
        return try {
            val url = URL(targetUrl)
            conn = (url.openConnection() as HttpURLConnection).apply {
                connectTimeout = timeoutMs
                readTimeout = timeoutMs
                requestMethod = "GET"
                instanceFollowRedirects = true
                setRequestProperty("Accept", "application/json")
                if (this is HttpsURLConnection &&
                    (isLoopbackHost(url.host) || isConfiguredLanHost(url.host)) &&
                    permissiveSslSocketFactory != null
                ) {
                    sslSocketFactory = permissiveSslSocketFactory
                    hostnameVerifier = lanHostnameVerifier
                }
            }
            conn.connect()
            val code = conn.responseCode
            if (code !in 200..399) {
                return Pair(false, null)
            }
            val bodyBytes = try {
                conn.inputStream.use { readStreamBounded(it, 16_384) }
            } catch (_: Throwable) {
                null
            }
            val version = if (bodyBytes != null && bodyBytes.isNotEmpty()) {
                try {
                    val json = JSONObject(String(bodyBytes, Charsets.UTF_8))
                    json.optString("version", "")
                        .ifBlank { json.optString("appVersion", "") }
                        .ifBlank { json.optString("serverVersion", "") }
                        .trim()
                        .ifBlank { null }
                } catch (_: Throwable) {
                    null
                }
            } else {
                null
            }
            Pair(true, version)
        } catch (_: Throwable) {
            Pair(false, null)
        } finally {
            try { conn?.disconnect() } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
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

        if (isTvDevice) {
            requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
        }

        window.statusBarColor = Color.parseColor("#0a091c")
        window.navigationBarColor = Color.parseColor("#0a091c")
        WindowCompat.setDecorFitsSystemWindows(window, false)
        captureDefaultDisplayMode()

        rootLayout = FrameLayout(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(Color.parseColor("#0a091c"))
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
            setBackgroundColor(Color.parseColor("#0a091c"))
        }

        splashOverlay = createSplashOverlay()

        rootLayout.addView(webView)
        splashOverlay?.let { rootLayout.addView(it) }
        rootLayout.addView(customViewContainer)
        setContentView(rootLayout)
        mainHandler.postDelayed(splashTimeoutRunnable, 3500L)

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
        setupMediaSession()
        registerAudioDeviceChangeListener()
        ensureStormRootStorageAndPermissions()

        loadAppContent()
    }

    private fun createSplashOverlay(): FrameLayout {
        val density = resources.displayMetrics.density
        fun dp(value: Int): Int = (value * density).roundToInt()

        val overlay = FrameLayout(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
            setBackgroundColor(Color.parseColor("#0a091c"))
            isClickable = true
            isFocusable = false
        }

        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            layoutParams = FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
            )
            setPadding(dp(24), dp(24), dp(24), dp(24))
        }

        val titleView = TextView(this).apply {
            text = "STORM MULTIMEDIA"
            setTextColor(Color.WHITE)
            textSize = if (isTvDevice) 28f else 22f
            typeface = Typeface.create("sans-serif", Typeface.BOLD)
            letterSpacing = 0.10f
            gravity = Gravity.CENTER
        }

        val subtitleView = TextView(this).apply {
            text = if (isTvDevice) "4K ULTRA HD - ANDROID TV" else "4K ULTRA HD - Загрузка..."
            setTextColor(Color.parseColor("#c4b5fd"))
            textSize = if (isTvDevice) 14f else 12f
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            letterSpacing = 0.08f
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(8)
            }
        }

        val spinner = ProgressBar(this, null, android.R.attr.progressBarStyle).apply {
            isIndeterminate = true
            indeterminateTintList = ColorStateList.valueOf(Color.parseColor("#8b5cf6"))
            layoutParams = LinearLayout.LayoutParams(dp(34), dp(34)).apply {
                topMargin = dp(20)
            }
        }

        column.addView(titleView)
        column.addView(subtitleView)
        column.addView(spinner)
        overlay.addView(column)
        return overlay
    }

    private fun dismissSplashOverlay() {
        if (!splashDismissed.compareAndSet(false, true)) return
        mainHandler.removeCallbacks(splashTimeoutRunnable)
        runOnUiThread {
            val overlay = splashOverlay ?: return@runOnUiThread
            if (isActivityDestroyed.get() || isFinishing || isDestroyed) {
                try {
                    if (::rootLayout.isInitialized) rootLayout.removeView(overlay)
                } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                splashOverlay = null
                return@runOnUiThread
            }
            overlay.animate()
                .alpha(0f)
                .setDuration(220L)
                .withEndAction {
                    try {
                        if (::rootLayout.isInitialized) rootLayout.removeView(overlay)
                    } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                    splashOverlay = null
                }
                .start()
        }
    }

    private fun loadBundledIndexHtml(baseUrl: String = primaryUrl) {
        if (isActivityDestroyed.get() || isFinishing || isDestroyed || !::webView.isInitialized) return
        val normalizedBase = "${baseUrl.trimEnd('/')}/"
        try {
            val html = assets.open("index.html").bufferedReader().use { it.readText() }
            lastKnownWebViewUrl = normalizedBase
            webView.loadDataWithBaseURL(
                normalizedBase,
                html,
                "text/html",
                "UTF-8",
                normalizedBase
            )
        } catch (_: Exception) {
            lastKnownWebViewUrl = normalizedBase
            webView.loadUrl(normalizedBase)
        }
    }

    private fun hasActiveNetworkConnection(): Boolean {
        return try {
            val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return true
            val activeNet = cm.activeNetwork ?: return false
            val caps = cm.getNetworkCapabilities(activeNet) ?: return false
            caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) ||
                caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ||
                caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) ||
                caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)
        } catch (_: Throwable) {
            true
        }
    }

    private fun getActiveDisplay(): Display? {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                display
            } else {
                @Suppress("DEPRECATION")
                windowManager?.defaultDisplay
            }
        } catch (_: Throwable) {
            null
        }
    }

    private fun captureDefaultDisplayMode() {
        try {
            val mode = getActiveDisplay()?.mode
            if (defaultDisplayModeId == 0 && mode != null) {
                defaultDisplayModeId = mode.modeId
            }
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
    }

    private fun ensureStormRootStorageAndPermissions() {
        try {
            captureDefaultDisplayMode()
            // Move storage probing (getExternalFilesDirs, usableSpace, mkdirs) and codec cache warm-up off the onCreate UI thread
            bgIoExecutor.execute {
                if (isActivityDestroyed.get()) return@execute
                initStormMultimediaRootDirectory()
                if (!isActivityDestroyed.get()) {
                    try { cachedVideoCapabilitiesJson } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                    try { getCachedAudioCapabilitiesJson() } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                }
            }
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
    }

    private fun resolvePreferredStorageRoot(): File {
        try {
            val externalDirs = getExternalFilesDirs(null)?.filterNotNull().orEmpty()
            val mountedDirs = externalDirs.filter { dir ->
                try {
                    Environment.getExternalStorageState(dir) == Environment.MEDIA_MOUNTED
                } catch (_: Throwable) {
                    false
                }
            }
            // Prefer mounted removable microSD volume when available with sufficient free space
            val removableSd = mountedDirs.drop(1).firstOrNull { dir ->
                try {
                    Environment.isExternalStorageRemovable(dir) && dir.usableSpace >= MICROSD_MIN_FREE_BYTES
                } catch (_: Throwable) {
                    dir.usableSpace >= MICROSD_MIN_FREE_BYTES
                }
            }
            if (removableSd != null) return removableSd
            val primaryExt = mountedDirs.firstOrNull()
            if (primaryExt != null) return primaryExt
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
        return try {
            filesDir
        } catch (_: Throwable) {
            cacheDir
        }
    }

    private fun initStormMultimediaRootDirectory() {
        try {
            val rootDir = resolvePreferredStorageRoot()
            activeStorageRootDir = rootDir
            if (!rootDir.exists()) rootDir.mkdirs()
            listOf("settings", "cache", "downloads", "offline", "subtitles", "logs", "updates").forEach { sub ->
                File(rootDir, sub).mkdirs()
            }
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
    }

    private fun getSavedCustomLanUrl(): String {
        return try {
            val prefs = getSharedPreferences(NETWORK_PREFS_NAME, MODE_PRIVATE)
            prefs.getString(KEY_CUSTOM_LAN_URL, "")?.trim().orEmpty()
        } catch (_: Throwable) {
            ""
        }
    }

    private fun saveCustomLanUrl(rawUrl: String): Boolean {
        val trimmed = rawUrl.trim()
        val prefs = getSharedPreferences(NETWORK_PREFS_NAME, MODE_PRIVATE)
        if (trimmed.isEmpty()) {
            prefs.edit().remove(KEY_CUSTOM_LAN_URL).apply()
            return true
        }
        val parsed = try { Uri.parse(trimmed) } catch (_: Throwable) { return false }
        val scheme = parsed.scheme?.lowercase(Locale.ROOT) ?: return false
        if (scheme != "http" && scheme != "https") return false
        val host = parsed.host ?: return false
        if (!isLanOrLoopbackHost(host)) return false
        val normalized = "${trimmed.trimEnd('/')}/"
        prefs.edit().putString(KEY_CUSTOM_LAN_URL, normalized).apply()
        return true
    }

    private fun isOnLocalWifiOrEthernet(): Boolean {
        return try {
            val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return false
            val activeNet = cm.activeNetwork ?: return false
            val caps = cm.getNetworkCapabilities(activeNet) ?: return false
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) ||
                caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)
        } catch (_: Throwable) {
            false
        }
    }

    private fun loadAppContent() {
        if (isActivityDestroyed.get()) return
        val apkVersion = getInstalledApkVersion()

        // Instant local-first boot: paint bundled APK index.html immediately (<500ms) while probing WAN + LAN in background
        useBundledFrontend = true
        activeServerBaseUrl = "https://stormmultimedia.ru"
        runOnUiThread {
            loadBundledIndexHtml(primaryUrl)
        }

        val loaderThread = Thread {
            try {
                if (isActivityDestroyed.get()) return@Thread
                if (!hasActiveNetworkConnection()) {
                    isRemoteServerOnline = false
                    useBundledFrontend = true
                    activeServerBaseUrl = "https://stormmultimedia.ru"
                    return@Thread
                }

                val customLanUrl = getSavedCustomLanUrl()
                val hasCustomLan = customLanUrl.isNotBlank()
                val onLocalNet = isOnLocalWifiOrEthernet()
                val shouldProbeLan = hasCustomLan || onLocalNet
                val lanCandidateUrl = if (hasCustomLan) customLanUrl else localLanUrl
                val lanBase = lanCandidateUrl.trimEnd('/')

                val wanOk = AtomicBoolean(false)
                val lanOk = AtomicBoolean(false)
                val wanVersion = AtomicReference<String?>(null)
                val lanVersion = AtomicReference<String?>(null)
                val lanDone = AtomicBoolean(!shouldProbeLan)
                val firstSuccessLatch = CountDownLatch(1)
                val lanDoneLatch = CountDownLatch(if (shouldProbeLan) 1 else 0)
                val remainingPrimary = AtomicInteger(if (shouldProbeLan) 2 else 1)
                val startMs = System.currentTimeMillis()

                val tWan = Thread {
                    try {
                        val (ok, ver) = probeServerHealthVersion("https://stormmultimedia.ru/api/health", 2200)
                        wanVersion.set(ver)
                        wanOk.set(ok)
                        if (ok) firstSuccessLatch.countDown()
                    } finally {
                        if (remainingPrimary.decrementAndGet() == 0) {
                            firstSuccessLatch.countDown()
                        }
                    }
                }.apply { isDaemon = true }
                activeProbeThreads.add(tWan)
                tWan.start()

                if (shouldProbeLan) {
                    val lanTimeoutMs = if (hasCustomLan) 900 else LAN_PROBE_FAST_WINDOW_MS.toInt()
                    val tLan = Thread {
                        try {
                            val (ok, ver) = probeServerHealthVersion("$lanBase/api/health", lanTimeoutMs)
                            lanVersion.set(ver)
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
                    activeProbeThreads.add(tLan)
                    tLan.start()
                }

                try {
                    firstSuccessLatch.await(2250, TimeUnit.MILLISECONDS)
                } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                if (isActivityDestroyed.get()) return@Thread

                // Only wait up to 240ms for a user-configured LAN URL so WAN is never stalled
                if (hasCustomLan && !lanOk.get() && !lanDone.get()) {
                    val lanGraceRemaining = LAN_PROBE_FAST_WINDOW_MS - (System.currentTimeMillis() - startMs)
                    if (lanGraceRemaining > 0L) {
                        try {
                            lanDoneLatch.await(lanGraceRemaining, TimeUnit.MILLISECONDS)
                        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                    }
                }
                if (isActivityDestroyed.get()) return@Thread

                if (lanOk.get() && (hasCustomLan || !wanOk.get())) {
                    val lanVer = lanVersion.get()
                    val lanVersionAtLeastApk = lanVer != null && compareSemver(lanVer, apkVersion) >= 0
                    isRemoteServerOnline = true
                    activeServerBaseUrl = lanBase
                    if (lanVersionAtLeastApk) {
                        useBundledFrontend = false
                        runOnUiThread {
                            if (isActivityDestroyed.get() || isFinishing || isDestroyed || !::webView.isInitialized) return@runOnUiThread
                            lastKnownWebViewUrl = lanCandidateUrl
                            webView.loadUrl(lanCandidateUrl)
                        }
                    } else {
                        // Keep bundled APK static assets (newer version) while routing API calls to LAN
                        useBundledFrontend = true
                        runOnUiThread {
                            loadBundledIndexHtml(lanCandidateUrl)
                        }
                    }
                    return@Thread
                }

                if (wanOk.get()) {
                    val wanVer = wanVersion.get()
                    isRemoteServerOnline = true
                    activeServerBaseUrl = "https://stormmultimedia.ru"
                    if (wanVer != null && compareSemver(wanVer, apkVersion) > 0) {
                        // Remote WAN is strictly newer than bundled APK -> load live remote frontend
                        useBundledFrontend = false
                        runOnUiThread {
                            if (isActivityDestroyed.get() || isFinishing || isDestroyed || !::webView.isInitialized) return@runOnUiThread
                            lastKnownWebViewUrl = primaryUrl
                            webView.loadUrl(primaryUrl)
                        }
                    } else {
                        // Remote WAN matches APK (no jarring reload needed) or is older (prevent downgrade)
                        useBundledFrontend = true
                    }
                    return@Thread
                }

                if (lanOk.get()) {
                    val lanVer = lanVersion.get()
                    val lanVersionAtLeastApk = lanVer != null && compareSemver(lanVer, apkVersion) >= 0
                    isRemoteServerOnline = true
                    activeServerBaseUrl = lanBase
                    if (lanVersionAtLeastApk) {
                        useBundledFrontend = false
                        runOnUiThread {
                            if (isActivityDestroyed.get() || isFinishing || isDestroyed || !::webView.isInitialized) return@runOnUiThread
                            lastKnownWebViewUrl = lanCandidateUrl
                            webView.loadUrl(lanCandidateUrl)
                        }
                    } else {
                        useBundledFrontend = true
                        runOnUiThread {
                            loadBundledIndexHtml(lanCandidateUrl)
                        }
                    }
                    return@Thread
                }

                isRemoteServerOnline = false
                useBundledFrontend = true
                activeServerBaseUrl = "https://stormmultimedia.ru"
            } finally {
                initialProbeDone.set(true)
                initialProbeLatch.countDown()
            }
        }.apply { isDaemon = true }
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
        // Avoid redundant FBO RAM allocation (LAYER_TYPE_HARDWARE) on 2 GB DDR4 / 32-bit devices
        webView.setLayerType(View.LAYER_TYPE_NONE, null)
        webView.overScrollMode = View.OVER_SCROLL_NEVER
        webView.scrollBarStyle = View.SCROLLBARS_INSIDE_OVERLAY
        if ((is32BitOnly || isLowRamDevice || isTvDevice) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                settings.offscreenPreRaster = false
            } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                webView.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true)
            } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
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
        val pkgVersion = getInstalledApkVersion()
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
        val tvUaSuffix = if (isTvDevice) " AndroidTV" else ""
        settings.userAgentString = "${settings.userAgentString} StormMultimediaApp/$pkgVersion$tvUaSuffix"
        try {
            val prefs = getSharedPreferences("storm_webview_prefs", MODE_PRIVATE)
            if (prefs.getString("last_version", "") != cacheVersionKey) {
                // RAM-only trim on update; query-string asset versioning already busts JS/CSS cleanly
                webView.clearCache(false)
                prefs.edit().putString("last_version", cacheVersionKey).apply()
            }
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }

        webView.isFocusable = true
        webView.isFocusableInTouchMode = true
        webView.requestFocusFromTouch()

        try {
            val cookieManager = android.webkit.CookieManager.getInstance()
            cookieManager.setAcceptCookie(true)
            cookieManager.setAcceptThirdPartyCookies(webView, true)
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }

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
            val encoding = if (mimeType.startsWith("text/") ||
                mimeType.contains("javascript") ||
                mimeType.contains("json") ||
                mimeType.contains("svg")
            ) "UTF-8" else null
            val path = if (assetPath.startsWith("/")) assetPath else "/$assetPath"
            val isImmutableStatic = path.startsWith("/js/") ||
                path.startsWith("/styles/") ||
                path.startsWith("/vendor/") ||
                path.startsWith("/assets/")
            val cacheControl = if (isImmutableStatic) {
                "public, max-age=31536000, immutable"
            } else {
                "no-cache"
            }
            WebResourceResponse(
                mimeType,
                encoding,
                200,
                "OK",
                corsHeaders(mimeType, cacheControl),
                stream
            )
        } catch (_: Exception) {
            null
        }
    }

    private fun readStreamBounded(input: InputStream, maxBytes: Int = MAX_IMAGE_DOWNLOAD_BYTES): ByteArray? {
        val out = ByteArrayOutputStream(minOf(maxBytes, 65536))
        val buffer = ByteArray(16384)
        var total = 0
        while (true) {
            val count = input.read(buffer)
            if (count <= 0) break
            total += count
            if (total > maxBytes) {
                return null
            }
            out.write(buffer, 0, count)
        }
        return out.toByteArray()
    }

    private fun sha256Hex(value: String): String {
        return try {
            val digest = MessageDigest.getInstance("SHA-256").digest(value.toByteArray(Charsets.UTF_8))
            val sb = StringBuilder(digest.size * 2)
            for (b in digest) {
                sb.append(String.format(Locale.US, "%02x", b))
            }
            sb.toString()
        } catch (_: Throwable) {
            value.hashCode().toUInt().toString(16)
        }
    }

    private fun isOpaqueWebp(bytes: ByteArray): Boolean {
        if (bytes.size < 21) return false
        if (bytes[0] != 'R'.code.toByte() || bytes[1] != 'I'.code.toByte() ||
            bytes[2] != 'F'.code.toByte() || bytes[3] != 'F'.code.toByte() ||
            bytes[8] != 'W'.code.toByte() || bytes[9] != 'E'.code.toByte() ||
            bytes[10] != 'B'.code.toByte() || bytes[11] != 'P'.code.toByte()
        ) {
            return false
        }
        val c0 = bytes[12].toInt().toChar()
        val c1 = bytes[13].toInt().toChar()
        val c2 = bytes[14].toInt().toChar()
        val c3 = bytes[15].toInt().toChar()
        return when {
            c0 == 'V' && c1 == 'P' && c2 == '8' && c3 == ' ' -> true
            c0 == 'V' && c1 == 'P' && c2 == '8' && c3 == 'X' -> (bytes[20].toInt() and 0x10) == 0
            c0 == 'V' && c1 == 'P' && c2 == '8' && c3 == 'L' ->
                bytes.size >= 25 && (bytes[20].toInt() and 0xFF) == 0x2F && (bytes[24].toInt() and 0x10) == 0
            else -> false
        }
    }

    private fun downscaleToWebp(rawBytes: ByteArray, maxWidth: Int): ByteArray? {
        if (rawBytes.isEmpty()) return null
        var decoded: Bitmap? = null
        var scaled: Bitmap? = null
        return try {
            val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(rawBytes, 0, rawBytes.size, bounds)
            if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null

            var sampleSize = 1
            while (bounds.outWidth / (sampleSize * 2) >= maxWidth) {
                sampleSize *= 2
            }

            val mime = bounds.outMimeType?.lowercase(Locale.ROOT) ?: ""
            val isOpaquePoster = mime == "image/jpeg" ||
                mime == "image/jpg" ||
                (mime == "image/webp" && isOpaqueWebp(rawBytes))
            val decodeOpts = BitmapFactory.Options().apply {
                inSampleSize = sampleSize
                inPreferredConfig = if ((is32BitOnly || isLowRamDevice) && isOpaquePoster) {
                    Bitmap.Config.RGB_565
                } else {
                    Bitmap.Config.ARGB_8888
                }
            }
            decoded = BitmapFactory.decodeByteArray(rawBytes, 0, rawBytes.size, decodeOpts) ?: return null

            val targetBitmap = if (decoded.width > maxWidth && decoded.width > 0) {
                val targetHeight = max(
                    1,
                    (decoded.height.toFloat() * maxWidth.toFloat() / decoded.width.toFloat()).roundToInt()
                )
                scaled = Bitmap.createScaledBitmap(decoded, maxWidth, targetHeight, true)
                scaled
            } else {
                decoded
            }

            val format = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Bitmap.CompressFormat.WEBP_LOSSY
            } else {
                @Suppress("DEPRECATION")
                Bitmap.CompressFormat.WEBP
            }
            val out = ByteArrayOutputStream()
            if (targetBitmap.compress(format, 80, out)) {
                out.toByteArray()
            } else {
                null
            }
        } catch (_: Throwable) {
            null
        } finally {
            if (scaled != null && scaled !== decoded) {
                try { scaled.recycle() } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
            }
            if (decoded != null) {
                try { decoded.recycle() } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
            }
        }
    }

    private fun readPosterFromCache(cacheKey: String): ByteArray? {
        try {
            posterMemoryCache.get(cacheKey)?.let { cached ->
                if (cached.size > 64) return cached
            }
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }

        return try {
            val file = File(posterDiskCacheDir, "$cacheKey.webp")
            if (file.isFile && file.length() in 65L..MAX_IMAGE_DOWNLOAD_BYTES.toLong()) {
                val bytes = file.readBytes()
                try { file.setLastModified(System.currentTimeMillis()) } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                try { posterMemoryCache.put(cacheKey, bytes) } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                bytes
            } else {
                null
            }
        } catch (_: Throwable) {
            null
        }
    }

    private fun writePosterToCache(cacheKey: String, webpBytes: ByteArray) {
        if (webpBytes.size <= 64 || webpBytes.size > MAX_IMAGE_DOWNLOAD_BYTES) return
        try {
            posterMemoryCache.put(cacheKey, webpBytes)
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
        synchronized(posterCacheLock) {
            try {
                if (!posterDiskCacheDir.exists()) posterDiskCacheDir.mkdirs()
                val target = File(posterDiskCacheDir, "$cacheKey.webp")
                val tmp = File(posterDiskCacheDir, "$cacheKey.tmp")
                tmp.writeBytes(webpBytes)
                if (!tmp.renameTo(target)) {
                    target.writeBytes(webpBytes)
                    tmp.delete()
                }
                target.setLastModified(System.currentTimeMillis())
            } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
        }
        if (posterDiskWriteCount.incrementAndGet() % POSTER_DISK_BUDGET_CHECK_INTERVAL == 0) {
            schedulePosterDiskCacheBudgetCheck(effectivePosterDiskCacheMaxBytes)
        }
    }

    private fun schedulePosterDiskCacheBudgetCheck(maxBytes: Long) {
        if (isActivityDestroyed.get()) return
        if (!posterBudgetCheckRunning.compareAndSet(false, true)) return
        try {
            bgIoExecutor.execute {
                try {
                    if (!isActivityDestroyed.get()) {
                        enforcePosterDiskCacheBudget(maxBytes)
                    }
                } finally {
                    posterBudgetCheckRunning.set(false)
                }
            }
        } catch (_: Throwable) {
            posterBudgetCheckRunning.set(false)
        }
    }

    private fun enforcePosterDiskCacheBudget(maxBytes: Long) {
        synchronized(posterCacheLock) {
            try {
                val files = posterDiskCacheDir.listFiles { f -> f.isFile && f.name.endsWith(".webp") } ?: return
                var totalBytes = 0L
                for (f in files) {
                    totalBytes += f.length()
                }
                if (totalBytes <= maxBytes) return
                val targetBytes = (maxBytes * 85L) / 100L
                val sorted = files.sortedBy { it.lastModified() }
                for (f in sorted) {
                    if (totalBytes <= targetBytes) break
                    val sz = f.length()
                    if (f.delete()) {
                        totalBytes -= sz
                    }
                }
            } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
        }
    }

    private fun createCachedImageResponse(
        rawBytes: ByteArray,
        fallbackMime: String,
        cacheKey: String,
        targetWidth: Int
    ): WebResourceResponse {
        val webpBytes = downscaleToWebp(rawBytes, targetWidth)
        if (webpBytes != null && webpBytes.size > 64) {
            writePosterToCache(cacheKey, webpBytes)
            return WebResourceResponse(
                "image/webp",
                null,
                200,
                "OK",
                corsHeaders("image/webp", "public, max-age=86400"),
                ByteArrayInputStream(webpBytes)
            )
        }
        val mime = fallbackMime.substringBefore(";").ifBlank { "image/jpeg" }
        return WebResourceResponse(
            mime,
            null,
            200,
            "OK",
            corsHeaders(mime, "public, max-age=86400"),
            ByteArrayInputStream(rawBytes)
        )
    }

    private fun fetchLiftRaw(
        urlStr: String,
        hostHeader: String,
        timeoutMs: Int = 5500,
        maxBytes: Int = MAX_IMAGE_DOWNLOAD_BYTES
    ): Pair<Int, ByteArray>? {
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
            try {
                val code = conn.responseCode
                if (code in 200..299) {
                    if (conn.contentLengthLong > maxBytes.toLong()) {
                        return null
                    }
                    val bytes = conn.inputStream.use { readStreamBounded(it, maxBytes) } ?: return null
                    Pair(code, bytes)
                } else {
                    Pair(code, ByteArray(0))
                }
            } finally {
                try { conn.disconnect() } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
            }
        } catch (_: Throwable) {
            null
        }
    }

    private fun fetchHttpBytes(
        urlStr: String,
        timeoutMs: Int = 4500,
        referer: String? = null,
        maxBytes: Int = MAX_IMAGE_DOWNLOAD_BYTES
    ): Pair<String, ByteArray>? {
        return try {
            var currentUrl = urlStr.trim()
            var hops = 0
            while (hops <= 4) {
                if (!isSafeExternalHttpUrl(currentUrl, allowConfiguredLan = true)) {
                    return null
                }
                val parsed = URL(currentUrl)
                if (!isResolvedHostSafe(parsed.host, allowConfiguredLan = true)) {
                    return null
                }
                val conn = (parsed.openConnection() as HttpURLConnection).apply {
                    connectTimeout = timeoutMs
                    readTimeout = timeoutMs
                    instanceFollowRedirects = false
                    requestMethod = "GET"
                    setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")
                    if (!referer.isNullOrBlank()) {
                        setRequestProperty("Referer", referer)
                    }
                    if (this is HttpsURLConnection && isConfiguredLanHost(parsed.host) && permissiveSslSocketFactory != null) {
                        sslSocketFactory = permissiveSslSocketFactory
                        hostnameVerifier = lanHostnameVerifier
                    }
                }
                try {
                    val code = conn.responseCode
                    if (code in 300..399) {
                        val location = conn.getHeaderField("Location")?.trim() ?: return null
                        currentUrl = URL(parsed, location).toString()
                        hops++
                        continue
                    }
                    if (code in 200..299) {
                        if (conn.contentLengthLong > maxBytes.toLong()) {
                            return null
                        }
                        val ct = conn.contentType ?: "application/octet-stream"
                        val bytes = conn.inputStream.use { readStreamBounded(it, maxBytes) } ?: return null
                        return if (bytes.size > 64) Pair(ct, bytes) else null
                    }
                    return null
                } finally {
                    try { conn.disconnect() } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                }
            }
            null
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
        val maxPosterWidth = when {
            is32BitOnly -> 420
            isLowRamDevice -> 540
            else -> 960
        }
        val defaultPosterWidth = when {
            is32BitOnly -> 185
            isLowRamDevice -> 320
            else -> 420
        }
        val targetWidth = uri.getQueryParameter("w")?.toIntOrNull()?.coerceIn(120, maxPosterWidth) ?: defaultPosterWidth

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

        val cacheKey = sha256Hex("${rawUrl.ifBlank { "title:$title" }}|$targetWidth")
        readPosterFromCache(cacheKey)?.let { cachedWebp ->
            return WebResourceResponse(
                "image/webp",
                null,
                200,
                "OK",
                corsHeaders("image/webp", "public, max-age=86400"),
                ByteArrayInputStream(cachedWebp)
            )
        }

        if (rawUrl.isNotBlank()) {
            if (rawUrl.contains("img.liftw.ws") || rawUrl.contains("lateremb.ws")) {
                val liftImg = fetchLiftRaw(rawUrl, "img.liftw.ws", 3500, MAX_IMAGE_DOWNLOAD_BYTES)
                if (liftImg != null && liftImg.first in 200..299 && liftImg.second.size > 100) {
                    return createCachedImageResponse(liftImg.second, "image/jpeg", cacheKey, targetWidth)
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
                val directRes = fetchHttpBytes(directUrl, 4000, donorReferer, MAX_IMAGE_DOWNLOAD_BYTES)
                    ?: if (directUrl != rawUrl) fetchHttpBytes(rawUrl, 3500, donorReferer, MAX_IMAGE_DOWNLOAD_BYTES) else null
                if (directRes != null) {
                    return createCachedImageResponse(directRes.second, directRes.first, cacheKey, targetWidth)
                }
                val wsrvUrl = "https://wsrv.nl/?url=${URLEncoder.encode(rawUrl, "UTF-8")}&w=$targetWidth&q=80&output=webp"
                val wsrvRes = fetchHttpBytes(wsrvUrl, 3000, null, MAX_IMAGE_DOWNLOAD_BYTES)
                if (wsrvRes != null) {
                    return createCachedImageResponse(wsrvRes.second, wsrvRes.first, cacheKey, targetWidth)
                }
            }
        }

        // If direct URL expired (404 on img.liftw.ws) or absent - fetch fresh poster from Lift by title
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
                            val freshImg = fetchLiftRaw(freshPoster, "img.liftw.ws", 3500, MAX_IMAGE_DOWNLOAD_BYTES)
                            if (freshImg != null && freshImg.first in 200..299 && freshImg.second.size > 100) {
                                return createCachedImageResponse(freshImg.second, "image/jpeg", cacheKey, targetWidth)
                            }
                        }
                    }
                }
            } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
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
            } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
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
            } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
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
                html,body{margin:0;padding:0;width:100%;height:100%;background:radial-gradient(circle at 50% 20%,#15112b 0%,#0a091c 70%);color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;overflow:hidden}
                .wrap{display:flex;flex-direction:column;align-items:center;justify-content:center;height:100%;padding:24px;text-align:center}
                .badge{display:inline-flex;align-items:center;gap:6px;padding:6px 14px;border-radius:6px;background:rgba(139,92,246,0.16);border:1px solid rgba(139,92,246,0.44);color:#c4b5fd;font-size:12px;font-weight:700;letter-spacing:.04em;margin-bottom:14px}
                h1{margin:0 0 6px;font-size:clamp(20px,3.2vw,28px);font-weight:800}
                .sub{color:#c4b5fd;font-size:14px;margin-bottom:14px}
                .desc{max-width:540px;color:#e2e8f0;font-size:14px;line-height:1.55;margin:0 0 22px}
                .actions{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}
                .btn{padding:11px 18px;border-radius:6px;border:1px solid rgba(139,92,246,0.34);background:rgba(21,17,43,0.85);color:#ffffff;font-size:13.5px;font-weight:700;cursor:pointer}
                .btn.primary{background:linear-gradient(135deg,#8b5cf6,#6d28d9);color:#ffffff;border-color:transparent;box-shadow:0 6px 20px rgba(139,92,246,0.36)}
                #trailer-box{display:none;position:fixed;inset:0;background:#000}
                #trailer-box iframe{width:100%;height:100%;border:0}
                .tr-bar{position:fixed;top:12px;left:12px;z-index:10;display:flex;gap:8px;align-items:center}
                .tr-pill{padding:6px 12px;border-radius:6px;background:rgba(10,9,28,0.86);border:1px solid rgba(139,92,246,0.48);color:#c4b5fd;font-size:12px;font-weight:700}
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
        val safeRuId = TextUtils.htmlEncode(ruId.filter { it.isLetterOrDigit() || it == '_' || it == '-' })
        val html = """
            <!DOCTYPE html>
            <html>
            <head>
              <meta charset="utf-8">
              <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
              <style>html,body,iframe{margin:0;padding:0;width:100%;height:100%;background:#000;border:0;overflow:hidden;}</style>
            </head>
            <body>
              <iframe src="https://rutube.ru/play/embed/$safeRuId?skinColor=00d2ff" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen></iframe>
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
        if (directUrl.isNotBlank() &&
            !directUrl.lowercase(Locale.ROOT).contains("fanfilm4k") &&
            isSafeExternalHttpUrl(directUrl)
        ) {
            val escapedDirectUrl = TextUtils.htmlEncode(directUrl.trim())
            val html = """
                <!DOCTYPE html>
                <html>
                <head>
                  <meta charset="utf-8">
                  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
                  <style>html,body,iframe{margin:0;padding:0;width:100%;height:100%;background:#000;border:0;overflow:hidden;}</style>
                </head>
                <body>
                  <iframe src="$escapedDirectUrl" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" allowfullscreen></iframe>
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
        } catch (_) { void 0; }
        pendingAudioRequest = null;
        return true;
      }
    } catch (_) { void 0; }
    return false;
  }
  function applySavedPrefs() {
    try {
      if (!window.app || !app._settings || !app._settings.ctrl) return;
      var ctrl = app._settings.ctrl;
      var savedAudio = '';
      try { savedAudio = localStorage.getItem('storm_lift_audio_' + LIFT_ID) || localStorage.getItem('storm_lift_default_audio') || ''; } catch (_) { void 0; }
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
    } catch (_) { void 0; }
  }
  function doPlay() {
    try { if (window.app && typeof window.app.play === 'function') { window.app.play(); return; } } catch (_) { void 0; }
    var v = document.querySelector('video');
    if (v) v.play().catch (function() { void 0; });
  }
  function doPause() {
    try { if (window.app && typeof window.app.pause === 'function') { window.app.pause(); return; } } catch (_) { void 0; }
    var v = document.querySelector('video');
    if (v) v.pause();
  }
  function doTogglePlayPause() {
    var v = document.querySelector('video');
    var isPaused = v ? v.paused : (window.app && typeof window.app.paused === 'boolean' ? window.app.paused : false);
    if (isPaused) doPlay();
    else doPause();
  }
  window.addEventListener('message', function(e) {
    var d = e.data || {};
    if (typeof d === 'string') { try { d = JSON.parse(d); } catch (_) { d = {}; } }
    var vidEl = document.querySelector('video');
    if (d.type === 'STORM_SEEK_DELTA' || d.action === 'seek' || d.event === 'seek') {
      var ds = Number(d.delta !== undefined ? d.delta : d.val) || 0;
      if (ds) {
        if (vidEl) {
          vidEl.currentTime = Math.max(0, Math.min(vidEl.duration || Infinity, (vidEl.currentTime || 0) + ds));
        } else if (window.app && typeof window.app.seek === 'function') {
          try { window.app.seek(ds); } catch (_) { void 0; }
        }
      }
    }
    if (d.type === 'STORM_SEEK_TO' && vidEl && d.time !== undefined) {
      vidEl.currentTime = Math.max(0, Number(d.time) || 0);
    }
    if ((d.type === 'STORM_SET_SPEED' || d.action === 'speed') && vidEl && d.speed) {
      vidEl.playbackRate = Number(d.speed) || 1;
    }
    if (d.type === 'STORM_PLAY_PAUSE' || d.event === 'toggle' || d.action === 'toggle' || d.event === 'play' || d.event === 'pause') {
      var playAct = d.action || d.event || '';
      if (playAct === 'pause') doPause();
      else if (playAct === 'play') doPlay();
      else doTogglePlayPause();
    }
    if (d.type === 'STORM_SET_VOLUME' || d.action === 'volume' || d.event === 'volume') {
      var rawVol = Number(d.volume !== undefined ? d.volume : d.val);
      if (!isNaN(rawVol)) {
        var clampedVol = Math.max(0, Math.min(1, rawVol));
        try {
          if (window.app && window.app._settings && window.app._settings.ctrl && window.app._settings.ctrl.volume) {
            window.app._settings.ctrl.volume.value = clampedVol;
          } else if (window.app && typeof window.app.volume === 'function') {
            window.app.volume(clampedVol);
          }
        } catch (_) { void 0; }
        if (vidEl) {
          vidEl.volume = clampedVol;
          if (clampedVol > 0 && vidEl.muted) vidEl.muted = false;
        }
      }
    }
    if (d.type === 'STORM_SET_MUTE' || d.action === 'mute' || d.event === 'mute') {
      var nextMuted = (typeof d.muted === 'boolean') ? d.muted : (vidEl ? !vidEl.muted : true);
      try {
        if (window.app && typeof window.app.mute === 'function') {
          window.app.mute(nextMuted);
        }
      } catch (_) { void 0; }
      if (vidEl) vidEl.muted = nextMuted;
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
      } catch (_) { void 0; }
    }
  });
  document.addEventListener('keydown', function(ev) {
    var key = ev.key || '';
    var code = ev.keyCode || ev.which || 0;
    var isTargetKey = (
      key === 'Enter' || key === 'Select' || key === 'DPAD_CENTER' ||
      key === 'ArrowUp' || key === 'Up' ||
      key === 'ArrowDown' || key === 'Down' ||
      key === 'ArrowLeft' || key === 'Left' ||
      key === 'ArrowRight' || key === 'Right' ||
      key === 'Escape' || key === 'Back' || key === 'GoBack' || key === 'Backspace' ||
      code === 13 || code === 23 || code === 66 ||
      code === 19 || code === 20 || code === 21 || code === 22 ||
      code === 37 || code === 38 || code === 39 || code === 40 ||
      code === 27 || code === 4 || code === 8
    );
    if (isTargetKey) {
      try {
        window.parent.postMessage({ type: 'STORM_IFRAME_KEY', key: key, keyCode: code }, '*');
      } catch (_) { void 0; }
    }
  }, true);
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
    } catch (_) { void 0; }
    if (ctrl.sound && typeof ctrl.sound.watch === 'function') {
      ctrl.sound.watch(function(v) {
        if (v) {
          try {
            localStorage.setItem('storm_lift_audio_' + LIFT_ID, v);
            localStorage.setItem('storm_lift_default_audio', v);
          } catch (_) { void 0; }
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
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
        return createJsonResponse("""{"success":false,"seasons":[]}""")
    }

    private fun handleStormApiIntercept(uri: Uri): WebResourceResponse {
        val path = uri.path ?: "/api/"

        if (path == "/api/health" || path == "/api/player/health") {
            val verJson = JSONObject.quote(getInstalledApkVersion())
            return createJsonResponse("""{"status":"ok","native_android":true,"version":$verJson}""")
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
                    } catch (_: Exception) { android.util.Log.v("StormMultimedia", "handled"); }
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
                    useBundledFrontend = true
                    activeServerBaseUrl = "https://stormmultimedia.ru"
                    loadBundledIndexHtml(primaryUrl)
                }
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                if (!url.isNullOrBlank()) {
                    lastKnownWebViewUrl = url
                }
            }

            override fun onRenderProcessGone(
                view: WebView?,
                detail: RenderProcessGoneDetail?
            ): Boolean {
                if (isActivityDestroyed.get() || isFinishing || isDestroyed) {
                    return true
                }
                val didCrash = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    detail?.didCrash() == true
                } else {
                    false
                }
                recoverFromRenderProcessGone(didCrash)
                return true
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                if (isActivityDestroyed.get() || isFinishing || isDestroyed) return
                lastKnownWebViewUrl = url ?: lastKnownWebViewUrl
                if (!url.isNullOrBlank() && url != "about:blank") {
                    dismissSplashOverlay()
                }
                val density = resources.displayMetrics.density
                val rootInsets = ViewCompat.getRootWindowInsets(rootLayout)
                val bars = rootInsets?.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
                val topCssPx = if (bars != null) (bars.top / density).toInt() else 0
                val bottomCssPx = if (bars != null) (bars.bottom / density).toInt() else 0
                val monolithLowRamFlag = if (isKickpiOrAmlogicLowRam) "if(document.body){document.body.classList.add('st-no-glass','st-no-dots');}" else ""
                val js = "document.documentElement.style.setProperty('--storm-safe-top', '${topCssPx}px'); document.documentElement.style.setProperty('--storm-safe-bottom', '${bottomCssPx}px'); $monolithLowRamFlag"
                view?.evaluateJavascript(js, null)
                try { android.webkit.CookieManager.getInstance().flush() } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
            }

            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest?
            ): WebResourceResponse? {
                val url = request?.url ?: return super.shouldInterceptRequest(view, request)
                val method = request.method ?: "GET"
                val host = url.host?.lowercase(Locale.ROOT)
                val reqPath = url.path ?: "/"
                val isStormOrActiveLanHost = isStormPrimaryHost(host) || isConfiguredLanHost(host)

                // Wait briefly for initial health probe only on /api/* requests (static assets never wait)
                if (reqPath.startsWith("/api/") && isStormOrActiveLanHost && !initialProbeDone.get()) {
                    try {
                        initialProbeLatch.await(1500, TimeUnit.MILLISECONDS)
                    } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                }

                if (!method.equals("GET", ignoreCase = true)) {
                    if (!isRemoteServerOnline && isStormOrActiveLanHost && reqPath.startsWith("/api/")) {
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

                val isBundledHost = isStormPrimaryHost(host) ||
                    (useBundledFrontend && host != null && host == extractNormalizedHost(activeServerBaseUrl) && isConfiguredLanHost(host))

                if ((useBundledFrontend || !isRemoteServerOnline) && isBundledHost) {
                    val path = reqPath
                    if (path == "/" || path == "/index.html") {
                        return createAssetResponse("text/html", "index.html") ?: super.shouldInterceptRequest(view, request)
                    }
                    if (path == "/remote.html") {
                        return createAssetResponse("text/html", "remote.html") ?: super.shouldInterceptRequest(view, request)
                    }
                    if (path == "/sw.js") {
                        return createAssetResponse("application/javascript", "sw.js") ?: super.shouldInterceptRequest(view, request)
                    }
                    if (path.startsWith("/styles/") ||
                        path.startsWith("/js/") ||
                        path.startsWith("/assets/") ||
                        path.startsWith("/vendor/") ||
                        path == "/manifest.json"
                    ) {
                        val assetPath = path.removePrefix("/")
                        val cleanPath = assetPath.substringBefore("?")
                        if (!cleanPath.contains("..") && !cleanPath.contains("\\")) {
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
                }

                if (!isRemoteServerOnline && isStormOrActiveLanHost && reqPath.startsWith("/api/")) {
                    return handleStormApiIntercept(url)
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

                    val isWhitelisted = isStormDomainHost(host) ||
                                        isLoopbackHost(host) ||
                                        isConfiguredLanHost(host) ||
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
                if (isLoopbackHost(host) || isConfiguredLanHost(host)) {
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
                } catch (_: Exception) { android.util.Log.v("StormMultimedia", "handled"); }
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
                val originUri = request.origin
                val originStr = originUri?.toString()
                val trusted = isTrustedOrigin(originStr)
                val knownPlayer = isKnownVideoPlayerOrigin(originUri)
                if (!trusted && !knownPlayer) {
                    runOnUiThread { request.deny() }
                    return
                }
                val requested = request.resources ?: emptyArray()
                val allowed = mutableListOf<String>()
                var needsAudio = false
                for (res in requested) {
                    when (res) {
                        PermissionRequest.RESOURCE_PROTECTED_MEDIA_ID -> {
                            // Widevine L1 / EME DRM allowed on trusted app and known video player origins
                            allowed.add(res)
                        }
                        PermissionRequest.RESOURCE_AUDIO_CAPTURE -> {
                            if (trusted) {
                                allowed.add(res)
                                needsAudio = true
                            }
                        }
                    }
                }
                if (allowed.isEmpty()) {
                    runOnUiThread { request.deny() }
                    return
                }
                val grantArray = allowed.toTypedArray()
                if (needsAudio) {
                    val hasMic = ContextCompat.checkSelfPermission(
                        this@MainActivity,
                        android.Manifest.permission.RECORD_AUDIO
                    ) == PackageManager.PERMISSION_GRANTED
                    if (hasMic) {
                        runOnUiThread { request.grant(grantArray) }
                    } else {
                        pendingAudioPermissionRequest = request
                        pendingAudioGrantedResources = grantArray
                        runOnUiThread {
                            micPermissionLauncher.launch(android.Manifest.permission.RECORD_AUDIO)
                        }
                    }
                } else {
                    runOnUiThread { request.grant(grantArray) }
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

                requestedOrientation = if (isTvDevice) {
                    ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
                } else {
                    ActivityInfo.SCREEN_ORIENTATION_SENSOR
                }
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

                requestedOrientation = if (isTvDevice) {
                    ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
                } else {
                    ActivityInfo.SCREEN_ORIENTATION_SENSOR
                }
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
                        var cb = document.getElementById('stormCookieBanner');
                        if (cb && !cb.hidden && cb.style.display !== 'none') {
                            var cbClose = cb.querySelector('.storm-cookie-close');
                            if (cbClose) cbClose.click();
                            else if (window.StormCookieConsent && typeof window.StormCookieConsent.dismissEssential === 'function') window.StormCookieConsent.dismissEssential();
                            else { cb.hidden = true; cb.style.display = 'none'; }
                            return true;
                        }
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
                            val nowMs = System.currentTimeMillis()
                            if (nowMs - lastBackPressMs <= 2000L) {
                                finish()
                            } else {
                                lastBackPressMs = nowMs
                                Toast.makeText(this@MainActivity, "Нажмите «Назад» ещё раз для выхода", Toast.LENGTH_SHORT).show()
                            }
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
        } catch (_: Exception) { android.util.Log.v("StormMultimedia", "handled"); }
    }

    private fun isKnownVideoPlayerOrigin(origin: Uri?): Boolean {
        if (origin == null) return false
        val scheme = origin.scheme?.lowercase(Locale.ROOT) ?: return false
        if (scheme != "https" && scheme != "http") return false
        val host = origin.host?.lowercase(Locale.ROOT) ?: return false
        val allowedHosts = listOf(
            "liftw.ws",
            "lateremb.ws",
            "rutube.ru",
            "vk.com",
            "vkvideo.ru",
            "anilibria.top",
            "aniliberty.top",
            "kodik.info",
            "kodik.cc",
            "kinescope.io",
            "youtube.com",
            "youtube-nocookie.com"
        )
        return allowedHosts.any { allowed -> host == allowed || host.endsWith(".$allowed") }
    }

    private fun isTrustedOrigin(urlStr: String?): Boolean {
        if (urlStr.isNullOrBlank()) return false
        val uri = try { Uri.parse(urlStr) } catch (_: Throwable) { return false }
        val scheme = uri.scheme?.lowercase(Locale.ROOT) ?: return false
        if (scheme == "file") {
            return urlStr.startsWith("file:///android_asset/")
        }
        val host = uri.host?.trim()?.lowercase(Locale.ROOT)?.trim('[', ']') ?: return false
        if (scheme == "https" && isStormPrimaryHost(host)) {
            return true
        }
        if (scheme == "http" || scheme == "https") {
            return isLoopbackHost(host) || isConfiguredLanHost(host)
        }
        return false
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

    private fun runOnUiSync(timeoutMs: Long = 450L, block: () -> Boolean): Boolean {
        if (isActivityDestroyed.get() || isFinishing || isDestroyed) return false
        if (Looper.myLooper() == Looper.getMainLooper()) {
            return try { block() } catch (_: Throwable) { false }
        }
        val result = AtomicBoolean(false)
        val latch = CountDownLatch(1)
        runOnUiThread {
            try {
                if (!isActivityDestroyed.get() && !isFinishing && !isDestroyed) {
                    result.set(block())
                }
            } catch (_: Throwable) {
                result.set(false)
            } finally {
                latch.countDown()
            }
        }
        return try {
            latch.await(timeoutMs, TimeUnit.MILLISECONDS) && result.get()
        } catch (_: Throwable) {
            false
        }
    }

    private fun findActiveSurfaceView(view: View?): SurfaceView? {
        if (view == null) return null
        if (view is SurfaceView && view.holder?.surface?.isValid == true) {
            return view
        }
        if (view is ViewGroup) {
            for (i in 0 until view.childCount) {
                val found = findActiveSurfaceView(view.getChildAt(i))
                if (found != null) return found
            }
        }
        return null
    }

    private fun applySurfaceFrameRate(fps: Float) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
        try {
            val sv = findActiveSurfaceView(customViewContainer) ?: findActiveSurfaceView(rootLayout)
            val surface = sv?.holder?.surface ?: return
            if (!surface.isValid) return
            val compat = if (fps > 0f) {
                Surface.FRAME_RATE_COMPATIBILITY_FIXED_SOURCE
            } else {
                Surface.FRAME_RATE_COMPATIBILITY_DEFAULT
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                surface.setFrameRate(fps, compat, Surface.CHANGE_FRAME_RATE_ALWAYS)
            } else {
                surface.setFrameRate(fps, compat)
            }
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
    }

    private fun findBestDisplayMode(
        modes: Array<Display.Mode>,
        currentMode: Display.Mode,
        targetFps: Float
    ): Display.Mode? {
        if (modes.isEmpty()) return null
        val sameResModes = modes.filter {
            it.physicalWidth == currentMode.physicalWidth &&
                it.physicalHeight == currentMode.physicalHeight
        }.ifEmpty { modes.toList() }

        // 1. Exact fractional match (tolerance <= 0.08 Hz, e.g. 23.976 / 24 / 25 / 29.97 / 50 / 59.94 / 60)
        sameResModes
            .filter { abs(it.refreshRate - targetFps) <= 0.08f }
            .minByOrNull { abs(it.refreshRate - targetFps) }
            ?.let { return it }

        // 2. Integer multiple match (2x, 3x, 4x, 5x - e.g. 23.976 -> 47.952, 25 -> 50, 29.97 -> 59.94)
        for (mult in 2..5) {
            val expected = targetFps * mult
            val tol = 0.08f * mult
            sameResModes
                .filter { abs(it.refreshRate - expected) <= tol }
                .minByOrNull { abs(it.refreshRate - expected) }
                ?.let { return it }
        }

        // 3. Cinema 3:2 pulldown fractional fallback for 23.976 -> 59.94 Hz (avoids 41s micro-stutter on 60 Hz)
        if (abs(targetFps - 23.976f) <= 0.05f) {
            sameResModes
                .filter { abs(it.refreshRate - 59.94f) <= 0.08f }
                .minByOrNull { abs(it.refreshRate - 59.94f) }
                ?.let { return it }
        }

        // 4. Relaxed match (<= 0.5 Hz) for panels advertising nominal 24.0 vs 23.976 or 60.0 vs 59.94
        sameResModes
            .filter { abs(it.refreshRate - targetFps) <= 0.5f }
            .minByOrNull { abs(it.refreshRate - targetFps) }
            ?.let { return it }

        for (mult in 2..3) {
            val expected = targetFps * mult
            sameResModes
                .filter { abs(it.refreshRate - expected) <= 0.5f * mult }
                .minByOrNull { abs(it.refreshRate - expected) }
                ?.let { return it }
        }

        return null
    }

    private fun applyPlaybackFrameRateOnUi(fps: Float): Boolean {
        if (!fps.isFinite() || fps < 10f || fps > 144f) return false
        return try {
            val activeDisplay = getActiveDisplay() ?: return false
            val currentMode = activeDisplay.mode ?: return false
            if (defaultDisplayModeId == 0) {
                defaultDisplayModeId = currentMode.modeId
            }
            val modes = activeDisplay.supportedModes ?: emptyArray()
            val bestMode = findBestDisplayMode(modes, currentMode, fps)
            if (bestMode != null) {
                window.attributes = window.attributes.apply {
                    preferredDisplayModeId = bestMode.modeId
                    preferredRefreshRate = bestMode.refreshRate
                }
            } else {
                window.attributes = window.attributes.apply {
                    preferredRefreshRate = fps
                }
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                try {
                    window.setPreferMinimalPostProcessing(false)
                } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
            }
            applySurfaceFrameRate(fps)
            true
        } catch (_: Throwable) {
            false
        }
    }

    private fun resetDisplayFrameRateOnUi(): Boolean {
        return try {
            window.attributes = window.attributes.apply {
                preferredDisplayModeId = defaultDisplayModeId
                preferredRefreshRate = 0f
            }
            applySurfaceFrameRate(0f)
            true
        } catch (_: Throwable) {
            false
        }
    }

    private fun getCachedAudioCapabilitiesJson(): String {
        cachedAudioCapabilitiesJson?.let { return it }
        synchronized(audioCapsLock) {
            cachedAudioCapabilitiesJson?.let { return it }
            val computed = buildAudioCapabilitiesJson().toString()
            cachedAudioCapabilitiesJson = computed
            return computed
        }
    }

    private fun registerAudioDeviceChangeListener() {
        try {
            val audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
            val callback = object : AudioDeviceCallback() {
                override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>?) {
                    invalidateAudioCapabilitiesCache()
                }

                override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>?) {
                    invalidateAudioCapabilitiesCache()
                }
            }
            audioDeviceCallback = callback
            audioManager.registerAudioDeviceCallback(callback, mainHandler)
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
    }

    private fun unregisterAudioDeviceChangeListener() {
        val callback = audioDeviceCallback ?: return
        audioDeviceCallback = null
        try {
            val audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
            audioManager?.unregisterAudioDeviceCallback(callback)
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
    }

    private fun invalidateAudioCapabilitiesCache() {
        cachedAudioCapabilitiesJson = null
        if (isActivityDestroyed.get()) return
        try {
            bgIoExecutor.execute {
                if (!isActivityDestroyed.get()) {
                    try {
                        cachedAudioCapabilitiesJson = buildAudioCapabilitiesJson().toString()
                    } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                }
            }
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
    }

    private fun buildAudioCapabilitiesJson(): JSONObject {
        var hasHdmiOut = false
        var hasSpdifOut = false
        var ac3 = false
        var eac3 = false
        var atmos = false
        var dts = false
        var dtsHd = false

        try {
            val audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
            val devices = audioManager?.getDevices(AudioManager.GET_DEVICES_OUTPUTS).orEmpty()
            for (device in devices) {
                val type = device.type
                val isHdmi = type == AudioDeviceInfo.TYPE_HDMI ||
                    type == AudioDeviceInfo.TYPE_HDMI_ARC ||
                    (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && type == AudioDeviceInfo.TYPE_HDMI_EARC)
                val isSpdif = type == AudioDeviceInfo.TYPE_LINE_DIGITAL
                if (isHdmi) hasHdmiOut = true
                if (isSpdif) hasSpdifOut = true

                if (isHdmi || isSpdif) {
                    val encodings = mutableSetOf<Int>()
                    try {
                        device.encodings?.forEach { encodings.add(it) }
                    } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        try {
                            device.audioProfiles.forEach { profile ->
                                encodings.add(profile.format)
                            }
                        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                    }

                    if (encodings.contains(AudioFormat.ENCODING_AC3)) ac3 = true
                    if (encodings.contains(AudioFormat.ENCODING_E_AC3)) eac3 = true
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P &&
                        encodings.contains(AudioFormat.ENCODING_E_AC3_JOC)
                    ) {
                        atmos = true
                        eac3 = true
                    }
                    if (encodings.contains(AudioFormat.ENCODING_DTS)) dts = true
                    if (encodings.contains(AudioFormat.ENCODING_DTS_HD)) dtsHd = true
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE &&
                        (encodings.contains(AudioFormat.ENCODING_DTS_HD_MA) ||
                            encodings.contains(AudioFormat.ENCODING_DTS_UHD_P1))
                    ) {
                        dtsHd = true
                    }
                }
            }
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }

        val passthroughPreferred = (hasHdmiOut || hasSpdifOut) && (ac3 || eac3 || atmos || dts || dtsHd)
        return JSONObject().apply {
            put("hasHdmiOut", hasHdmiOut)
            put("hasSpdifOut", hasSpdifOut)
            put("ac3", ac3)
            put("eac3", eac3)
            put("atmos", atmos)
            put("dts", dts)
            put("dtsHd", dtsHd)
            put("passthroughPreferred", passthroughPreferred)
        }
    }

    private fun buildVideoCapabilitiesJson(): JSONObject {
        data class CodecStats(
            var hardware: Boolean = false,
            var maxWidth: Int = 0,
            var maxHeight: Int = 0,
            var maxFps: Int = 0,
            var supports4k: Boolean = false,
            var supports4k60: Boolean = false,
            var maxFpsAt2160p: Int = 0,
            var maxFpsAt1080p: Int = 0
        )

        val mimeMap = linkedMapOf(
            "av1" to "video/av01",
            "vp9" to "video/x-vnd.on2.vp9",
            "hevc" to "video/hevc",
            "h264" to "video/avc"
        )
        val statsMap = mimeMap.keys.associateWith { CodecStats() }
        var hasHwDolbyVisionDecoder = false

        try {
            val codecInfos = MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos
            for (info in codecInfos) {
                if (info.isEncoder) continue
                val nameLower = info.name.lowercase(Locale.ROOT)
                val isHardware = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    info.isHardwareAccelerated && !info.isSoftwareOnly
                } else {
                    !nameLower.startsWith("omx.google.") &&
                        !nameLower.startsWith("c2.android.") &&
                        !nameLower.contains(".sw.")
                }
                if (!isHardware) continue

                for (supportedType in info.supportedTypes) {
                    val mimeLower = supportedType.lowercase(Locale.ROOT)
                    if (mimeLower == "video/dolby-vision") {
                        hasHwDolbyVisionDecoder = true
                        continue
                    }
                    val entry = mimeMap.entries.firstOrNull { it.value == mimeLower } ?: continue
                    val st = statsMap[entry.key] ?: continue
                    try {
                        val caps = info.getCapabilitiesForType(supportedType)
                        val vc = caps.videoCapabilities ?: continue
                        st.hardware = true
                        st.maxWidth = max(st.maxWidth, vc.supportedWidths.upper)
                        st.maxHeight = max(st.maxHeight, vc.supportedHeights.upper)
                        st.maxFps = max(st.maxFps, vc.supportedFrameRates.upper)

                        val can1080p = vc.isSizeSupported(1920, 1080)
                        if (can1080p) {
                            val fps1080 = try {
                                vc.getSupportedFrameRatesFor(1920, 1080).upper.roundToInt()
                            } catch (_: Throwable) {
                                0
                            }
                            st.maxFpsAt1080p = max(st.maxFpsAt1080p, fps1080)
                        }

                        val can4k = vc.isSizeSupported(3840, 2160)
                        if (can4k) {
                            st.supports4k = true
                            val fps4kDouble = try {
                                vc.getSupportedFrameRatesFor(3840, 2160).upper
                            } catch (_: Throwable) {
                                when {
                                    vc.areSizeAndRateSupported(3840, 2160, 60.0) -> 60.0
                                    vc.areSizeAndRateSupported(3840, 2160, 30.0) -> 30.0
                                    else -> 0.0
                                }
                            }
                            val fps4k = fps4kDouble.roundToInt()
                            st.maxFpsAt2160p = max(st.maxFpsAt2160p, fps4k)
                            if (fps4kDouble >= 59.0 || vc.areSizeAndRateSupported(3840, 2160, 59.94)) {
                                st.supports4k60 = true
                            }
                        }
                    } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                }
            }
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }

        var hdr10 = false
        var hlg = false
        var hdr10Plus = false
        var displayDolbyVision = false

        try {
            val activeDisplay = getActiveDisplay()
            val hdrTypes = mutableSetOf<Int>()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                try {
                    activeDisplay?.mode?.supportedHdrTypes?.forEach { hdrTypes.add(it) }
                } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
            }
            if (hdrTypes.isEmpty()) {
                @Suppress("DEPRECATION")
                activeDisplay?.hdrCapabilities?.supportedHdrTypes?.forEach { hdrTypes.add(it) }
            }
            hdr10 = hdrTypes.contains(Display.HdrCapabilities.HDR_TYPE_HDR10)
            hlg = hdrTypes.contains(Display.HdrCapabilities.HDR_TYPE_HLG)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                hdr10Plus = hdrTypes.contains(Display.HdrCapabilities.HDR_TYPE_HDR10_PLUS)
            }
            displayDolbyVision = hdrTypes.contains(Display.HdrCapabilities.HDR_TYPE_DOLBY_VISION)
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }

        // Require both display EDID support AND hardware Dolby Vision decoder (false on S905Y4 / Kickpi KP1)
        val dolbyVision = displayDolbyVision && hasHwDolbyVisionDecoder

        val codecsJson = JSONObject()
        for ((key, st) in statsMap) {
            codecsJson.put(key, JSONObject().apply {
                put("hardware", st.hardware)
                put("maxWidth", st.maxWidth)
                put("maxHeight", st.maxHeight)
                put("maxFps", st.maxFps)
                put("supports4k", st.supports4k)
                put("supports4k60", st.supports4k60)
                put("maxFpsAt2160p", st.maxFpsAt2160p)
                put("maxFpsAt1080p", st.maxFpsAt1080p)
            })
        }

        val hdrJson = JSONObject().apply {
            put("hdr10", hdr10)
            put("hlg", hlg)
            put("hdr10Plus", hdr10Plus)
            put("dolbyVision", dolbyVision)
        }

        return JSONObject().apply {
            put("codecs", codecsJson)
            put("av1", codecsJson.optJSONObject("av1"))
            put("vp9", codecsJson.optJSONObject("vp9"))
            put("hevc", codecsJson.optJSONObject("hevc"))
            put("h264", codecsJson.optJSONObject("h264"))
            put("h264MaxFpsAt2160p", statsMap["h264"]?.maxFpsAt2160p ?: 0)
            put("hdr", hdrJson)
            put("hdr10", hdr10)
            put("hlg", hlg)
            put("hdr10Plus", hdr10Plus)
            put("dolbyVision", dolbyVision)
        }
    }

    private fun buildDeviceProfileJson(): JSONObject {
        val socModel = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            Build.SOC_MODEL ?: ""
        } else {
            ""
        }
        return JSONObject().apply {
            put("isTv", isTvDevice)
            put("isLowRam", isLowRamDevice)
            put("is32BitOnly", is32BitOnly)
            put("is64Bit", is64BitDevice)
            put("abi", primaryAbi)
            put("hasTouchscreen", hasTouchscreen)
            put("hasGamepad", hasGamepadHardware)
            put("hasMicrophone", hasMicrophoneHardware)
            put("cpuCores", cpuCores)
            put("perfTier", perfTier)
            put("totalRamMb", (totalRamBytes / (1024L * 1024L)).toInt())
            put("model", Build.MODEL ?: "")
            put("board", Build.BOARD ?: "")
            put("hardware", Build.HARDWARE ?: "")
            put("soc", socModel)
            put("androidSdk", Build.VERSION.SDK_INT)
            put("isKickpiKp1", isKickpiOrAmlogicLowRam)
            put("video", JSONObject(cachedVideoCapabilitiesJson))
            put("audio", JSONObject(getCachedAudioCapabilitiesJson()))
        }
    }

    private fun buildVoiceCapabilitiesJson(): JSONObject {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
        val hasActivity = try { intent.resolveActivity(packageManager) != null } catch (_: Throwable) { false }
        val hasRecognizer = try { SpeechRecognizer.isRecognitionAvailable(this) } catch (_: Throwable) { false }
        return JSONObject().apply {
            put("hasActivity", hasActivity)
            put("hasSpeechRecognizer", hasRecognizer)
            put("hasMicrophone", hasMicrophoneHardware)
            put("supported", hasActivity || hasRecognizer)
        }
    }

    private fun launchVoiceSearch(): Boolean {
        if (isActivityDestroyed.get() || isFinishing || isDestroyed) return false
        val startedActivity = runOnUiSync {
            try {
                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(
                        RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                        RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
                    )
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault().toLanguageTag())
                    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5)
                    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                    putExtra(RecognizerIntent.EXTRA_PROMPT, "Скажите название или команду (Принять, Отмена, Пауза...)")
                }
                if (intent.resolveActivity(packageManager) == null) {
                    return@runOnUiSync false
                }
                voiceSearchLauncher.launch(intent)
                true
            } catch (_: Throwable) {
                false
            }
        }
        if (startedActivity) return true
        return startInAppSpeechRecognizer()
    }

    private fun dispatchMediaActionToWebView(action: String, seekToSec: Double? = null) {
        if (isActivityDestroyed.get() || isFinishing || isDestroyed) return
        runOnUiThread {
            if (isActivityDestroyed.get() || isFinishing || isDestroyed || !::webView.isInitialized) {
                return@runOnUiThread
            }
            val qAction = JSONObject.quote(action)
            val seekExpr = if (seekToSec != null && seekToSec.isFinite()) seekToSec.toString() else "null"
            val js = """
                (function() {
                    var act = $qAction;
                    var seekPos = $seekExpr;
                    window.dispatchEvent(new CustomEvent('storm:android-media-key', { detail: { action: act, seekSeconds: seekPos } }));
                    if (typeof window.handleStormMediaKey === 'function') {
                        window.handleStormMediaKey(act, seekPos);
                        return;
                    }
                    var video = document.querySelector('video');
                    if (video) {
                        if (act === 'seek' && seekPos !== null) { video.currentTime = Math.max(0, seekPos); }
                        else if (act === 'play_pause') { if (video.paused) video.play().catch (function() { void 0; }); else video.pause(); }
                        else if (act === 'play') { video.play().catch (function() { void 0; }); }
                        else if (act === 'pause') { video.pause(); }
                        else if (act === 'rewind') { video.currentTime = Math.max(0, (video.currentTime || 0) - 10); }
                        else if (act === 'fast_forward') { video.currentTime = Math.min(video.duration || Infinity, (video.currentTime || 0) + 10); }
                        return;
                    }
                    var frames = document.querySelectorAll('iframe');
                    for (var i = 0; i < frames.length; i++) {
                        try {
                            var cw = frames[i].contentWindow;
                            if (!cw) continue;
                            if (act === 'seek' && seekPos !== null) cw.postMessage({ type: 'STORM_SEEK_TO', time: seekPos }, '*');
                            else if (act === 'play_pause') cw.postMessage({ type: 'STORM_PLAY_PAUSE' }, '*');
                            else if (act === 'play') cw.postMessage({ type: 'STORM_PLAY_PAUSE', action: 'play' }, '*');
                            else if (act === 'pause') cw.postMessage({ type: 'STORM_PLAY_PAUSE', action: 'pause' }, '*');
                            else if (act === 'rewind') cw.postMessage({ type: 'STORM_SEEK_DELTA', delta: -10 }, '*');
                            else if (act === 'fast_forward') cw.postMessage({ type: 'STORM_SEEK_DELTA', delta: 10 }, '*');
                        } catch (_) { void 0; }
                    }
                })();
            """.trimIndent()
            webView.evaluateJavascript(js, null)
        }
    }

    private fun setupMediaSession() {
        try {
            mediaSession?.release()
            val supportedActions = PlaybackState.ACTION_PLAY or
                PlaybackState.ACTION_PAUSE or
                PlaybackState.ACTION_PLAY_PAUSE or
                PlaybackState.ACTION_REWIND or
                PlaybackState.ACTION_FAST_FORWARD or
                PlaybackState.ACTION_SKIP_TO_NEXT or
                PlaybackState.ACTION_SKIP_TO_PREVIOUS or
                PlaybackState.ACTION_SEEK_TO or
                PlaybackState.ACTION_STOP

            val session = MediaSession(this, "StormMultimediaSession").apply {
                setCallback(object : MediaSession.Callback() {
                    override fun onPlay() {
                        dispatchMediaActionToWebView("play")
                    }

                    override fun onPause() {
                        dispatchMediaActionToWebView("pause")
                    }

                    override fun onStop() {
                        dispatchMediaActionToWebView("pause")
                    }

                    override fun onRewind() {
                        dispatchMediaActionToWebView("rewind")
                    }

                    override fun onFastForward() {
                        dispatchMediaActionToWebView("fast_forward")
                    }

                    override fun onSkipToNext() {
                        dispatchMediaActionToWebView("next")
                    }

                    override fun onSkipToPrevious() {
                        dispatchMediaActionToWebView("previous")
                    }

                    override fun onSeekTo(pos: Long) {
                        dispatchMediaActionToWebView("seek", pos.coerceAtLeast(0L) / 1000.0)
                    }
                })
                setPlaybackState(
                    PlaybackState.Builder()
                        .setActions(supportedActions)
                        .setState(PlaybackState.STATE_NONE, 0L, 0f)
                        .build()
                )
            }
            mediaSession = session
        } catch (_: Throwable) {
            mediaSession = null
        }
    }

    private fun updateMediaSessionOnUi(
        title: String,
        subtitle: String,
        isPlaying: Boolean,
        positionMs: Long,
        durationMs: Long
    ) {
        try {
            val session = mediaSession ?: return
            val cleanTitle = title.trim()
            val cleanSub = subtitle.trim()
            val metadata = MediaMetadata.Builder()
                .putString(MediaMetadata.METADATA_KEY_TITLE, cleanTitle.ifEmpty { "STORM MULTIMEDIA" })
                .putString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE, cleanSub)
                .putString(MediaMetadata.METADATA_KEY_ARTIST, cleanSub)
                .putLong(MediaMetadata.METADATA_KEY_DURATION, durationMs.coerceAtLeast(0L))
                .build()
            session.setMetadata(metadata)

            val supportedActions = PlaybackState.ACTION_PLAY or
                PlaybackState.ACTION_PAUSE or
                PlaybackState.ACTION_PLAY_PAUSE or
                PlaybackState.ACTION_REWIND or
                PlaybackState.ACTION_FAST_FORWARD or
                PlaybackState.ACTION_SKIP_TO_NEXT or
                PlaybackState.ACTION_SKIP_TO_PREVIOUS or
                PlaybackState.ACTION_SEEK_TO or
                PlaybackState.ACTION_STOP

            val state = if (isPlaying) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED
            val speed = if (isPlaying) 1.0f else 0.0f
            session.setPlaybackState(
                PlaybackState.Builder()
                    .setActions(supportedActions)
                    .setState(state, positionMs.coerceAtLeast(0L), speed)
                    .build()
            )
            session.isActive = cleanTitle.isNotEmpty() || isPlaying || durationMs > 0L
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
    }

    private fun recoverFromRenderProcessGone(didCrash: Boolean) {
        if (isActivityDestroyed.get() || isFinishing || isDestroyed) return
        val now = System.currentTimeMillis()
        if (now - lastRenderCrashTimeMs > 60_000L) {
            renderProcessCrashCount.set(0)
        }
        lastRenderCrashTimeMs = now
        val attempts = renderProcessCrashCount.incrementAndGet()
        val delayMs = when {
            attempts <= 1 -> 0L
            attempts <= 3 -> 350L
            else -> 1200L
        }

        try {
            posterMemoryCache.evictAll()
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }

        val recreateTask = Runnable {
            if (isActivityDestroyed.get() || isFinishing || isDestroyed) return@Runnable
            try {
                if (customView != null) {
                    customViewContainer.removeAllViews()
                    customView = null
                    customViewCallback = null
                    customViewContainer.visibility = View.GONE
                }
                if (::webView.isInitialized) {
                    val crashedView = webView
                    try { crashedView.stopLoading() } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                    try { crashedView.webViewClient = WebViewClient() } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                    try { crashedView.webChromeClient = null } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                    try { crashedView.setDownloadListener(null) } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                    try { crashedView.removeJavascriptInterface("StormAndroidBridge") } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                    try { crashedView.removeJavascriptInterface("StormNativeApp") } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                    try { crashedView.removeJavascriptInterface("StormAndroid") } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                    if (::rootLayout.isInitialized) {
                        rootLayout.removeView(crashedView)
                    }
                    try { crashedView.removeAllViews() } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                    try { crashedView.destroy() } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
                }

                val freshWebView = WebView(this@MainActivity).apply {
                    layoutParams = FrameLayout.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT
                    )
                    setBackgroundColor(Color.parseColor("#0a091c"))
                }
                webView = freshWebView
                if (::rootLayout.isInitialized) {
                    rootLayout.addView(freshWebView, 0)
                }

                setupWebSettings()
                setupClients()

                val targetUrl = lastKnownWebViewUrl?.takeIf { it.isNotBlank() }
                    ?: "${activeServerBaseUrl.trimEnd('/')}/"
                val targetHost = try { Uri.parse(targetUrl).host } catch (_: Throwable) { null }
                if (useBundledFrontend) {
                    loadBundledIndexHtml(targetUrl)
                } else if (isRemoteServerOnline || isLoopbackHost(targetHost) || isConfiguredLanHost(targetHost)) {
                    webView.loadUrl(targetUrl)
                } else {
                    useBundledFrontend = true
                    loadBundledIndexHtml(primaryUrl)
                }
            } catch (_: Throwable) {
                if (!didCrash) {
                    loadAppContent()
                }
            }
        }

        if (delayMs == 0L) {
            runOnUiThread(recreateTask)
        } else {
            mainHandler.postDelayed(recreateTask, delayMs)
        }
    }

    private fun trimMemoryCaches(level: Int, aggressive: Boolean) {
        try {
            posterMemoryCache.evictAll()
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
        runOnUiThread {
            if (isActivityDestroyed.get() || isFinishing || isDestroyed || !::webView.isInitialized) {
                return@runOnUiThread
            }
            try {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('storm:memory-trim', { detail: { level: $level, aggressive: $aggressive } }));",
                    null
                )
            } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
            try {
                // Trim WebView RAM cache only (false preserves disk cache)
                webView.clearCache(false)
            } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
        }
        if (aggressive) {
            schedulePosterDiskCacheBudgetCheck(effectivePosterDiskCacheMaxBytes / 2L)
        }
    }

    @Suppress("DEPRECATION")
    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (isActivityDestroyed.get() || isFinishing || isDestroyed) return
        if (level == TRIM_MEMORY_RUNNING_MODERATE ||
            level == TRIM_MEMORY_RUNNING_LOW ||
            level == TRIM_MEMORY_RUNNING_CRITICAL ||
            level == TRIM_MEMORY_UI_HIDDEN ||
            level == TRIM_MEMORY_BACKGROUND ||
            level == TRIM_MEMORY_MODERATE ||
            level == TRIM_MEMORY_COMPLETE
        ) {
            val aggressive = level == TRIM_MEMORY_RUNNING_CRITICAL || level >= TRIM_MEMORY_UI_HIDDEN
            trimMemoryCaches(level, aggressive)
        }
    }

    @Suppress("DEPRECATION")
    override fun onLowMemory() {
        super.onLowMemory()
        if (isActivityDestroyed.get() || isFinishing || isDestroyed) return
        trimMemoryCaches(level = TRIM_MEMORY_COMPLETE, aggressive = true)
    }

    private fun isGamepadOrDpadSource(source: Int): Boolean {
        return (source and InputDevice.SOURCE_DPAD) == InputDevice.SOURCE_DPAD ||
            (source and InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD ||
            (source and InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK
    }

    private fun forwardNativeKeyToWeb(keyCode: Int) {
        if (!::webView.isInitialized || isActivityDestroyed.get()) return
        runOnUiThread {
            if (!::webView.isInitialized || isActivityDestroyed.get() || isFinishing || isDestroyed) return@runOnUiThread
            webView.evaluateJavascript(
                "if (typeof window.__stormHandleNativeTvKey === 'function') { window.__stormHandleNativeTvKey($keyCode); }",
                null
            )
        }
    }

    private fun forwardNativeGamepadButtonToWeb(keyCode: Int, pressed: Boolean) {
        if (!::webView.isInitialized || isActivityDestroyed.get()) return
        runOnUiThread {
            if (!::webView.isInitialized || isActivityDestroyed.get() || isFinishing || isDestroyed) return@runOnUiThread
            webView.evaluateJavascript(
                "if (typeof window.__stormHandleNativeGamepadEvent === 'function') { window.__stormHandleNativeGamepadEvent($keyCode, $pressed); }",
                null
            )
        }
    }

    override fun dispatchGenericMotionEvent(event: MotionEvent): Boolean {
        if (!isActivityDestroyed.get() && !isFinishing && !isDestroyed &&
            customView == null && ::webView.isInitialized && !isWebTextInputFocused &&
            (event.source and InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK &&
            event.action == MotionEvent.ACTION_MOVE
        ) {
            val deadzone = 0.45f
            fun dz(v: Float): Float = if (kotlin.math.abs(v) > deadzone) v else 0f
            val hatX = event.getAxisValue(MotionEvent.AXIS_HAT_X)
            val hatY = event.getAxisValue(MotionEvent.AXIS_HAT_Y)
            val lx = dz(if (kotlin.math.abs(hatX) > deadzone) hatX else event.getAxisValue(MotionEvent.AXIS_X))
            val ly = dz(if (kotlin.math.abs(hatY) > deadzone) hatY else event.getAxisValue(MotionEvent.AXIS_Y))
            val rx = dz(event.getAxisValue(MotionEvent.AXIS_Z))
            val ry = dz(event.getAxisValue(MotionEvent.AXIS_RZ))
            val lt = if (event.getAxisValue(MotionEvent.AXIS_LTRIGGER) > 0.35f) event.getAxisValue(MotionEvent.AXIS_LTRIGGER) else 0f
            val rt = if (event.getAxisValue(MotionEvent.AXIS_RTRIGGER) > 0.35f) event.getAxisValue(MotionEvent.AXIS_RTRIGGER) else 0f
            if (lx != 0f || ly != 0f || rx != 0f || ry != 0f || lt != 0f || rt != 0f) {
                val nowMs = System.currentTimeMillis()
                if (nowMs - lastAxisNavDispatchMs >= 115L) {
                    lastAxisNavDispatchMs = nowMs
                    webView.evaluateJavascript(
                        String.format(
                            Locale.US,
                            "if (typeof window.__stormHandleNativeGamepadAxis === 'function') { window.__stormHandleNativeGamepadAxis(%.2f, %.2f, %.2f, %.2f, %.2f, %.2f); }",
                            lx, ly, rx, ry, lt, rt
                        ),
                        null
                    )
                }
            }
        }
        return super.dispatchGenericMotionEvent(event)
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (isActivityDestroyed.get() || isFinishing || isDestroyed) {
            return super.dispatchKeyEvent(event)
        }
        val kc = event.keyCode
        when (kc) {
            KeyEvent.KEYCODE_SEARCH,
            KeyEvent.KEYCODE_VOICE_ASSIST -> {
                if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) {
                    if (!launchVoiceSearch()) {
                        runOnUiThread {
                            if (!isActivityDestroyed.get() && ::webView.isInitialized) {
                                webView.evaluateJavascript(
                                    "window.dispatchEvent(new CustomEvent('storm:android-voice-unavailable'));",
                                    null
                                )
                            }
                        }
                    }
                }
                return true
            }
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE,
            KeyEvent.KEYCODE_MEDIA_PLAY,
            KeyEvent.KEYCODE_MEDIA_PAUSE,
            KeyEvent.KEYCODE_MEDIA_STOP,
            KeyEvent.KEYCODE_MEDIA_REWIND,
            KeyEvent.KEYCODE_MEDIA_FAST_FORWARD,
            KeyEvent.KEYCODE_MEDIA_NEXT,
            KeyEvent.KEYCODE_MEDIA_PREVIOUS -> {
                if (event.action == KeyEvent.ACTION_DOWN) {
                    val action = when (kc) {
                        KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> "play_pause"
                        KeyEvent.KEYCODE_MEDIA_PLAY -> "play"
                        KeyEvent.KEYCODE_MEDIA_PAUSE, KeyEvent.KEYCODE_MEDIA_STOP -> "pause"
                        KeyEvent.KEYCODE_MEDIA_REWIND -> "rewind"
                        KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> "fast_forward"
                        KeyEvent.KEYCODE_MEDIA_NEXT -> "next"
                        KeyEvent.KEYCODE_MEDIA_PREVIOUS -> "previous"
                        else -> null
                    }
                    if (action != null) {
                        dispatchMediaActionToWebView(action)
                    }
                }
                return true
            }
        }

        if (!isWebTextInputFocused && customView == null && ::webView.isInitialized && (isTvDevice || isGamepadOrDpadSource(event.source))) {
            val isDpadDir = kc == KeyEvent.KEYCODE_DPAD_UP ||
                kc == KeyEvent.KEYCODE_DPAD_DOWN ||
                kc == KeyEvent.KEYCODE_DPAD_LEFT ||
                kc == KeyEvent.KEYCODE_DPAD_RIGHT
            val isRemoteAction = kc == KeyEvent.KEYCODE_DPAD_CENTER ||
                kc == KeyEvent.KEYCODE_ENTER ||
                kc == KeyEvent.KEYCODE_NUMPAD_ENTER ||
                kc == KeyEvent.KEYCODE_MENU ||
                kc == KeyEvent.KEYCODE_INFO ||
                kc == KeyEvent.KEYCODE_CHANNEL_UP ||
                kc == KeyEvent.KEYCODE_CHANNEL_DOWN ||
                kc == KeyEvent.KEYCODE_PROG_RED ||
                kc == KeyEvent.KEYCODE_PROG_GREEN ||
                kc == KeyEvent.KEYCODE_PROG_YELLOW ||
                kc == KeyEvent.KEYCODE_PROG_BLUE
            val isGamepadBtn = kc == KeyEvent.KEYCODE_BUTTON_A ||
                kc == KeyEvent.KEYCODE_BUTTON_B ||
                kc == KeyEvent.KEYCODE_BUTTON_X ||
                kc == KeyEvent.KEYCODE_BUTTON_Y ||
                kc == KeyEvent.KEYCODE_BUTTON_L1 ||
                kc == KeyEvent.KEYCODE_BUTTON_R1 ||
                kc == KeyEvent.KEYCODE_BUTTON_L2 ||
                kc == KeyEvent.KEYCODE_BUTTON_R2 ||
                kc == KeyEvent.KEYCODE_BUTTON_THUMBL ||
                kc == KeyEvent.KEYCODE_BUTTON_THUMBR ||
                kc == KeyEvent.KEYCODE_BUTTON_START ||
                kc == KeyEvent.KEYCODE_BUTTON_SELECT

            if (isDpadDir) {
                if (event.action == KeyEvent.ACTION_DOWN) {
                    val nowMs = System.currentTimeMillis()
                    if (event.repeatCount == 0 || (nowMs - lastDpadNavDispatchMs) >= 95L) {
                        lastDpadNavDispatchMs = nowMs
                        forwardNativeKeyToWeb(kc)
                    }
                }
                return true
            }
            if (isRemoteAction) {
                if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) {
                    forwardNativeKeyToWeb(kc)
                }
                return true
            }
            if (isGamepadBtn) {
                if (event.action == KeyEvent.ACTION_DOWN && event.repeatCount == 0) {
                    if (kc == KeyEvent.KEYCODE_BUTTON_B) {
                        onBackPressedDispatcher.onBackPressed()
                    } else {
                        forwardNativeGamepadButtonToWeb(kc, true)
                    }
                }
                return true
            }
        }
        return super.dispatchKeyEvent(event)
    }

    inner class StormAndroidBridge {
        @android.webkit.JavascriptInterface
        fun isTvDevice(): Boolean = this@MainActivity.isTvDevice

        @android.webkit.JavascriptInterface
        fun isLowRamDevice(): Boolean = this@MainActivity.isLowRamDevice

        @android.webkit.JavascriptInterface
        fun is32BitDevice(): Boolean = this@MainActivity.is32BitOnly

        @android.webkit.JavascriptInterface
        fun is64BitDevice(): Boolean = this@MainActivity.is64BitDevice

        @android.webkit.JavascriptInterface
        fun getPrimaryAbi(): String = this@MainActivity.primaryAbi

        @android.webkit.JavascriptInterface
        fun setTextInputFocused(focused: Boolean) {
            this@MainActivity.isWebTextInputFocused = focused
        }

        @android.webkit.JavascriptInterface
        fun getVoiceCapabilities(): String {
            if (lastKnownWebViewUrl != null && !isTrustedOrigin(lastKnownWebViewUrl)) return "{}"
            return buildVoiceCapabilitiesJson().toString()
        }

        @android.webkit.JavascriptInterface
        fun flushCookies() {
            bgIoExecutor.execute {
                try {
                    android.webkit.CookieManager.getInstance().flush()
                } catch (_: Throwable) {
                    android.util.Log.v("StormMultimedia", "flushCookies handled")
                }
            }
        }

        @android.webkit.JavascriptInterface
        fun getPerfTier(): String = this@MainActivity.perfTier

        @android.webkit.JavascriptInterface
        fun getAudioCapabilities(): String {
            if (lastKnownWebViewUrl != null && !isTrustedOrigin(lastKnownWebViewUrl)) return "{}"
            return getCachedAudioCapabilitiesJson()
        }

        @android.webkit.JavascriptInterface
        fun getVideoCapabilities(): String {
            if (lastKnownWebViewUrl != null && !isTrustedOrigin(lastKnownWebViewUrl)) return "{}"
            return cachedVideoCapabilitiesJson
        }

        @android.webkit.JavascriptInterface
        fun getDeviceProfile(): String {
            if (lastKnownWebViewUrl != null && !isTrustedOrigin(lastKnownWebViewUrl)) return "{}"
            return buildDeviceProfileJson().toString()
        }

        @android.webkit.JavascriptInterface
        fun setPlaybackFrameRate(fps: Float): Boolean {
            if (!isTrustedOrigin(lastKnownWebViewUrl) || isActivityDestroyed.get()) return false
            return runOnUiSync {
                if (!isTrustedOrigin(webView.url ?: lastKnownWebViewUrl)) return@runOnUiSync false
                applyPlaybackFrameRateOnUi(fps)
            }
        }

        @android.webkit.JavascriptInterface
        fun resetDisplayFrameRate(): Boolean {
            if (!isTrustedOrigin(lastKnownWebViewUrl) || isActivityDestroyed.get()) return false
            return runOnUiSync {
                if (!isTrustedOrigin(webView.url ?: lastKnownWebViewUrl)) return@runOnUiSync false
                resetDisplayFrameRateOnUi()
            }
        }

        @android.webkit.JavascriptInterface
        fun startVoiceSearch(): Boolean {
            if (!isTrustedOrigin(lastKnownWebViewUrl) || isActivityDestroyed.get()) return false
            return launchVoiceSearch()
        }

        @android.webkit.JavascriptInterface
        fun setCustomLanUrl(url: String): Boolean {
            if (!isTrustedOrigin(lastKnownWebViewUrl) || isActivityDestroyed.get()) return false
            return saveCustomLanUrl(url)
        }

        @android.webkit.JavascriptInterface
        fun getCustomLanUrl(): String {
            if (!isTrustedOrigin(lastKnownWebViewUrl) || isActivityDestroyed.get()) return ""
            return getSavedCustomLanUrl()
        }

        @android.webkit.JavascriptInterface
        fun updateMediaSession(
            title: String,
            subtitle: String,
            isPlaying: Boolean,
            positionMs: Long,
            durationMs: Long
        ) {
            runOnUiIfTrustedOrigin {
                updateMediaSessionOnUi(title, subtitle, isPlaying, positionMs, durationMs)
            }
        }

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
                } catch (_: Exception) { android.util.Log.v("StormMultimedia", "handled"); }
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
                } catch (_: Exception) { android.util.Log.v("StormMultimedia", "handled"); }
            }
        }

        @android.webkit.JavascriptInterface
        fun getAppVersion(): String {
            return getInstalledApkVersion()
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
                if (isLight) "#f8fafc" else "#0a091c"
            }
            val parsedColor = try {
                Color.parseColor(validHex)
            } catch (_: Throwable) {
                Color.parseColor(if (isLight) "#f8fafc" else "#0a091c")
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

    override fun onStart() {
        super.onStart()
        if (::webView.isInitialized && !isActivityDestroyed.get()) {
            try {
                webView.resumeTimers()
                webViewTimersPaused = false
            } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
        }
    }

    override fun onResume() {
        super.onResume()
        hideSystemUI()
        if (::webView.isInitialized && !isActivityDestroyed.get()) {
            try {
                webView.resumeTimers()
                webViewTimersPaused = false
                webView.onResume()
            } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
        }
    }

    override fun onPause() {
        super.onPause()
        if (::webView.isInitialized && !isInPictureInPictureMode) {
            try {
                webView.onPause()
            } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
        }
    }

    override fun onStop() {
        super.onStop()
        if (!isInPictureInPictureMode && !isChangingConfigurations && ::webView.isInitialized && !isActivityDestroyed.get()) {
            try {
                webView.evaluateJavascript(
                    "window.dispatchEvent(new CustomEvent('storm:android-background', { detail: { background: true } }));",
                    null
                )
            } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
            try {
                webView.pauseTimers()
                webViewTimersPaused = true
            } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
        }
    }

    override fun onDestroy() {
        isActivityDestroyed.set(true)
        mainHandler.removeCallbacksAndMessages(null)
        splashOverlay = null
        unregisterAudioDeviceChangeListener()
        destroyInAppSpeechRecognizer()
        try {
            bgIoExecutor.shutdownNow()
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
        try {
            mediaSession?.isActive = false
            mediaSession?.release()
            mediaSession = null
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
        try {
            posterMemoryCache.evictAll()
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
        synchronized(activeProbeThreads) {
            activeProbeThreads.forEach { thread ->
                try { thread.interrupt() } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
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
        } catch (_: Throwable) { android.util.Log.v("StormMultimedia", "handled"); }
        super.onDestroy()
    }
}
