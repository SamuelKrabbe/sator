package br.com.calculadoraspv.sator.ui.navigation

import kotlinx.serialization.Serializable

// Type-safe nav destinations (navigation-compose 2.8+ pattern): each screen is
// a @Serializable class/object passed to navController.navigate(...) instead
// of a string route, so args are checked at compile time.
sealed interface Route {
    @Serializable
    data object Home : Route

    // Example of a destination that takes an argument.
    @Serializable
    data class Detail(val id: String) : Route
}
