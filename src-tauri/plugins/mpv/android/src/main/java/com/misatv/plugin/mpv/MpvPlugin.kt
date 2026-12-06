package com.misatv.plugin.mpv

import android.app.Activity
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

@TauriPlugin
class MpvPlugin(private val activity: Activity) : Plugin(activity) {

    private var player: MpvPlayer? = null
    private var surfaceView: SurfaceView? = null

    override fun load(webView: WebView) {
        // libmpv 的 Surface 必须位于 WebView 之下，WebView 本身透明。
        webView.setBackgroundColor(Color.TRANSPARENT)
    }

    @Command
    fun create(invoke: Invoke) {
        try {
            if (player == null) {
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
            invoke.resolve()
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

    private fun jniAttach(surface: Surface) {
        val target = jni() ?: return
        target.javaClass.getMethod("attachSurface", Surface::class.java).invoke(target, surface)
    }

    private fun jniDetach() {
        val target = jni() ?: return
        target.javaClass.getMethod("detachSurface").invoke(target)
    }
}
