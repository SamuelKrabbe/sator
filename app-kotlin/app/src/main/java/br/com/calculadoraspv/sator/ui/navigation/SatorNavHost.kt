package br.com.calculadoraspv.sator.ui.navigation

import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.toRoute

@Composable
fun SatorNavHost(
    modifier: Modifier = Modifier,
    navController: NavHostController = rememberNavController(),
) {
    NavHost(
        navController = navController,
        startDestination = Route.Home,
        modifier = modifier,
    ) {
        composable<Route.Home> {
            // TODO: replace with real home screen
            Text("Home", modifier = Modifier.padding(16.dp))
        }

        composable<Route.Detail> { backStackEntry ->
            val detail = backStackEntry.toRoute<Route.Detail>()
            // TODO: replace with real detail screen
            Text("Detail: ${detail.id}")
        }
    }
}
