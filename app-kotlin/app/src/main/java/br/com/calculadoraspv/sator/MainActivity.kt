package br.com.calculadoraspv.sator

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Scaffold
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import br.com.calculadoraspv.sator.ui.navigation.SatorNavHost
import br.com.calculadoraspv.sator.ui.theme.SatorTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            App()
        }
    }
}

@Composable
fun App() {
    SatorTheme {
        Scaffold(modifier = Modifier.fillMaxSize()) { innerPadding ->
            SatorNavHost(modifier = Modifier.padding(innerPadding))
        }
    }
}