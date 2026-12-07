package com.misatv.plugin.mpv

import android.app.Activity
import android.content.pm.ActivityInfo
import android.graphics.Color
import android.view.Surface
import android.view.SurfaceHolder
import android.view.SurfaceView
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
import fr.nextv.libmpv.command
import fr.nextv.libmpv.onSurfaceCreated
import fr.nextv.libmpv.onSurfaceDestroyed
import fr.nextv.libmpv.onSurfaceSizeChanged
import fr.nextv.libmpv.observeProperty
import fr.nextv.libmpv.play
import fr.nextv.libmpv.pause
import fr.nextv.libmpv.setProperty
import fr.nextv.libmpv.setMediaSource
import fr.nextv.libmpv.tracks
import java.io.File
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.ConcurrentHashMap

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
    private var surfaceReady = false
    private var pendingLoad: LoadFileArgs? = null
    private val props = ConcurrentHashMap<String, Any>()

    override fun load(webView: WebView) {
        webView.setBackgroundColor(Color.TRANSPARENT)
        val previous = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, error ->
            log(
                "ERROR",
                "uncaught on ${thread.name}: ${error.javaClass.name}: ${error.message}\n" +
                    error.stackTrace.take(12).joinToString("\n") { "  at $it" },
            )
            previous?.uncaughtException(thread, error)
        }
    }

    /**
     * libmpv-android 不会自动加载 .so；必须先 load 再调官方初始化。
     * 官方 initializeLibMpv() 用 finally 无条件置 initialized=true，首次失败后无法重试，
     * 所以这里先自行 loadLibrary，拿到真实错误再交给官方方法。
     */
    private fun ensureMpvNative() {
        log("INFO", "ensureMpvNative: begin")
        System.loadLibrary("mpv")
        System.loadLibrary("mpv-android")
        LibMpv.initializeLibMpv()
        log("INFO", "ensureMpvNative: done")
    }

    @Command
    fun create(invoke: Invoke) {
        try {
            log("INFO", "create: begin")
            activity.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
            if (player == null) {
                ensureMpvNative()
                // 对齐官方示例：默认 MediaCodecEmbed + MediaCodec，vo 初始为 null，
                // 只有 Surface 创建后才切到 mediacodec_embed，避免 GPU vo 无 Surface 时 native 崩溃。
                val config = MpvConfiguration(playerName = "misatv")
                val p = MpvPlayer(config)
                observeProperties(p)
                p.registerEventListener { event ->
                    val obj = JSObject()
                    obj.put("type", event.javaClass.simpleName)
                    obj.put("raw", event.toString())
                    if (event is LibMpv.Event.PropertyChange) {
                        val value = event.value.toPlainValue()
                        props[event.name] = value
                        // 关键起播属性落盘：loadFile 成功但无画面时，靠这些判断卡在哪一步。
                        when (event.name) {
                            "duration", "time-pos", "pause", "path", "video-params", "track-list" ->
                                log("INFO", "prop ${event.name}=$value")
                        }
                    }
                    when (event) {
                        // mpv 内核的真实错误（demuxer / http / vo）只走 LogMessage，
                        // 不记录它就无法区分「流打不开」和「画面被 WebView 盖住」。
                        // level 数值对齐 LibMpv.LogLevel：Warn=30 / Error=20 / Fatal=10。
                        // 不引用 LogLevel.Warn.nativeValue（AAR 里是 internal，跨模块不可见）。
                        is LibMpv.Event.LogMessage ->
                            if (event.level <= 30) {
                                log("MPV", "L${event.level} ${event.prefix}: ${event.text.take(300)}")
                            }
                        is LibMpv.Event.StartFile -> log("INFO", "mpv StartFile: entry=${event.playlistEntryId}")
                        is LibMpv.Event.EndFile ->
                            log("INFO", "mpv EndFile: reason=${event.reason}, error=${event.error}")
                        is LibMpv.Event.SimpleEvent -> when (event) {
                            LibMpv.Event.SimpleEvent.FileLoaded -> log("INFO", "mpv FileLoaded")
                            LibMpv.Event.SimpleEvent.VideoReconfig -> log("INFO", "mpv VideoReconfig")
                            LibMpv.Event.SimpleEvent.AudioReconfig -> log("INFO", "mpv AudioReconfig")
                            LibMpv.Event.SimpleEvent.PlaybackRestart -> log("INFO", "mpv PlaybackRestart")
                            else -> Unit
                        }
                        else -> Unit
                    }
                    trigger("event", obj)
                }
                player = p
                log("INFO", "create: player ready")
            }
            attachSurfaceView()
            invoke.resolve()
        } catch (e: Throwable) {
            log("ERROR", "create failed: ${e.javaClass.name}: ${e.message}")
            invoke.reject("mpv create failed: ${e.message}")
        }
    }

    @Command
    fun loadFile(invoke: Invoke) {
        val args = invoke.parseArgs(LoadFileArgs::class.java)
        try {
            if (!surfaceReady || player == null) {
                log("INFO", "loadFile: queued until surface ready (${args.url.take(160)})")
                pendingLoad = args
                invoke.resolve()
                return
            }
            doLoadFile(args.url, args.headers.orEmpty())
            invoke.resolve()
        } catch (e: Throwable) {
            log("ERROR", "loadFile failed: ${e.javaClass.name}: ${e.message}")
            invoke.reject("mpv loadfile failed: ${e.message}")
        }
    }

    private fun doLoadFile(url: String, headers: Map<String, String>) {
        val p = player ?: return
        val cleanUrl = url.trim()
        if (cleanUrl.isEmpty()) {
            log("ERROR", "loadFile: empty url")
            return
        }
        if (headers.isNotEmpty()) {
            val headerString = headers.entries.joinToString("\r\n") { (k, v) ->
                "${sanitize(k)}: ${sanitize(v)}"
            } + "\r\n"
            checkResult("http-header-fields", p.setProperty("http-header-fields", headerString))
        } else {
            checkResult("http-header-fields", p.setProperty("http-header-fields", ""))
        }
        log("INFO", "loadFile: ${cleanUrl.take(240)}")
        val result = p.setMediaSource(url = cleanUrl)
        if (result != LibMpv.Result.Success) {
            log("ERROR", "loadFile returned $result")
        }
    }

    private fun sanitize(value: String): String =
        value.replace(Regex("[\\r\\n]+"), " ").trim()

    private fun checkResult(name: String, result: LibMpv.Result) {
        if (result != LibMpv.Result.Success) {
            log("ERROR", "$name returned $result")
        }
    }

    @Command
    fun play(invoke: Invoke) {
        try {
            player?.play()
            invoke.resolve()
        } catch (e: Throwable) {
            log("ERROR", "play failed: ${e.message}")
            invoke.reject(e.message)
        }
    }

    @Command
    fun pause(invoke: Invoke) {
        try {
            player?.pause()
            invoke.resolve()
        } catch (e: Throwable) {
            log("ERROR", "pause failed: ${e.message}")
            invoke.reject(e.message)
        }
    }

    @Command
    fun seek(invoke: Invoke) {
        val args = invoke.parseArgs(SeekArgs::class.java)
        try {
            val p = player ?: throw IllegalStateException("player not created")
            checkResult(
                "seek",
                p.command(arrayOf<String?>("seek", args.seconds.toString(), "relative")),
            )
            invoke.resolve()
        } catch (e: Throwable) {
            log("ERROR", "seek failed: ${e.message}")
            invoke.reject(e.message)
        }
    }

    @Command
    fun setRate(invoke: Invoke) {
        val args = invoke.parseArgs(RateArgs::class.java)
        try {
            val p = player ?: throw IllegalStateException("player not created")
            checkResult("speed", p.setProperty("speed", args.rate))
            invoke.resolve()
        } catch (e: Throwable) {
            log("ERROR", "setRate failed: ${e.message}")
            invoke.reject(e.message)
        }
    }

    @Command
    fun setVolume(invoke: Invoke) {
        val args = invoke.parseArgs(VolumeArgs::class.java)
        try {
            val p = player ?: throw IllegalStateException("player not created")
            checkResult("volume", p.setProperty("volume", args.volume))
            invoke.resolve()
        } catch (e: Throwable) {
            log("ERROR", "setVolume failed: ${e.message}")
            invoke.reject(e.message)
        }
    }

    @Command
    fun destroy(invoke: Invoke) {
        try {
            log("INFO", "destroy: begin")
            val p = player
            surfaceView?.holder?.removeCallback(surfaceCallback)
            surfaceView?.let { (it.parent as? ViewGroup)?.removeView(it) }
            surfaceView = null
            surfaceReady = false
            pendingLoad = null
            p?.onSurfaceDestroyed()
            p?.release()
            player = null
            props.clear()
            activity.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
            log("INFO", "destroy: done")
            invoke.resolve()
        } catch (e: Throwable) {
            log("ERROR", "destroy failed: ${e.message}")
            invoke.reject(e.message)
        }
    }

    /** 一次性读取播放状态：从 mpv 属性观察缓存中取值。 */
    @Command
    fun getState(invoke: Invoke) {
        try {
            val obj = JSObject()
            obj.put("timePos", props["time-pos"] as? Double ?: 0.0)
            obj.put("duration", props["duration"] as? Double ?: 0.0)
            obj.put("paused", props["pause"] as? Boolean ?: false)
            obj.put("eofReached", props["eof-reached"] as? Boolean ?: false)
            obj.put("path", props["path"] as? String ?: "")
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
            val value = props[args.key]
            obj.put("value", value?.toString() ?: "")
            invoke.resolve(obj)
        } catch (e: Throwable) {
            invoke.reject(e.message)
        }
    }

    @Command
    fun setProperty(invoke: Invoke) {
        val args = invoke.parseArgs(PropertyArgs::class.java)
        try {
            val p = player ?: throw IllegalStateException("player not created")
            checkResult(args.key, p.setProperty(args.key, args.value ?: ""))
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
            player?.tracks?.forEach { track ->
                val obj = org.json.JSONObject()
                when (track) {
                    is LibMpv.Track.Video -> {
                        obj.put("id", track.id.toLong())
                        obj.put("kind", "video")
                        obj.put("title", "视频 ${track.id} (${track.width}x${track.height})")
                        obj.put("lang", "")
                        obj.put("selected", track.selected)
                        obj.put("external", false)
                    }
                    is LibMpv.Track.Audio -> {
                        obj.put("id", track.id.toLong())
                        obj.put("kind", "audio")
                        obj.put("title", track.name.ifBlank { "音轨 ${track.id}" })
                        obj.put("lang", "")
                        obj.put("selected", track.selected)
                        obj.put("external", false)
                    }
                    is LibMpv.Track.Text -> {
                        obj.put("id", track.id.toLong())
                        obj.put("kind", "sub")
                        obj.put("title", track.name.ifBlank { "字幕 ${track.id}" })
                        obj.put("lang", track.lang ?: "")
                        obj.put("selected", track.selected)
                        obj.put("external", false)
                    }
                }
                arr.put(obj)
            }
            val result = JSObject()
            result.put("tracks", arr)
            invoke.resolve(result)
        } catch (e: Throwable) {
            log("ERROR", "tracks failed: ${e.message}")
            invoke.reject(e.message)
        }
    }

    /** 加载外挂字幕。 */
    @Command
    fun addSubtitle(invoke: Invoke) {
        val args = invoke.parseArgs(SubtitleArgs::class.java)
        try {
            val p = player ?: throw IllegalStateException("player not created")
            checkResult(
                "sub-add",
                p.command(
                    arrayOf<String?>(
                        "sub-add", args.url, "select", args.title ?: "", args.lang ?: "",
                    ),
                ),
            )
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
            val p = player ?: throw IllegalStateException("player not created")
            checkResult("screenshot-directory", p.setProperty("screenshot-directory", dir))
            checkResult("screenshot-format", p.setProperty("screenshot-format", "jpg"))
            checkResult("screenshot", p.command(arrayOf<String?>("screenshot")))
            val obj = JSObject()
            obj.put("path", dir)
            invoke.resolve(obj)
        } catch (e: Throwable) {
            invoke.reject(e.message)
        }
    }

    private fun observeProperties(p: MpvPlayer) {
        p.observeProperty("time-pos", LibMpv.Format.Double)
        p.observeProperty("duration", LibMpv.Format.Double)
        p.observeProperty("pause", LibMpv.Format.Flag)
        p.observeProperty("eof-reached", LibMpv.Format.Flag)
        p.observeProperty("path", LibMpv.Format.String)
    }

    private fun LibMpv.Value.toPlainValue(): Any = when (this) {
        is LibMpv.Value.MpvNone -> ""
        is LibMpv.Value.MpvString -> value
        is LibMpv.Value.MpvDouble -> value.toDouble()
        is LibMpv.Value.MpvLong -> value
        is LibMpv.Value.MpvBoolean -> value
    }

    private val surfaceCallback = object : SurfaceHolder.Callback {
        override fun surfaceCreated(holder: SurfaceHolder) {
            log("INFO", "surfaceCreated")
            player?.onSurfaceCreated(holder.surface)
            surfaceReady = true
            pendingLoad?.let { doLoadFile(it.url, it.headers.orEmpty()) }
            pendingLoad = null
        }

        override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {
            player?.onSurfaceSizeChanged(width, height)
        }

        override fun surfaceDestroyed(holder: SurfaceHolder) {
            log("INFO", "surfaceDestroyed")
            surfaceReady = false
            player?.onSurfaceDestroyed()
        }
    }

    private fun attachSurfaceView() {
        if (surfaceView != null) return
        val view = SurfaceView(activity)
        // 对齐 libmpv-android 官方示例 PlayerView：SurfaceView 用默认 OPAQUE 格式。
        // mediacodec_embed VO 把视频帧直接送进 MediaCodec 的 Surface，透明格式
        // （RGBA_8888 + alpha）会让画面渲染成黑屏 —— 这正是「loadFile 成功但没画面」
        // 的根因之一。ZOrderOnTop=false 让它垫在 WebView 下，WebView 透明区即可见。
        view.setZOrderOnTop(false)

        val decor = activity.window.decorView as ViewGroup
        val params = FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT,
        )
        decor.addView(view, 0, params)
        view.holder.addCallback(surfaceCallback)
        surfaceView = view
    }

    /** 与 Rust 运行日志同目录同格式，native 崩溃前也能留下最后一步。 */
    private fun log(level: String, message: String) {
        try {
            val zone = TimeZone.getTimeZone("Asia/Shanghai")
            val stamp = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.getDefault()).apply {
                timeZone = zone
            }.format(java.util.Date())
            val date = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).apply {
                timeZone = zone
            }.format(java.util.Date())
            val dir = File(activity.applicationInfo.dataDir, "logs")
            if (!dir.exists()) dir.mkdirs()
            File(dir, "misatv-$date.log").appendText("$stamp [$level] [mpv] $message\n")
            val cutoff = System.currentTimeMillis() - 7L * 24 * 60 * 60 * 1000
            dir.listFiles { f -> f.name.startsWith("misatv-") && f.name.endsWith(".log") }
                ?.filter { it.lastModified() < cutoff }
                ?.forEach { it.delete() }
        } catch (_: Throwable) {
            // 日志失败不能影响播放
        }
    }
}
