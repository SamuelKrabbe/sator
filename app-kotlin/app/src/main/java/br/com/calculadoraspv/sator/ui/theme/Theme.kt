package br.com.calculadoraspv.sator.ui.theme

import android.app.Activity
import android.os.Build
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.dynamicDarkColorScheme
import androidx.compose.material3.dynamicLightColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext

// Semantic mapping mirrors app/src/theme.ts's light/dark semantic tokens
// (bg, surface, text, muted, border, primary, danger).
private val DarkColorScheme = darkColorScheme(
    primary = Pasture400,
    onPrimary = Gray900,
    error = Danger400,
    onError = Gray900,
    background = Gray900,
    onBackground = Gray100,
    surface = Gray800,
    onSurface = Gray100,
    onSurfaceVariant = Gray400,
    outline = Gray700,
    outlineVariant = Gray700,
)

private val LightColorScheme = lightColorScheme(
    primary = Pasture600,
    onPrimary = Color.White,
    error = Danger600,
    onError = Color.White,
    background = Color.White,
    onBackground = Gray800,
    surface = Color.White,
    onSurface = Gray800,
    onSurfaceVariant = Gray500,
    outline = Gray200,
    outlineVariant = Gray200,
)

@Composable
fun SatorTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    // Off by default: dynamic color replaces the brand palette below with
    // wallpaper-derived colors, which would defeat matching app/src/theme.ts.
    dynamicColor: Boolean = false,
    content: @Composable () -> Unit
) {
    val colorScheme = when {
        dynamicColor && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S -> {
            val context = LocalContext.current
            if (darkTheme) dynamicDarkColorScheme(context) else dynamicLightColorScheme(context)
        }

        darkTheme -> DarkColorScheme
        else -> LightColorScheme
    }

    MaterialTheme(
        colorScheme = colorScheme,
        typography = Typography,
        content = content
    )
}