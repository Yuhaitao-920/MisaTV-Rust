import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.library")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.misatv.plugin.spider"
    compileSdk = 36

    defaultConfig {
        minSdk = 24
        consumerProguardFiles("consumer-rules.pro")
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_1_8
        targetCompatibility = JavaVersion.VERSION_1_8
    }

    buildTypes {
        getByName("release") {
            isMinifyEnabled = false
        }
    }
}

kotlin {
    compilerOptions {
        jvmTarget = JvmTarget.JVM_1_8
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.annotation:annotation:1.7.1")
    // 加固壳解密出的真实蜘蛛引用 okhttp3，版本必须与 TVBox 宿主一致（3.12.x）；
    // 4.x 改了 RequestBody.create 等签名，会 NoSuchMethodError。主 app 也会注入同一版本。
    implementation("com.squareup.okhttp3:okhttp:3.12.13")
    implementation(project(":tauri-android"))
}
