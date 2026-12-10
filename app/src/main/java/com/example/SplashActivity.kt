package com.example

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.widget.VideoView
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.example.ui.theme.ARControlLotesTheme

/**
 * SplashActivity
 * Pantalla de introducción oficial para AR CONTROL LOTES.
 * Reproduce el video de presentación oficial en pantalla completa (res/raw/app_intro_animation.mp4)
 * y navega automáticamente a MainActivity al finalizar la reproducción.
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
    if (!isFinishing) {
      val intent = Intent(this, MainActivity::class.java)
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
  val videoUri = remember {
    Uri.parse("android.resource://${context.packageName}/${R.raw.app_intro_animation}")
  }

  Box(
    modifier = Modifier
      .fillMaxSize()
      .background(Color(0xFF030712))
      .testTag("splash_screen_container")
  ) {
    AndroidView(
      factory = { ctx ->
        VideoView(ctx).apply {
          setVideoURI(videoUri)
          setOnCompletionListener {
            onVideoFinished()
          }
          setOnErrorListener { _, _, _ ->
            // En caso de error o incompatibilidad de códec, continuar a la app principal
            onVideoFinished()
            true
          }
          start()
        }
      },
      modifier = Modifier
        .fillMaxSize()
        .testTag("splash_video_view")
    )

    // Botón de salto opcional para acceso rápido
    Surface(
      color = Color(0x66000000),
      shape = RoundedCornerShape(20.dp),
      modifier = Modifier
        .align(Alignment.TopEnd)
        .statusBarsPadding()
        .padding(top = 16.dp, end = 20.dp)
    ) {
      TextButton(
        onClick = onVideoFinished,
        modifier = Modifier.testTag("btn_skip_splash")
      ) {
        Text(
          text = "Saltar ▶",
          color = Color(0xFF00F5FF),
          fontWeight = FontWeight.Bold,
          fontSize = 13.sp
        )
      }
    }
  }
}
