# Mobile Responsive Layout & Header Design Spec

## Goal Description
Provide a premium, responsive mobile layout for the TubeRAG Workspace Console, resolving header overcrowding, optimizing top navigation tab styles, and making the StudyStudio panel accessible, clean, and swipeable on mobile devices.

## Proposed Changes

### Header Layout Refactoring
* **Target File:** [DashboardClient.tsx](../../../frontend/src/components/DashboardClient.tsx)
* **Description:** Hide non-essential console actions on mobile viewports (below `lg`) to prevent header clipping.
* **Responsive visibility rules:**
  * **Roadmap, Language switcher, and "Buy me a coffee"** -> Hide on mobile/tablet (`hidden lg:inline-flex` or `hidden lg:flex`).
  * **StudyStudio toggle button** -> Hide on mobile (`hidden lg:inline-flex`).
  * **Active YT ID Badge** -> Hide on mobile/tablet (`hidden md:inline-flex`).
  * **Essential Header:** Only `[Hamburger Menu] Workspace Console` (left) and `[Settings] [Theme]` (right) remain visible on mobile.

### Mobile Drawer Navigation Actions & Overlay Styling
* **Target File:** [ControlDrawer.tsx](../../../frontend/src/components/ControlDrawer.tsx)
* **Description:** Update the left drawer to slide **over** the content absolutely on mobile, append hidden secondary action links and metadata to the bottom, and hide the redundant drag pill toggle button.
* **Responsive Layout Styling:**
  * `<motion.div>`: Change className to use `absolute lg:relative top-0 bottom-0 left-0 lg:top-auto lg:bottom-auto lg:left-auto z-45 lg:z-40 overflow-visible transition-colors duration-300 shadow-2xl lg:shadow-none`.
* **Pill Toggle Button Hiding:**
  * Collapse pill button: Add `hidden lg:flex` to prevent rendering overlapping handle buttons floating on mobile viewports.
* **Elements added in Drawer Footer:**
  * Active video YouTube ID indicator.
  * Roadmap link.
  * Language selector switcher.
  * Buy me a coffee support button.

### Mobile Workspace Tab Switcher & Unified Icons
* **Target File:** [DashboardClient.tsx](../../../frontend/src/components/DashboardClient.tsx)
* **Description:** Replace the vertical stacking of Video Player, Chat, and StudyStudio on mobile with a clean, glassmorphic **thumb-zone bottom navigation bar** using the **shadcn/ui Tabs component** and Lucide vector icons, with a single vertical scroll container per tab (no nested scroll traps).
* **Icon updates:**
  * Import `Tv` and `Brain` icons from `lucide-react` to replace the emojis in the tab bar.
* **Structure:**
  * Render `<Tabs defaultValue="workspace" className="flex-grow flex flex-col min-h-0 w-full">`.
  * Content area renders first (`flex-1 min-h-0 relative`):
    * **Tab 1: Play & Chat** (`value="workspace"`): `overflow-hidden flex flex-col gap-2.5` with a fixed/collapsible `VideoPlayer` card on top (`min-h-[44px] min-w-[44px]` toggle) and `ChatPanel` (`flex-1 min-h-0`) as the sole vertical scroller.
    * **Tab 2: StudyStudio** (`value="studystudio"`): `overflow-hidden flex flex-col` wrapping `StudyStudio` as the sole vertical scroller.
  * Docked bottom `<TabsList>` renders second (`mt-2 shrink-0 safe-area-bottom grid w-full grid-cols-2 h-auto p-1`) with `min-h-[48px]` touch targets on each `<TabsTrigger>`.
  * Toast notifications are offset to `bottom-20 lg:bottom-6` so they never overlap the mobile tab bar.

### Touch Target Floor & Accessibility
* All interactive mobile controls meet the `>=44px` minimum touch target size (`min-h-[44px]`, `min-w-[44px]`), including drawer actions, workspace membership/delete buttons, StudyStudio sub-tabs, Regenerate/Retry/Export controls, BYOK dialog close/reveal controls, and video collapse toggle.
* Slide citation previews expose an explicit tap/click **Preview Slide** button (`aria-expanded`) with `Escape` dismissal so touch and keyboard users are never blocked by hover-only interactions.

### StudyStudio Tabs Mobile Scroll & Alignment Fix
* **Target File:** [StudyStudio.tsx](../../../frontend/src/components/StudyStudio.tsx)
* **Description:** Enable horizontal swiping/scrolling on the sub-tabs list on mobile viewports, align them to the start to prevent clipping the first tab, and hide the close button since StudyStudio is rendered inline on mobile.
* **Sub-tabs Scrolling & Alignment:**
  * Update `<TabsList>`: Add `justify-start overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]` to support horizontal flex alignment and hide browser scrollbars.
  * Update each `<TabsTrigger>`: Add `shrink-0 min-w-[110px] md:min-w-0` to prevent squeezing on mobile viewports.
* **Close Panel Button:**
  * Update StudyStudio close `<button onClick={onToggleOpen} ...>`: Add `hidden lg:flex` to hide it on mobile since panel collapsing is a desktop-only feature.

---

## Verification Plan

### Manual Verification
* **Device emulation:** Verify header layout, top tabs unified icons, close button visibility, absolute drawer overlay, and sub-tabs start-alignment with scroll/swipe behavior in Chrome DevTools using mobile responsive presets down to `360px` width.
* **Component scrolling:** Verify that both the Chat Panel and StudyStudio tabs scroll properly inside their mobile tab views.
