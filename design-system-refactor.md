# SATOR UI/UX & Design System Refactoring

You are a Staff Frontend Engineer, Design Systems Engineer, and UX Engineer.

Your task is to refactor the UI of the entire project using **Chakra UI v3**, following the principles of:

* Material Design 3 (principles only, not visual cloning)
* Google UX Guidelines
* WCAG 2.2 AA Accessibility
* Modern SaaS design systems
* Responsive-first development
* Clean component architecture

The project contains two PWAs:

* `admin/`
* `app/`

They **serve different audiences and devices**, so optimize each accordingly while keeping a consistent design language.

---

## Critical Boundaries

Do **NOT** change:

* business logic
* API calls
* routing
* authentication
* permissions
* validation rules
* application behavior

Only improve:

* UI
* UX
* consistency
* accessibility
* responsiveness
* component architecture
* maintainability

---

## Different Priorities

### admin/

This PWA is **desktop-first**.

Target users:

* administrators
* office workers

Optimize primarily for:

* 1440px
* 1920px
* ultrawide monitors

Tablet support is welcome. Mobile support is secondary.

Use layouts that maximize productivity and support high information density.

### app/

This PWA is **mobile-first**.

This application will be used almost entirely on smartphones from many manufacturers.

Optimize first for:

* Android phones
* iPhones
* small, medium, and large screens

Only after the mobile experience is excellent should the layout expand to tablets and desktop. Assume users are outdoors, using touch interaction.

Prioritize:

* large touch targets
* readability
* simple navigation
* minimal cognitive load

---

## Design System & Chakra UI v3 Architecture

Create a complete design system configured at the root of Chakra UI v3.

Standardize:

* colors
* typography
* spacing (including safe-area mappings)
* border radius
* shadows
* elevations
* animations
* breakpoints
* icon sizes
* component variants
* layout rules

### Semantic Tokens

Define the `semanticTokens` config at the root. Avoid hardcoded colors (e.g., no `blue.500`). Create mappings that transition seamlessly between Light and Dark mode, such as:

* `primary.DEFAULT`, `primary.hover`, `primary.active`
* `secondary`
* `success`, `warning`, `danger`, `info`
* `background`
* `surface`, `surface.elevated`
* `border`
* `text.primary`, `text.secondary`, `text.muted`

Every component must consume these semantic tokens.

### Typography & Spacing

*   **Typography:** Create a consistent scale (Display, Headline, Title, Body, Label, Caption). Avoid arbitrary font sizes.
*   **Spacing:** Use an 8px spacing system. Remove arbitrary margins/paddings to create consistent vertical rhythm. Map CSS environment variables (e.g., `env(safe-area-inset-bottom)`) directly into Chakra spacing tokens for mobile layout safety.
*   **Radius & Shadows:** Standardize border radius globally. Create elevation levels (card, popover, dialog, drawer) using shadows.

---

## Components

Identify repeated UI and create reusable components. Use Chakra v3's `defineSlotRecipe` for complex, multi-part components to ensure internal sub-elements stay perfectly synced with SATOR's spacing and typography.

Examples:

*   SatorButton, SatorInput, SatorTextarea, SatorSelect
*   SatorCard, ActionCard, StatCard (using `defineSlotRecipe`)
*   SatorDialog, SatorBadge
*   PageHeader, PageContainer, Section
*   SearchBar, FormField
*   EmptyState, LoadingState, ErrorState

### Forms

Standardize every form. Inputs must have consistent:

*   labels and helper text
*   errors and validation feedback
*   required indicators
*   disabled and loading states

### Tables

Create a consistent table system using `defineSlotRecipe`. Include:

*   sorting, filtering, searching, and pagination
*   loading and empty states
*   row actions
*   **Compact Variant:** Include a `size="sm"` or `size="compact"` variant to support high data density for `admin/` power users.

### Navigation

Standardize:

*   sidebar and top bar
*   breadcrumbs and page headers
*   menus and drawers

---

## Feedback & Motion

*   **Feedback:** Every user action must provide feedback using Toasts, Dialogs, Skeletons, Progress bars, or Loading indicators. Never leave users guessing.
*   **Motion:** Keep animations subtle (150–250ms transitions). Use motion only to communicate state changes.

---

## Accessibility & Responsiveness

Review the entire project to guarantee:

*   keyboard navigation and visible focus
*   ARIA attributes and screen reader support
*   sufficient contrast (Light/Dark mode)
*   touch-friendly controls (minimum 44–48px targets on mobile)

Ensure no broken colors or unreadable text in Dark Mode.

---

## Mobile Platform Navigation

The `app/` PWA must feel natural on both Android and iOS. Respect each platform's interaction model.

### Android

*   Never block or break the Android Back behavior.
*   Integrate browser history correctly (e.g., tying modal open states to the URL hash/history stack) so the Back button closes Dialogs or Bottom Sheets instead of navigating away.
*   Ensure edge gestures do not conflict with horizontal scrolling.

### iPhone (iOS)

*   Support the native left-edge swipe-back gesture.
*   Respect iOS safe areas via the token system (top notch, Dynamic Island, bottom home indicator).
*   Ensure interactive controls are not placed too close to the home indicator.

### General Mobile UX

*   Design for one-handed use and optimal thumb reach.
*   Avoid interactions depending on hover.
*   Do not interfere with browser gestures (pull-to-refresh) unless absolutely necessary.
*   Test layouts in portrait and landscape, especially handling virtual keyboards correctly.

---

## Execution Plan

Implement this refactoring systematically to avoid breaking the application:

1.  **Foundation:** Set up the Chakra v3 Theme (Semantic tokens, Typography, Spacing, Shadows).
2.  **Atoms:** Build the base UI components (`SatorButton`, `SatorInput`, `SatorBadge`).
3.  **Molecules & Layouts:** Build `SatorCard`, `PageContainer`, and the Navigation shells for both `app/` and `admin/`.
4.  **Screen Refactoring:** Pass through the screens, replacing legacy layouts with the new design system.

---

## Preserve Brand Identity

Do NOT make the application look like Google's Material UI. Use Material Design principles only. Keep the SATOR visual identity. The goal is consistency, clarity, and usability.

---

## Final Report

When finished, provide a report including:

1.  Design System changes
2.  Components created / removed
3.  Accessibility & UX improvements
4.  Responsive & Architecture improvements
5.  Code quality improvements
6.  Files modified
7.  Future recommendations

Review the entire `admin/` and `app/` projects and apply the improvements consistently across all pages and shared components. Do not stop after fixing only a few screens.
