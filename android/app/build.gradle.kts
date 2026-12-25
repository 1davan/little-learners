plugins { id("com.android.application"); id("org.jetbrains.kotlin.android") }

android {
    namespace = "com.family.littlelearners"
    compileSdk = 34
    defaultConfig {
        applicationId = "com.family.littlelearners"
        minSdk = 26
        targetSdk = 34
        versionCode = 180
        versionName = "1.8.0"
    }
    // the game itself: the same files the desktop app ships
    sourceSets["main"].assets.srcDirs("../../app")
    androidResources { ignoreAssetsPattern = "main.js.map:.DS_Store:.*" }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}
dependencies {
    implementation("androidx.activity:activity-ktx:1.9.0")
    implementation("androidx.webkit:webkit:1.11.0")
}
