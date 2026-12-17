# Master UX/UI Overhaul: Clean, Clutter-Free, X/Reddit/Wattpad Inspired Social & Reading Platform

Redesign and streamline all pages, forms, and cards across both Web and Android applications to eliminate information overload, fix video cut-outs, and introduce a polished, minimalist reading & social experience inspired by **X (Twitter), Reddit, Wattpad, and LightNovel**.

## User Review Required

> [!IMPORTANT]
> - **Decluttering & Information Hiding**: Remove wall-to-wall metrics and dense blocks from cards and forms. Move secondary statistics, author meta, and advanced actions into clean expandable accordions, flyout menus, or bottom sheets.
> - **Video Cut-Out & Aspect Ratio Fixes**: Enforce strict 16:9 and 9:16 aspect ratio boxes with proper `object-fit: cover` and bounding constraints so videos never cut out or overflow.
> - **X/Reddit Style Social Feed**: Clean micro-post cards with subtle separators, threaded reaction pills, inline reply triggers, and uncluttered action bars.
> - **Wattpad / LightNovel Reading Experience**: Immersive serif typography mode for Tales, chapters, and lore documents with adjustable font scaling, clean margins, and distraction-free reading views.

## Proposed Changes

### Web App (`web/`)

#### [MODIFY] [styles.css](file:///C:/Users/ADMIN/Desktop/test/GODS_TALES/web/src/styles.css)
- Refine card padding, typography contrast, clean borders, and clutter-free negative space.
- Add reading mode typography rules (`--serif-font`, clean line heights) and flawless video container aspect ratios.

#### [MODIFY] [PantheonFeedView.jsx](file:///C:/Users/ADMIN/Desktop/test/GODS_TALES/web/src/components/PantheonFeedView.jsx)
- Streamline feed cards (X/Reddit style), hide dense metadata behind clean triggers, and declutter the quick post composer.

#### [MODIFY] [WorldsView.jsx](file:///C:/Users/ADMIN/Desktop/test/GODS_TALES/web/src/components/WorldsView.jsx)
- Adopt Wattpad/LightNovel style chapter reading views and clean media theater layouts.

### Android App (`android/`)

#### [MODIFY] [GodsTalesScreens.kt](file:///C:/Users/ADMIN/Desktop/test/GODS_TALES/android/app/src/main/java/com/godstales/app/ui/screens/GodsTalesScreens.kt)
- Declutter forms, cards, and top/bottom bars with Material 3 card styling and clean padding.

#### [MODIFY] [WorldsEnhancedScreen.kt](file:///C:/Users/ADMIN/Desktop/test/GODS_TALES/android/app/src/main/java/com/godstales/app/ui/screens/WorldsEnhancedScreen.kt)
- Clean up World TALES and MEDIA views for distraction-free reading.

## Verification Plan

### Automated Tests
- Build Web (`npm run build`) and Android (`clean app:assembleDebug`).

### Manual Verification
- Review feed card density, video playback framing, and reading mode typography on Web and Android.
