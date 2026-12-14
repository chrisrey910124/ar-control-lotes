package com.example

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.Gravity
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.VideoView
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.example.ui.theme.ARControlLotesTheme
import kotlinx.coroutines.delay

/**
 * SplashActivity
 * Pantalla de introducción oficial obligatoria para AR CONTROL LOTES.
 * Reproduce app_intro_animation.mp4 completo desde el segundo 0 hasta su finalización (sin botón de saltar),
 * reinicia limpiamente al volver de segundo plano para evitar bloqueos y navega a MainActivity (Login).
 */
class SplashActivity : ComponentActivity() {

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()

    setContent {
      ARControlLotesTheme {
        IntroSplashScreen(
          onVideoFinished = {
            navigateToMain()
          }
        )
      }
    }
  }

  private fun navigateToMain() {
    if (!isFinishing && !isDestroyed) {
      val intent = Intent(this, MainActivity::class.java).apply {
        addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP)
      }
      startActivity(intent)
      finish()
    }
  }
}

@Composable
fun IntroSplashScreen(
  onVideoFinished: () -> Unit
) {
  val context = LocalContext.current
  val lifecycleOwner = LocalLifecycleOwner.current
  val videoUri = remember {
    Uri.parse("android.resource://${context.packageName}/${R.raw.app_intro_animation}")
  }
  var finished by remember { mutableStateOf(false) }
  var videoViewRef by remember { mutableStateOf<VideoView?>(null) }

  fun completeOnce() {
    if (!finished) {
      finished = true
      onVideoFinished()
    }
  }

  // Watchdog de seguridad para evitar bloqueo permanente si el códec de video falla en segundo plano
  LaunchedEffect(Unit) {
    delay(12_000L)
    completeOnce()
  }

  // Reanudación limpia si el usuario cambia de aplicación o gira la pantalla durante la intro
  DisposableEffect(lifecycleOwner) {
    val observer = LifecycleEventObserver { _, event ->
      val vv = videoViewRef
      when (event) {
        Lifecycle.Event.ON_RESUME -> {
          if (!finished && vv != null && !vv.isPlaying) {
            try {
              vv.seekTo(0)
              vv.start()
            } catch (_: Exception) {
              completeOnce()
            }
          }
        }
        Lifecycle.Event.ON_PAUSE -> {
          try {
            if (vv?.isPlaying == true) {
              vv.pause()
            }
          } catch (_: Exception) { }
        }
        else -> Unit
      }
    }
    lifecycleOwner.lifecycle.addObserver(observer)
    onDispose {
      lifecycleOwner.lifecycle.removeObserver(observer)
    }
  }

  Box(
    modifier = Modifier
      .fillMaxSize()
      .background(Color(0xFF030712))
      .testTag("splash_screen_container")
  ) {
    AndroidView(
      factory = { ctx ->
        val container = FrameLayout(ctx).apply {
          layoutParams = ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
          )
          setBackgroundColor(android.graphics.Color.parseColor("#030712"))
        }
        val vv = VideoView(ctx).apply {
          layoutParams = FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT,
            Gravity.CENTER
          )
          setVideoURI(videoUri)
          setOnPreparedListener { mp ->
            mp.isLooping = false
            if (!finished) {
              seekTo(0)
              start()
            }
          }
          setOnCompletionListener {
            completeOnce()
          }
          setOnErrorListener { _, _, _ ->
            completeOnce()
            true
          }
        }
        videoViewRef = vv
        container.addView(vv)
        container
      },
      modifier = Modifier
        .fillMaxSize()
        .testTag("splash_video_view")
    )
  }
}
