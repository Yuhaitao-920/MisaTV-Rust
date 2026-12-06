# 宿主侧 catvod 桩类由加固壳 jar 反射使用，必须保名
-keep class com.github.catvod.crawler.** { *; }
-keep class com.misatv.plugin.spider.** { *; }
-keep class com.github.catvod.spider.** { *; }
-dontwarn okhttp3.**
