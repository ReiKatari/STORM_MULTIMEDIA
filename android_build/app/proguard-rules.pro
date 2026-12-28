# Proguard rules for STORM MULTIMEDIA
-keepattributes *Annotation*,JavascriptInterface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.reikatari.stormmultimedia.** { *; }
