package com.misatv.plugin.mpv

import android.app.Activity
import android.content.pm.ActivityInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.view.Surface
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.View
import android.view.ViewGroup
import android.webkit.WebView
import android.widget.FrameLayout
import app.tauri.annotation.Command
import app.tauri.annotation.InvokeArg
import app.tauri.annotation.TauriPlugin
import app.tauri.plugin.Invoke
import app.tauri.plugin.JSObject
import app.tauri.plugin.Plugin
import fr.nextv.libmpv.LibMpv
import fr.nextv.libmpv.MpvConfiguration
import fr.nextv.libmpv.MpvPlayer

@InvokeArg
class LoadFileArgs {
    lateinit var url: String
    var headers: Map<String, String>? = null
}

@InvokeArg
class SeekArgs {
    var seconds: Double = 0.0
}

@InvokeArg
class RateArgs {
    var rate: Double = 1.0
}

@InvokeArg
class VolumeArgs {
    var volume: Double = 100.0
}

@InvokeArg
class PropertyArgs {
    lateinit var key: String
    var value: String? = null
}

@InvokeArg
class SubtitleArgs {
    lateinit var url: String
    var title: String? = null
    var lang: String? = null
}

@TauriPlugin
class MpvPlugin(private val activity: Activity) : Plugin(activity) {

    private var player: MpvPlayer? = null
    private var surfaceView: SurfaceView? = null

    override fun load(webView: WebView) {
        // libmpv 的 Surface 必须位于 WebView 之下，WebView 本身透明。
        webView.setBackgroundColor(Color.TRANSPARENT)
    }

    /**
     * libmpv-android 的示例在 Activity.init 里显式调用 LibMpv.initializeLibMpv()，
     * 库本身不会自动加载 .so。漏掉这步时 MpvPlayer 构造会抛
     * “No implementation found for LibMpv.createMpvHandle”。
     *
     * 先自行 System.loadLibrary 再调官方初始化：官方实现用 finally 无条件把
     * initialized 置 true，一旦首次加载失败将无法重试；自己加载能拿到真实错误。
     */
    private fun ensureMpvNative() {
        System.loadLibrary("mpv")
        System.loadLibrary("mpv-android")
        LibMpv.initializeLibMpv()
    }

    @Command
    fun create(invoke: Invoke) {
        try {
            // 播放器以横屏呈现（对齐上游 MisaTV 播放体验）；退出时由 destroy 恢复。
            activity.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
            if (player == null) {
                ensureMpvNative()
                val config = MpvConfiguration(
                    playerName = "misatv",
                    otherOptions = mapOf(
                        "vo" to "gpu",
                        "force-window" to "yes",
                        "keep-open" to "yes",
                        "osc" to "no",
                        "input-default-bindings" to "no",
                    ),
                )
                val p = MpvPlayer(config)
                p.registerEventListener { event ->
                    val obj = JSObject()
                    obj.put("type", event.javaClass.simpleName)
                    obj.put("raw", event.toString())
                    trigger("event", obj)
                }
                player = p
            }
            attachSurfaceView()
            invoke.resolve()
        } catch (e: Throwable) {
            invoke.reject("mpv create failed: ${e.message}")
        }
    }

    @Command
    fun loadFile(invoke: Invoke) {
        val args = invoke.parseArgs(LoadFileArgs::class.java)
        try {
            val headers = args.headers.orEmpty()
            val options = mutableListOf<String>()
            if (headers.isNotEmpty()) {
                val headerString = headers.entries.joinToString("\r\n") { "${it.key}: ${it.value}" } + "\r\n"
                options += "http-header-fields=$headerString"
            }
            if (options.isEmpty()) {
                jniCommand(arrayOf("loadfile", args.url, "replace"))
            } else {
                jniCommand(arrayOf("loadfile", args.url, "replace") + options)
            }
            invoke.resolve()
        } catch (e: Throwable) {
            invoke.reject("mpv loadfile failed: ${e.message}")
        }
    }

    @Command
    fun play(invoke: Invoke) {
        try {
            jniSetString("pause", "no")
            invoke.resolve()
        } catch (e: Throwable) {
            invoke.reject(e.message)
        }
    }

    @Command
    fun pause(invoke: Invoke) {
        try {
            jniSetString("pause", "yes")
            invoke.resolve()
        } catch (e: Throwable) {
            invoke.reject(e.message)
        }
    }

    @Command
    fun seek(invoke: Invoke) {
        val args = invoke.parseArgs(SeekArgs::class.java)
        try {
            jniCommand(arrayOf("seek", args.seconds.toString(), "relative"))
            invoke.resolve()
        } catch (e: Throwable) {
            invoke.reject(e.message)
        }
    }

    @Command
    fun setRate(invoke: Invoke) {
        val args = invoke.parseArgs(RateArgs::class.java)
        try {
            jniSetDouble("speed", args.rate)
            invoke.resolve()
        } catch (e: Throwable) {
            invoke.reject(e.message)
        }
    }

    @Command
    fun setVolume(invoke: Invoke) {
        val args = invoke.parseArgs(VolumeArgs::class.java)
        try {
            jniSetDouble("volume", args.volume)
            invoke.resolve()
        } catch (e: Throwable) {
            invoke.reject(e.message)
        }
    }

    @Command
    fun destroy(invoke: Invoke) {
        try {
            surfaceView?.holder?.surface?.let { jniDetach() }
            surfaceView?.let { (it.parent as? ViewGroup)?.removeView(it) }
            surfaceView = null
            player?.release()
            player = null
            activity.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
            invoke.resolve()
        } catch (e: Throwable) {
            invoke.reject(e.message)
        }
    }

    /** 一次性读取播放状态：时间、时长、暂停、EOF、当前路径。 */
    @Command
    fun getState(invoke: Invoke) {
        try {
            val obj = JSObject()
            obj.put("timePos", jniGetDouble("time-pos", 0.0))
            obj.put("duration", jniGetDouble("duration", 0.0))
            obj.put("paused", jniGetBool("pause", false))
            obj.put("eofReached", jniGetBool("eof-reached", false))
            obj.put("path", jniGetString("path", ""))
            invoke.resolve(obj)
        } catch (e: Throwable) {
            invoke.reject(e.message)
        }
    }

    @Command
    fun getProperty(invoke: Invoke) {
        val args = invoke.parseArgs(PropertyArgs::class.java)
        try {
            val obj = JSObject()
            obj.put("value", jniGetString(args.key, ""))
            invoke.resolve(obj)
        } catch (e: Throwable) {
            invoke.reject(e.message)
        }
    }

    @Command
    fun setProperty(invoke: Invoke) {
        val args = invoke.parseArgs(PropertyArgs::class.java)
        try {
            jniSetString(args.key, args.value ?: "")
            invoke.resolve()
        } catch (e: Throwable) {
            invoke.reject(e.message)
        }
    }

    /** 返回 track-list 解析出的音轨/字幕/视频轨列表。 */
    @Command
    fun tracks(invoke: Invoke) {
        try {
            val arr = org.json.JSONArray()
            val count = jniGetInt("track-list/count", 0)
            for (i in 0 until count) {
                fun s(prop: String) = jniGetString("track-list/$i/$prop", "")
                fun b(prop: String) = jniGetBool("track-list/$i/$prop", false)
                val obj = org.json.JSONObject()
                obj.put("id", jniGetInt("track-list/$i/id", 0).toLong())
                obj.put("kind", s("type"))
                obj.put("title", s("title"))
                obj.put("lang", s("lang"))
                obj.put("selected", b("selected"))
                obj.put("external", b("external"))
                arr.put(obj)
            }
            val result = JSObject()
            result.put("tracks", arr)
            invoke.resolve(result)
        } catch (e: Throwable) {
            invoke.reject(e.message)
        }
    }

    /** 加载外挂字幕。 */
    @Command
    fun addSubtitle(invoke: Invoke) {
        val args = invoke.parseArgs(SubtitleArgs::class.java)
        try {
            jniCommand(arrayOf("sub-add", args.url, "select", args.title ?: "", args.lang ?: ""))
            invoke.resolve()
        } catch (e: Throwable) {
            invoke.reject(e.message)
        }
    }

    /** 截图，返回落盘路径。 */
    @Command
    fun screenshot(invoke: Invoke) {
        try {
            val dir = activity.getExternalFilesDir("screenshots")?.absolutePath
                ?: activity.cacheDir.absolutePath
            jniSetString("screenshot-directory", dir)
            jniSetString("screenshot-format", "jpg")
            jniCommand(arrayOf("screenshot"))
            val obj = JSObject()
            obj.put("path", dir)
            invoke.resolve(obj)
        } catch (e: Throwable) {
            invoke.reject(e.message)
        }
    }

    private fun attachSurfaceView() {
        if (surfaceView != null) return
        val view = SurfaceView(activity)
        view.setZOrderOnTop(false)
        view.holder.setFormat(PixelFormat.TRANSPARENT)

        val decor = activity.window.decorView as ViewGroup
        val params = FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT,
        )
        decor.addView(view, 0, params)

        view.holder.addCallback(object : SurfaceHolder.Callback {
            override fun surfaceCreated(holder: SurfaceHolder) {
                jniAttach(holder.surface)
                jniSetString("force-window", "yes")
            }

            override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {
                jniSetString("android-surface-size", "${width}x${height}")
            }

            override fun surfaceDestroyed(holder: SurfaceHolder) {
                jniDetach()
            }
        })
        surfaceView = view
    }

    /** MpvPlayer.nativePlayer 是 Kotlin internal，用反射取字节码里的公开 getter。 */
    private fun jni(): Any? {
        val p = player ?: return null
        return try {
            p.javaClass.getMethod("getNativePlayer\$libmpv_android_release").invoke(p)
        } catch (e: Throwable) {
            null
        }
    }

    private fun jniCommand(parts: Array<String>) {
        val target = jni() ?: return
        val method = target.javaClass.getMethod(
            "sendCommand",
            arrayOf<String>()::class.java,
        )
        method.invoke(target, parts)
    }

    private fun jniSetString(key: String, value: String) {
        val target = jni() ?: return
        target.javaClass.getMethod(
            "setPropertyString",
            String::class.java,
            String::class.java,
        ).invoke(target, key, value)
    }

    private fun jniSetDouble(key: String, value: Double) {
        val target = jni() ?: return
        target.javaClass.getMethod(
            "setPropertyDouble",
            String::class.java,
            java.lang.Double.TYPE,
        ).invoke(target, key, value)
    }

    private fun jniGetString(key: String, fallback: String): String {
        val target = jni() ?: return fallback
        return try {
            (target.javaClass.getMethod("getPropertyString", String::class.java)
                .invoke(target, key) as? String) ?: fallback
        } catch (e: Throwable) { fallback }
    }

    private fun jniGetDouble(key: String, fallback: Double): Double {
        val target = jni() ?: return fallback
        return try {
            (target.javaClass.getMethod("getPropertyDouble", String::class.java)
                .invoke(target, key) as? Number)?.toDouble() ?: fallback
        } catch (e: Throwable) { fallback }
    }

    private fun jniGetInt(key: String, fallback: Int): Int {
        val target = jni() ?: return fallback
        return try {
            (target.javaClass.getMethod("getPropertyInt", String::class.java)
                .invoke(target, key) as? Number)?.toInt() ?: fallback
        } catch (e: Throwable) { fallback }
    }

    private fun jniGetBool(key: String, fallback: Boolean): Boolean {
        val target = jni() ?: return fallback
        return try {
            (target.javaClass.getMethod("getPropertyBoolean", String::class.java)
                .invoke(target, key) as? Boolean) ?: fallback
        } catch (e: Throwable) { fallback }
    }

    private fun jniAttach(surface: Surface) {
        val target = jni() ?: return
        target.javaClass.getMethod("attachSurface", Surface::class.java).invoke(target, surface)
    }

    private fun jniDetach() {
        val target = jni() ?: return
        target.javaClass.getMethod("detachSurface").invoke(target)
    }
}
